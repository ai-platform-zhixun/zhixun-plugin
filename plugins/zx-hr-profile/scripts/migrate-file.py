"""Copy the approved P1 simulation from local WSL into a standalone read-only snapshot."""
import json
import os
import subprocess
import tempfile
from pathlib import Path
from uuid import uuid4

import duckdb

PROJECT = Path(__file__).resolve().parents[1]
TYPES = {
    "bigint": "BIGINT",
    "integer": "INTEGER",
    "smallint": "SMALLINT",
    "numeric": "DECIMAL(30,10)",
    "double precision": "DOUBLE",
    "real": "FLOAT",
    "text": "VARCHAR",
    "character varying": "VARCHAR",
    "character": "VARCHAR",
    "boolean": "BOOLEAN",
    "date": "DATE",
    "time without time zone": "TIME",
    "timestamp without time zone": "TIMESTAMP",
    "timestamp with time zone": "TIMESTAMPTZ",
    "text[]": "VARCHAR[]",
    "character varying[]": "VARCHAR[]",
}


def migrate(output):
    tables = json.loads((PROJECT / "runtime/tables.json").read_text(encoding="utf-8"))
    cmd = [
        "wsl.exe", "-d", "Ubuntu-D-Validation", "--exec", "/usr/bin/docker", "exec",
        "-e", "PYTHONIOENCODING=utf-8", "-i", "ai-hr-weknora-hr-stats-1",
        "python3", "-IB", "-", json.dumps(tables, ensure_ascii=True),
    ]
    with tempfile.TemporaryDirectory(prefix=".migration-", dir=output.parent) as temporary:
        folder = Path(temporary)
        database = folder / "profile.duckdb"
        rows = folder / "rows.ndjson"
        with (PROJECT / "scripts/export-legacy-source.py").open("rb") as source:
            with subprocess.Popen(cmd, stdin=source, stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL) as export:
                try:
                    with duckdb.connect(str(database), config={"autoinstall_known_extensions": False}) as db:
                        for schema, table, _ in tables:
                            columns = json.loads(export.stdout.readline())
                            with rows.open("wb") as file:
                                for line in export.stdout:
                                    if line.rstrip(b"\r\n") == b"END":
                                        break
                                    file.write(line)
                                else:
                                    raise RuntimeError("Incomplete source export")
                            types = {name: TYPES[sql_type] for name, sql_type in columns}
                            db.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')
                            target = f'"{schema}"."{table}"'
                            db.execute(
                                f"CREATE TABLE {target} AS SELECT * FROM read_json(?, "
                                "format='newline_delimited', columns=?, maximum_object_size=16777216)",
                                (str(rows), types),
                            )
                            print(f"Imported {schema}.{table}", flush=True)
                        if export.wait() != 0:
                            raise RuntimeError("Source export failed")
                        db.execute("CREATE TABLE snapshot_meta(schema_version INTEGER, edition VARCHAR, "
                                   "version VARCHAR, basis DATE, revision VARCHAR)")
                        db.execute("INSERT INTO snapshot_meta VALUES (1, 'simulation', 'P1-20261219.1', "
                                   "DATE '2026-12-19', ?)", (uuid4().hex,))
                        db.execute("CHECKPOINT")
                finally:
                    if export.poll() is None:
                        export.kill()
        os.link(database, output)


if __name__ == "__main__":
    output = PROJECT / "data/hr-profile.duckdb"
    if output.exists():
        raise SystemExit("The destination already exists. Retain or move it before migrating.")
    migrate(output)
    print("Local snapshot ready.")
