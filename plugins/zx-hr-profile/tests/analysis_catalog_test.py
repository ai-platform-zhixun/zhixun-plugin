"""Regression with synthetic in-memory data. Run from the plugin directory."""
import runpy
from collections import defaultdict
from datetime import date

import duckdb

catalog = runpy.run_path("runtime/analysis_catalog.py", init_globals={
    **runpy.run_path("runtime/field_semantics.py"),
    "defaultdict": defaultdict, "date": date, "ASOF": date(2026, 12, 19)
})["analysis_catalog"]

with duckdb.connect(":memory:") as db:
    db.execute("""
        CREATE SCHEMA profile_v1;
        CREATE SCHEMA hr;
        CREATE SCHEMA hr_plus;
        CREATE SCHEMA sim36;
        CREATE TABLE profile_v1.display_facts AS
          SELECT i AS emp,i<6 AS active,[]::VARCHAR[] AS tags FROM range(1,7) a(i);
        CREATE TABLE hr_plus.people AS
          SELECT emp, 'U' || (emp%2) AS unit,'D' AS dept FROM profile_v1.display_facts;
        CREATE TABLE hr.t07 AS
          SELECT emp AS 工号,y AS 考核年度,' 优秀 ' AS 考核等级
          FROM profile_v1.display_facts CROSS JOIN range(2023,2026) b(y) WHERE emp NOT IN (4,5);
        INSERT INTO hr.t07 VALUES (2,2023,'优秀'),(4,2023,'优秀'),(4,2024,'优秀'),(4,2026,'优秀');
        UPDATE hr.t07 SET 考核等级=' ' WHERE 工号=3 AND 考核年度=2024;
        CREATE TABLE hr_plus.monthly(emp INTEGER, month DATE, trips INTEGER, project_hours INTEGER);
        INSERT INTO hr_plus.monthly VALUES (1,'2026-11-01',1,6),(1,'2026-12-01',0,2);
        CREATE TABLE sim36.project_month(emp INTEGER, month DATE, hours INTEGER);
        INSERT INTO sim36.project_month VALUES (1,'2026-11-01',4),(1,'2026-11-01',2);
        CREATE TABLE hr_plus.trips(emp INTEGER, b DATE, e DATE);
        INSERT INTO hr_plus.trips VALUES (1,'2026-11-01','2026-11-02'),(1,'2026-12-18','2026-12-21');
        CREATE TABLE hr_plus.outputs(emp INTEGER, adopted DATE, status VARCHAR);
        CREATE TABLE hr.unlisted(emp INTEGER);
    """)
    result = catalog(db)
    assert result["histogram"] == [0, 0, 0, 1]
    assert result["datasets"]["reviews"] == [12, 4]
    assert result["datasets"]["hours"] == (1, 1)
    assert result["datasets"]["trips"] == (1, 1)
    assert result["checks"] == dict(departments=1, pairs=2, missingOrg=0, invalid=2,
                                    tripMismatch=0, legacyCount=0, legacyDiff=1, monthDiff=0)
    assert not any(source["name"] == "hr.unlisted" for source in result["sources"])
    db.execute("INSERT INTO hr_plus.people SELECT * FROM hr_plus.people WHERE emp=1")
    try:
        catalog(db)
    except ValueError as error:
        assert str(error) == "Invalid staff mapping"
    else:
        raise AssertionError("Duplicate staff mapping accepted")
print("PASS synthetic analysis boundaries")
