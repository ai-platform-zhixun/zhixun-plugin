"""Verify the design in memory and optionally create a new empty DuckDB file."""

import argparse
import os
from pathlib import Path
import sys
import tempfile

try:
    import duckdb
except ModuleNotFoundError:
    sys.exit("Missing DuckDB. Run python -m pip install -r requirements.txt")

ROOT = Path(__file__).resolve().parent
CONFIG = {"enable_external_access": "false"}


def check_structure(db: duckdb.DuckDBPyConnection) -> None:
    inventory = db.execute(
        "SELECT table_schema, table_type, count(*) FROM information_schema.tables "
        "GROUP BY table_schema, table_type"
    ).fetchall()
    expected = {
        ("ingest", "BASE TABLE", 8),
        ("ingest", "VIEW", 3),
        ("core", "BASE TABLE", 81),
        ("mart", "VIEW", 13),
    }
    schemas = db.execute(
        "SELECT schema_name FROM information_schema.schemata "
        "WHERE schema_name IN ('feature', 'insight', 'app', 'config', 'metric', 'profile')"
    ).fetchall()
    if schemas:
        raise ValueError(f"Unexpected application schema: {schemas}")
    if set(inventory) != expected:
        raise ValueError(f"Unexpected schema inventory: {inventory}")
    columns = db.execute(
        "SELECT count(*), count(column_comment) FROM information_schema.columns "
        "WHERE table_schema IN ('ingest', 'core') "
        "AND table_name NOT IN ('source_row','lineage','lineage_input')"
    ).fetchone()
    if columns != (730, 730):
        raise ValueError(f"Unexpected column count or missing comments: {columns}")
    for schema, table in db.execute(
        "SELECT table_schema, table_name FROM information_schema.tables "
        "WHERE table_type='BASE TABLE'"
    ).fetchall():
        name = duckdb_identifier(schema) + "." + duckdb_identifier(table)
        if db.execute(f"SELECT 1 FROM {name} LIMIT 1").fetchone() is not None:
            raise ValueError(f"Expected an empty table: {name}")


def duckdb_identifier(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def check_keys(db: duckdb.DuckDBPyConnection) -> None:
    sql = (ROOT / "发布约束核验.sql").read_text(encoding="utf-8-sig")
    failed = db.execute(sql).fetchall()
    if failed:
        raise ValueError(f"Deferred constraints failed: {failed}")


def verify(ddl: str) -> None:
    tests = (ROOT / "合成场景核验.sql").read_text(encoding="utf-8-sig")
    with duckdb.connect(":memory:", config=CONFIG) as db:
        db.execute(ddl)
        check_structure(db)
        passed = 0
        for statement in db.extract_statements(tests):
            if statement.query.strip().upper().startswith("ROLLBACK"):
                check_keys(db)
            result = db.execute(statement)
            if statement.type == duckdb.StatementType.SELECT:
                if result.fetchall() != [("通过",)]:
                    raise ValueError(f"Failed check {passed + 1}")
                passed += 1
        if passed != 20:
            raise ValueError(f"Expected 20 checks, got {passed}")
        check_structure(db)
    print("OK: 89 tables, 730 columns, 16 views, 20 checks passed; all tables empty.")


def create_empty(ddl: str, target: Path) -> None:
    target = target.expanduser().absolute()
    if target.suffix.lower() != ".duckdb":
        raise ValueError("Use a new path ending in .duckdb")
    if any(os.path.lexists(path) for path in (target, str(target) + ".wal")):
        raise FileExistsError(f"Refusing to replace {target}")
    # A hard link makes the checked file visible without replacing an existing path.
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".hr-model-") as tmp:
        candidate = Path(tmp) / "empty.duckdb"
        with duckdb.connect(str(candidate), config=CONFIG) as db:
            db.execute(ddl)
        with duckdb.connect(str(candidate), read_only=True, config=CONFIG) as db:
            check_structure(db)
        os.link(candidate, target)
    print(f"Created an empty schema: {target}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--create", type=Path, metavar="NEW.duckdb")
    args = parser.parse_args()
    try:
        ddl = (ROOT / "结构设计.sql").read_text(encoding="utf-8-sig")
        verify(ddl)
        if args.create:
            create_empty(ddl, args.create)
    except (OSError, ValueError, duckdb.Error) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
