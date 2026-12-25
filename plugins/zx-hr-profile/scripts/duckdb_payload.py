"""Stage the installed DuckDB distribution and its redistribution notices."""
import shutil
from importlib.metadata import distribution
from pathlib import Path


def copy_duckdb(destination):
    package = distribution("duckdb")
    source_root = Path(package.locate_file("")).resolve()
    files = package.files
    if not files:
        raise RuntimeError("The installed DuckDB distribution has no file list")
    for entry in files:
        if entry.is_absolute() or ".." in entry.parts or "__pycache__" in entry.parts:
            continue
        source = Path(entry.locate()).resolve(strict=True)
        if not source.is_relative_to(source_root):
            raise RuntimeError("A DuckDB package file escapes the installed library")
        target = destination.joinpath(*entry.parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    return package.version
