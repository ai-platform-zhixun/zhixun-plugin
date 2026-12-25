"""Prepare a private interpreter from the DuckDB already installed on this computer."""
import subprocess
import tempfile
from pathlib import Path
from venv import EnvBuilder
from duckdb_payload import copy_duckdb


def verify(python):
    subprocess.run([str(python), "-IB", "-c", "import duckdb"], check=True)


def prepare(folder):
    target = folder / "python"
    interpreter = target / "Scripts/python.exe"
    if target.exists():
        verify(interpreter)
        return interpreter

    with tempfile.TemporaryDirectory(prefix=".python-", dir=folder) as temporary:
        environment = Path(temporary) / "venv"
        EnvBuilder(with_pip=False).create(environment)
        copy_duckdb(environment / "Lib/site-packages")
        verify(environment / "Scripts/python.exe")
        environment.rename(target)
    verify(interpreter)
    return interpreter


if __name__ == "__main__":
    print(prepare(Path(__file__).resolve().parents[1] / "data"))
