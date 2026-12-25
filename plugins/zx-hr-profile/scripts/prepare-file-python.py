"""Prepare a private interpreter from the DuckDB already installed on this computer."""
import shutil
import subprocess
import tempfile
from importlib.metadata import distribution
from pathlib import Path
from venv import EnvBuilder


def verify(python):
    subprocess.run([str(python), "-IB", "-c", "import duckdb"], check=True)


def prepare(folder):
    target = folder / "python"
    interpreter = target / "Scripts/python.exe"
    if target.exists():
        verify(interpreter)
        return interpreter

    package = distribution("duckdb")
    source_root = Path(package.locate_file("")).resolve()
    with tempfile.TemporaryDirectory(prefix=".python-", dir=folder) as temporary:
        environment = Path(temporary) / "venv"
        EnvBuilder(with_pip=False).create(environment)
        site = environment / "Lib/site-packages"
        for entry in package.files or ():
            if entry.is_absolute() or ".." in entry.parts or "__pycache__" in entry.parts:
                continue
            source = Path(entry.locate()).resolve(strict=True)
            if not source.is_relative_to(source_root):
                raise RuntimeError("A DuckDB package file escapes the installed library")
            destination = site.joinpath(*entry.parts)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, destination)
        verify(environment / "Scripts/python.exe")
        environment.rename(target)
    verify(interpreter)
    return interpreter


if __name__ == "__main__":
    print(prepare(Path(__file__).resolve().parents[1] / "data"))
