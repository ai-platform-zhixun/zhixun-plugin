"""Compare immutable business snapshots and time the same queries on both."""
import argparse
from pathlib import Path
import statistics
import time

import duckdb

CONFIG = {"threads": "4", "memory_limit": "4GB", "enable_external_access": "false"}
# Fixed predicates, deterministic subject selection, full result materialization.
CASES = {
    "单人档案": "SELECT * FROM core.person_version WHERE person_id=?",
    "按日记录号查一行": "SELECT * FROM core.attendance WHERE id=?",
    "来源号查定位": "SELECT locator FROM ingest.source_row WHERE id=?",
    "单人三年日明细": "SELECT * FROM core.attendance WHERE person_id=? ORDER BY work_on,id",
    "单人工时": "SELECT month_on,workdays,hours FROM core.work_month WHERE person_id=? ORDER BY month_on",
    "按月汇总活动": """SELECT date_trunc('month',work_on),state,count(*),sum(hours)
                       FROM core.attendance GROUP BY 1,2 ORDER BY 1,2""",
    "全员日记录分组": """SELECT person_id,count(*),count(hours),sum(hours)
                       FROM core.attendance GROUP BY 1 ORDER BY 1""",
    "在册按行政部门": """SELECT admin_org_id,count(*),sum(primary_count)
                       FROM mart.roster GROUP BY 1 ORDER BY 1""",
    "完整月工时趋势": """SELECT month_on,sum(hours),sum(workdays) FROM mart.work_by_month
                       GROUP BY 1 ORDER BY 1""",
    "项目投入汇总": """SELECT month_on,count(*),sum(project_hours) FROM mart.project_by_month
                      GROUP BY 1 ORDER BY 1""",
    "培训后实践": """SELECT count(*),count(first_confirmed_on) FROM mart.practice_window""",
    "考核历年分布": """SELECT review_year,grade,count(*) FROM mart.review_history
                      GROUP BY 1,2 ORDER BY 1,2""",
}


def compare(before: Path, after: Path) -> None:
    with duckdb.connect(":memory:", config={"threads": "4", "memory_limit": "5GB"}) as db:
        for key, path in (("v12", before), ("v13", after)):
            db.execute("ATTACH '" + path.resolve().as_posix().replace("'", "''") + f"' AS {key} (READ_ONLY)")
        db.execute("SET enable_external_access=false")
        names = []
        for key in ("v12", "v13"):
            names.append(db.execute("""
                SELECT table_schema||'.'||table_name, list(column_name||':'||data_type ORDER BY ordinal_position)
                FROM information_schema.columns WHERE table_catalog=? AND table_schema IN ('core','mart')
                GROUP BY 1 ORDER BY 1""", [key]).fetchall())
        if names[0] != names[1] or len(names[0]) != 94:
            raise ValueError("Changed business columns or inventory")
        total = 0
        for table in [t for t, _ in names[0]] + ["ingest.identity_map", "ingest.quality_issue",
                                               "ingest.lineage_input"]:
            for left, right in (("v12", "v13"), ("v13", "v12")):
                query = f"SELECT * FROM {left}.{table} EXCEPT ALL SELECT * FROM {right}.{table}"
                if db.execute(f"SELECT EXISTS({query})").fetchone()[0]:
                    raise ValueError(f"Changed rows: {table}")
            if table.startswith("core."):
                total += db.execute(f"SELECT count(*) FROM v13.{table}").fetchone()[0]
        print(f"Exact multiset match: 81 core ({total} rows), 13 mart, identities, issues and links.")


def benchmark(paths: list[Path], runs: int) -> None:
    from contextlib import ExitStack
    with ExitStack() as stack:
        conns = [stack.enter_context(duckdb.connect(str(p.resolve()), read_only=True, config=CONFIG))
                 for p in paths]
        for version, path in enumerate(paths):
            print(("V1.2", "V1.3")[version], path.stat().st_size, "bytes")
        people = conns[0].execute("SELECT DISTINCT person_id FROM core.attendance ORDER BY 1").fetchall()
        print("DuckDB", duckdb.__version__, "threads=4, runs=", runs, "median and p95 ms")
        for label, sql in CASES.items():
            samples = [[] for _ in conns]
            for i in range(-3, runs):
                args = people[(len(people)//2 + i*89) % len(people)] if "?" in sql else ()
                if label in ("按日记录号查一行","来源号查定位"):
                    args = ("daily:" + str((560000 + i*76231) % 1120091),)
                results = []
                for idx in sorted(range(len(conns)), reverse=bool(i % 2)):
                    start = time.perf_counter_ns()
                    rows = conns[idx].execute(sql, args).fetchall()
                    samples[idx].append((time.perf_counter_ns()-start)/1e6)
                    results.append(rows)
                if results[0] != results[-1]:
                    raise ValueError(f"Query mismatch: {label}")
            values = []
            for times in samples:
                actual = times[3:]
                values.extend([statistics.median(actual), sorted(actual)[(95*runs-1)//100]])
            print(label, *(f"{x:.3f}" for x in values), flush=True)
        # V1.3 callers may filter the physical integer key for point lookups.
        if len(conns) == 2:
            times = []
            for i in range(-3, runs):
                row_no = (560000 + i*76231) % 1120091
                start = time.perf_counter_ns()
                value = conns[1].execute("""
                    SELECT b.dataset||'#'||r.row_no FROM ingest.row_ref r
                    JOIN ingest.batch b ON b.id=r.batch_id WHERE r.batch_id=? AND r.row_no=?
                """, ["daily", row_no]).fetchone()
                times.append((time.perf_counter_ns()-start)/1e6)
                if value != ("hr_plus.day#"+str(row_no),):
                    raise ValueError("Unexpected physical locator")
            print("整数键查定位", f"{statistics.median(times[3:]):.3f}",
                  f"{sorted(times[3:])[(95*runs-1)//100]:.3f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path, nargs="?")
    parser.add_argument("--runs", type=int, default=31)
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("runs must be positive")
    if args.after:
        compare(args.before, args.after)
    benchmark([p for p in (args.before, args.after) if p], args.runs)
