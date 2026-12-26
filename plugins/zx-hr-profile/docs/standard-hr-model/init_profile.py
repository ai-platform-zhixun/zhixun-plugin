"""Initialize or check an empty profile store without opening a business database."""
import argparse
import os
from pathlib import Path
import sys
import tempfile

from model import CONFIG, ROOT, duckdb

TABLES = {
    "feature": ("semantic_field", "definition", "dependency", "observation", "support"),
    "insight": ("finding", "analysis_step", "citation", "status_event"),
}


def check_empty(path: Path) -> None:
    with duckdb.connect(str(path), read_only=True, config=CONFIG) as db:
        expected = {(s, t, "BASE TABLE") for s, tables in TABLES.items() for t in tables}
        inventory = db.execute(
            "SELECT table_schema,table_name,table_type FROM information_schema.tables"
        ).fetchall()
        if set(inventory) != expected:
            raise ValueError("Unexpected profile database structure")
        for schema, tables in TABLES.items():
            for table in tables:
                if db.execute(f'SELECT 1 FROM "{schema}"."{table}" LIMIT 1').fetchone():
                    raise ValueError(f"Profile store already contains rows: {schema}.{table}")
        version_keys = db.execute(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE column_name='source_release_id' AND is_nullable='NO' "
            "AND (table_schema,table_name) IN (('feature','observation'),('insight','finding'))"
        ).fetchone()
        if version_keys != (2,):
            raise ValueError("Expected a required business version on results and findings")


def initialize(path: Path, check_only: bool) -> None:
    if path.suffix.lower() != ".duckdb" or os.path.lexists(str(path) + ".wal"):
        raise ValueError("Select a .duckdb file without a WAL")
    if check_only:
        check_empty(path)
        return
    if os.path.lexists(path):
        raise FileExistsError(f"Refusing to replace {path}")
    ddl = (ROOT / "标签库结构.sql").read_text(encoding="utf-8-sig")
    with tempfile.TemporaryDirectory(dir=path.parent, prefix=".hr-profile-init-") as tmp:
        candidate = Path(tmp) / "empty.duckdb"
        with duckdb.connect(str(candidate), config=CONFIG) as db:
            db.execute(ddl)
        check_empty(candidate)
        if os.path.lexists(str(path) + ".wal"):
            raise FileExistsError("Target WAL appeared")
        os.link(candidate, path)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--check", action="store_true", help="Only verify the initial empty state")
    args = parser.parse_args()
    try:
        initialize(args.target.expanduser().absolute(), args.check)
    except (ValueError, OSError, duckdb.Error) as exc:
        print(f"Profile initialization stopped: {exc}", file=sys.stderr)
        return 1
    print("Verified 9 empty tables. No seeds, definitions, tags, or findings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
