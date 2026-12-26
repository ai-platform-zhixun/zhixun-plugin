"""Create or audit the first business database from the supported simulation export."""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import sys
import tempfile

from model import ROOT, check_keys, duckdb, verify

# Only these physical simulation tables are read. Names never come from user-supplied SQL.
TABLES = dict(line.split() for line in """main.snapshot_meta meta
hr.people person
hr.t05 totals
hr.t07 reviews
hr.t11 certs
hr.t12 awards
hr.t17 grades
hr.t19 task_copy
hr_plus.career career
hr_plus.day daily
hr_plus.monthly months
hr_plus.outputs outputs
hr_plus.people roster
hr_plus.practice uses
hr_plus.quota quota
hr_plus.trips trips
profile_v1.assessment assessment
profile_v1.display_days clocks
profile_v1.display_facts display
profile_v1.documents docs
profile_v1.education edu
profile_v1.history history
profile_v1.movement moves
profile_v1.registered registered
profile_v1.sim_skills skills
profile_v1.sim_tasks tasks
sim36.events events
sim36.project_month projects
sim36.training training""".splitlines())
CONFIG = {"threads": "4", "memory_limit": "5GB", "autoload_known_extensions": "false",
          "autoinstall_known_extensions": "false"}
Connection = duckdb.DuckDBPyConnection


def require(ok: bool, message: str) -> None:
    if not ok:
        raise ValueError(message)


def digest(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def scalar(db: Connection, sql: str) -> object:
    return db.execute(sql).fetchone()[0]


def attach(db: Connection, source: Path) -> None:
    quoted = source.as_posix().replace("'", "''")
    db.execute(f"ATTACH '{quoted}' AS raw (READ_ONLY)")
    db.execute("SET enable_external_access=false")
    db.execute("SET TimeZone='Asia/Shanghai'")
    names = {row[0] for row in db.execute(
        "SELECT table_schema||'.'||table_name FROM information_schema.tables "
        "WHERE table_catalog='raw' AND table_type='BASE TABLE'"
    ).fetchall()}
    require(names == TABLES.keys(), "Expected exactly the 29 simulation source tables")
    rows = db.execute("SELECT schema_version,edition,version,basis,revision FROM raw.main.snapshot_meta").fetchall()
    require(len(rows) == 1 and rows[0][:3] == (1, "simulation", "P1-20261219.1"),
            "Unsupported source. Only the P1-20261219.1 test snapshot is permitted")
    for name, key in TABLES.items():
        db.execute(f"CREATE TEMP VIEW s_{key} AS SELECT '{key}:'||t.rowid AS rid,t.* FROM raw.{name} t")


def transfer(db: Connection, checksum: str) -> None:
    schema, edition, version, basis, revision = db.execute("SELECT * FROM raw.main.snapshot_meta").fetchone()
    batch = "SIM-1.3-SOURCE-" + checksum
    db.execute("""
        INSERT INTO ingest.release SELECT ?, '1.3','P1-source-only-v3','SIM_UNVERIFIED',?,
            ((?::DATE+1)::TIMESTAMP AT TIME ZONE 'Asia/Shanghai') - INTERVAL 1 MICROSECOND,
            current_timestamp,'Asia/Shanghai','SIMULATION_ONLY',NULL,1
    """, [batch, basis, basis])
    for name, key in TABLES.items():
        n = scalar(db, f"SELECT count(*) FROM s_{key}")
        db.execute("""
            INSERT INTO ingest.batch
            SELECT ?,id,?,?,'TEST','FULL',?,NULL,cutoff,current_timestamp,?,?,? FROM ingest.release
        """, [key, edition, name, revision, str(schema), checksum, n])
        db.execute(f"INSERT INTO ingest.row_ref SELECT '{key}',rowid FROM raw.{name} ORDER BY rowid")
        print(f"Read {name}: {n}", flush=True)
    for stmt in db.extract_statements((ROOT / "模拟数据迁移.sql").read_text(encoding="utf-8")):
        db.execute(stmt)
    # The file is immutable and version-bound. Only exceptions and otherwise
    # unavailable reference facts are retained locally in their original form.
    for name, key in TABLES.items():
        if key in ("display", "registered"):
            continue
        db.execute(f"""
            INSERT INTO ingest.source_detail
            SELECT '{key}',t.rowid,to_json(t) FROM raw.{name} t
            WHERE '{key}' IN ('totals','quota','skills','certs') OR t.rowid IN (
                SELECT split_part(row_id,':',2)::BIGINT FROM ingest.quality_issue
                WHERE batch_id='{key}' AND disposition IN ('HOLD','LINKED','KEEP_BOTH')
            )
        """)
    db.execute("CHECKPOINT")


def audit(db: Connection, checksum: str) -> None:
    inventory = db.execute("""
        SELECT table_schema,table_type,count(*) FROM information_schema.tables
        WHERE table_catalog=current_database() GROUP BY ALL
    """).fetchall()
    require(set(inventory) == {("ingest", "BASE TABLE", 8), ("core", "BASE TABLE", 81),
                               ("mart", "VIEW", 13), ("ingest", "VIEW", 3)}, "Wrong database boundary")
    require(scalar(db, "SELECT count(*) FROM ingest.release WHERE model='1.3' AND "
                   f"id='SIM-1.3-SOURCE-{checksum}' AND scope='SIMULATION_ONLY'") == 1, "Snapshot mismatch")
    check_keys(db)
    counts = dict(db.execute("SELECT batch_id,count(*) FROM ingest.row_ref GROUP BY 1").fetchall())
    batches = db.execute("SELECT dataset,id,row_count,digest FROM ingest.batch").fetchall()
    require(len(batches) == len(TABLES), "Unexpected number of source batches")
    for name, key, n, sha in batches:
        require(TABLES[name] == key and n == counts.get(key, 0) == scalar(db, f"SELECT count(*) FROM s_{key}")
                and sha == checksum, f"Source reconciliation failed: {name}")
    require(sum(counts.values()) == 1393953, "Unexpected P1 source row count")
    # Compare the multiset in both directions. Equality of totals alone can hide swaps.
    def same(left: str, right: str, label: str) -> None:
        require(not scalar(db, f"SELECT EXISTS((({left}) EXCEPT ALL ({right})) "
                           f"UNION ALL (({right}) EXCEPT ALL ({left})))"), f"Mismatch: {label}")

    def zero(sql: str, label: str) -> None:
        require(not scalar(db, "SELECT EXISTS(" + sql + ")"), f"Unexpected rows: {label}")

    def count(table: str, expected: int) -> None:
        actual = scalar(db, f"SELECT count(*) FROM {table}")
        require(actual == expected, f"Wrong count for {table}: {actual}, expected {expected}")

    count("core.person", 1653)
    count("mart.roster", 1532)
    count("core.education", 2278)
    count("core.credential", 1352)
    count("core.credential_period", 0)
    count("core.skill_review", 0)
    count("core.project", 1404)
    count("mart.active_assignment", 1585)
    count("mart.foundation_issues", 0)
    count("core.assignment", 4498)
    count("core.task_role", 2160)
    count("core.reporting", 1531)
    count("mart.roster WHERE admin_org_id IS DISTINCT FROM org_id", 324)
    count("ingest.quality_issue WHERE rule_code='NO_EMPLOYER' AND disposition='HOLD'", 138)
    count("ingest.quality_issue WHERE disposition='SIM_INFERRED'", 0)
    count("ingest.source_row WHERE batch_id IN ('display','registered') AND payload IS NOT NULL", 0)
    count("ingest.release WHERE mapping='P1-source-only-v3'", 1)
    zero("SELECT 1 FROM core.assignment a JOIN s_history h ON h.rid=a.id "
         "WHERE h.employer IS NULL", "inferred employer")
    same("SELECT a.id,e.person_id,o.name,j.title,a.from_on,a.until_on "
         "FROM core.assignment a JOIN core.employment e ON e.id=a.employment_id "
         "JOIN core.org_version o ON o.org_id=e.employer_id JOIN core.job_version j ON j.job_id=a.job_id",
         "SELECT h.rid,'P:'||sha256(h.emp),h.employer,h.post,h.starts,h.ends+1 FROM s_history h "
         "WHERE h.scope='GROUP_INTERNAL' AND NOT EXISTS (SELECT 1 FROM ingest.quality_issue q "
         "WHERE q.row_id=h.rid AND q.impact='assignment' AND q.disposition='HOLD')", "job evidence")
    count("ingest.quality_issue WHERE rule_code='NO_ASSESSMENT_DATE'", 2627)
    count("ingest.quality_issue WHERE rule_code='CREDENTIAL_STATUS_UNKNOWN'", 1352)
    count("ingest.source_detail WHERE batch_id=\'skills\'", 2627)
    count("core.movement", 468)
    count("core.assessment", 18844)
    count("core.contributor", 11659)
    count("core.practice_link", 11751)
    zero("SELECT 1 FROM mart.roster WHERE primary_count<>1 OR admin_count<>1", "roster conflicts")
    zero("SELECT 1 FROM s_skills WHERE assessed_date IS NOT NULL", "new dated assessment")
    zero("SELECT 1 FROM s_certs WHERE 到期年度 IS NOT NULL OR 撤销年度 IS NOT NULL", "changed credential input")
    same("SELECT person_no FROM core.person","SELECT 'P:'||sha256(工号) FROM s_person","people")
    same("SELECT emp FROM s_display WHERE active","SELECT emp FROM s_roster","active source")
    same("SELECT person_id FROM mart.roster","SELECT 'P:'||sha256(emp) FROM s_roster","roster")
    same("SELECT person_id,kind,job_id FROM mart.active_assignment",
         "SELECT 'P:'||sha256(emp),if(assignment='主要任职','PRIMARY','SECONDARY'),'J:'||sha256(post) "
         "FROM s_history JOIN s_roster USING(emp) CROSS JOIN s_meta WHERE scope='GROUP_INTERNAL' "
         "AND employer IS NOT NULL AND starts<=basis AND (ends IS NULL OR ends>=basis)", "current jobs")
    count("mart.active_assignment WHERE kind='PRIMARY'", 1532)
    count("mart.active_assignment WHERE kind='SECONDARY'", 53)
    count("s_history JOIN s_roster USING(emp) CROSS JOIN s_meta WHERE scope='GROUP_INTERNAL' "
          "AND assignment='兼职任职' AND starts<=basis AND (ends IS NULL OR ends>=basis) "
          "AND employer IS NULL", 1)
    same("SELECT person_id,admin_org_id FROM mart.roster",
         "SELECT 'P:'||sha256(emp),'D:'||sha256(to_json([unit,dept])) FROM s_roster", "administrative org")
    same("SELECT person_id,school,major,education_level,degree,start_on,finish_on FROM core.education",
         "SELECT DISTINCT 'P:'||sha256(emp),school,major,education,degree,start_date,finish FROM s_edu","education")
    same("SELECT person_id,review_year,grade FROM core.review",
         "SELECT 'P:'||sha256(工号),考核年度,考核等级 FROM s_reviews","annual reviews")
    same("SELECT person_id,work_on FROM core.attendance",
         "SELECT 'P:'||sha256(emp),d FROM s_daily","person-days")
    same("SELECT person_id,learned_on,course FROM core.training",
         "SELECT 'P:'||sha256(emp),on_day,course FROM s_training","training")
    same("SELECT person_id,month_on,workdays,hours FROM core.work_month",
         "SELECT 'P:'||sha256(emp),month,workdays,round(hours,6) FROM s_months","workload")
    same("SELECT person_id,project_id,month_on,hours FROM core.project_effort",
         "SELECT 'P:'||sha256(emp),'PJT:'||project_id,month,round(hours,6) FROM s_projects","effort")
    same("SELECT id FROM core.trip","SELECT rid FROM s_trips","trips")
    for purpose, expected in (("CLOCK", 15670), ("TASK_COPY", 2160), ("EVENT_COPY", 59), ("SAME_FIELDS", 55)):
        count(f"ingest.lineage_input WHERE purpose='{purpose}'", expected)
    count("ingest.lineage_input WHERE purpose='MAIN'", 1393953)
    for name, key in TABLES.items():
        # Compare integer locators exactly. File-level digest binds all source values.
        same(f"SELECT row_no FROM ingest.row_ref WHERE batch_id='{key}'",
             f"SELECT rowid FROM raw.{name}", name)
        if key in ("display", "registered"):
            continue
        same(f"SELECT row_no,payload::VARCHAR FROM ingest.source_detail WHERE batch_id='{key}'",
             f"""SELECT t.rowid,to_json(t)::VARCHAR FROM raw.{name} t
             WHERE '{key}' IN ('totals','quota','skills','certs') OR t.rowid IN (
                 SELECT split_part(row_id,':',2)::BIGINT FROM ingest.quality_issue
                 WHERE batch_id='{key}' AND disposition IN ('HOLD','LINKED','KEEP_BOTH'))""", name+" detail")
    zero("SELECT 1 FROM ingest.batch r CROSS JOIN s_meta m WHERE r.watermark<>m.revision", "revision")
    tables = [r[0] for r in db.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_catalog=current_database() "
        "AND table_schema='core' ORDER BY 1").fetchall()]
    refs = " UNION ALL ".join(f'SELECT lineage_id FROM core."{t}"' for t in tables)
    zero(f"SELECT 1 FROM ({refs}) facts ANTI JOIN ingest.lineage l ON facts.lineage_id=l.id", "missing lineage")
    print("Verified 29 batches, 1393953 source rows, 1653 people, 1532 current, 1585 assignments.")


def run(source: Path, target: Path, check: bool) -> None:
    source = source.resolve(strict=True)
    target = target.absolute()
    require(target.suffix.lower() == ".duckdb" and target.resolve() != source, "Select a separate .duckdb file")
    require(not os.path.lexists(str(source) + ".wal"), "Source WAL exists. Close source writers first")
    require(not os.path.lexists(str(target) + ".wal"), "Target WAL exists")
    require(check or not os.path.lexists(target), "Refusing to replace an existing file")
    sha = digest(source)

    def reopen(path: Path) -> None:
        with duckdb.connect(str(path), read_only=True, config=CONFIG) as db:
            attach(db, source)
            audit(db, sha)
        require(not os.path.lexists(str(source) + ".wal") and digest(source) == sha, "Source changed")

    if check:
        reopen(target)
        return
    ddl = (ROOT / "结构设计.sql").read_text(encoding="utf-8-sig")
    verify(ddl)
    with tempfile.TemporaryDirectory(prefix=".hr-transfer-", dir=target.parent) as tmp:
        candidate = Path(tmp) / "candidate.duckdb"
        with duckdb.connect(str(candidate), config=CONFIG) as db:
            attach(db, source)
            db.execute(ddl)
            transfer(db, sha)
        reopen(candidate)
        require(not os.path.lexists(str(target) + ".wal"), "Output path became busy")
        os.link(candidate, target)
    print(f"Created {target}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--check", action="store_true", help="Reopen and verify an existing output read-only")
    args = parser.parse_args()
    try:
        run(args.source, args.target, args.check)
    except (OSError, ValueError, duckdb.Error) as exc:
        print(f"Migration stopped: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
