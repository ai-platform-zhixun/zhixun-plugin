"""Stage the approved local HR file and a relocatable Windows Python runtime."""
import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from duckdb_payload import copy_duckdb
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "runtime"))
from portrait_v2 import v2_approved, V2_VERSION


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def copy_python(destination):
    if sys.platform != "win32" or platform.machine().upper() != "AMD64":
        raise RuntimeError("This payload requires x64 Windows Python")
    base = Path(sys.base_prefix).resolve()
    runtime = f"python{sys.version_info.major}{sys.version_info.minor}"
    destination.mkdir()
    for name in ("python.exe", "python3.dll", runtime + ".dll", "LICENSE.txt"):
        shutil.copyfile(base / name, destination / name)
    for library in base.glob("vcruntime*.dll"):
        shutil.copyfile(library, destination / library.name)
    skip = shutil.ignore_patterns("site-packages", "__pycache__", "test", "tests", "ensurepip")
    for name in ("DLLs", "Lib"):
        shutil.copytree(base / name, destination / name, ignore=skip)
    (destination / (runtime + "._pth")).write_text(
        ".\nDLLs\nLib\nLib\\site-packages\n", encoding="ascii",
    )
    return copy_duckdb(destination / "Lib" / "site-packages")


def stage(source, output):
    if source.name != "hr-data.duckdb" or not source.is_file() or source.is_symlink():
        raise ValueError("Expected the plugin's regular engine/hr-data.duckdb file")
    source_digest = digest(source)
    current = v2_approved(source)
    with tempfile.TemporaryDirectory(prefix=".hr-payload-", dir=output.parent) as temporary:
        payload = Path(temporary) / "payload"
        data = payload / "data"
        data.mkdir(parents=True)
        # Only the business release and an empty label template may be bundled.
        engine = data / "engine"
        engine.mkdir()
        import duckdb as local_duckdb
        for name in ("hr-data.duckdb","hr-profile.duckdb"):
            original = source.parent / name
            if original.is_symlink() or not original.is_file() or Path(str(original)+".wal").exists():
                raise ValueError("Missing or unclosed analysis database: "+name)
            candidate = engine / name
            shutil.copyfile(original,candidate)
            if digest(candidate) != digest(original):
                raise ValueError("Analysis data changed during packaging")
            with local_duckdb.connect(str(candidate),read_only=True,config={"enable_external_access":False}) as check:
                if name == "hr-data.duckdb":
                    if current:
                        if check.execute("SELECT count(*) FROM E11").fetchone()[0] != 1532:
                            raise ValueError("Unexpected group roster")
                    elif check.execute("SELECT model,mapping,scope FROM ingest.release").fetchall() != [
                            ('1.3','P1-org-v13-1','SIMULATION_ONLY')]:
                        raise ValueError("Unexpected business release")
                else:
                    objects = check.execute("SELECT table_schema,table_name FROM information_schema.tables").fetchall()
                    expected = {"feature.semantic_field","feature.definition","feature.dependency",
                                "feature.support","feature.observation","insight.analysis_step",
                                "insight.finding","insight.citation","insight.status_event"}
                    if {s+"."+t for s,t in objects} != expected or any(
                            check.execute("SELECT 1 FROM "+t+" LIMIT 1").fetchone() for t in expected):
                        raise ValueError("Only the empty profile template may be staged")
        python = data / "python"
        duckdb = copy_python(python)
        environment = {key: value for key, value in os.environ.items() if not key.upper().startswith("PYTHON")}
        environment["PATH"] = str(Path(os.environ["SystemRoot"]) / "System32")
        probe = (
            "import duckdb,json,pathlib,sys;"
            "assert pathlib.Path(duckdb.__file__).is_relative_to(pathlib.Path(sys.prefix));"
            "db=duckdb.connect(sys.argv[1],read_only=True,config={'enable_external_access':False});"
            + (f"meta=[('2.0','V2','2026-11-30','{V2_VERSION}')];assert db.execute('SELECT count(*) FROM E11').fetchone()[0]==1532;"
               if current else "meta=db.execute('SELECT model,mapping,CAST(basis AS VARCHAR),id FROM ingest.release').fetchall();"
               "assert len(meta)==1 and meta[0][:3]==('1.3','P1-org-v13-1','2026-12-19');")
            + "print(json.dumps({'model':meta[0][0],'revision':meta[0][3],"
            "'python':sys.version.split()[0],'duckdb':duckdb.__version__}));db.close()"
        )
        manifest = json.loads(subprocess.check_output(
            [str(python / "python.exe"), "-IB", "-c", probe, str(engine / "hr-data.duckdb")],
            cwd=temporary, env=environment, text=True, timeout=30,
        ))
        if manifest["duckdb"] != duckdb:
            raise RuntimeError("The packaged DuckDB version does not match the installed distribution")
        if digest(engine / "hr-data.duckdb") != source_digest:
            raise ValueError("Business release changed")
        manifest["sha256"] = source_digest
        manifest["profileSha256"] = digest(engine / "hr-profile.duckdb")
        (payload / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        payload.rename(output)
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if not args.output.is_absolute() or args.output.exists():
        parser.error("The payload output must be a new absolute path")
    print(json.dumps(stage(args.data, args.output)))
