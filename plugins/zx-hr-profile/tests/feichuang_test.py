"""Run against the staged release before switching the business file."""
from pathlib import Path
import sys
import duckdb

EXPECTED = "交易产品部 结算产品部 业务产品部 数据产品部 金融产品部 办公产品部 智能产品部 技术平台部 系统部 纪检办公室 审计部 财务部 人力部 办公室".split()
source = Path(sys.argv[1] if len(sys.argv)>1 else 'data/engine/hr-data.duckdb')
with duckdb.connect(str(source), read_only=True) as db:
    assert db.execute("SELECT count(*),count(distinct person_id) FROM mart.roster").fetchone()==(1532,1532)
    rows=db.execute("""SELECT display_name,own_count,dept_depth FROM mart.org_headcount
        WHERE unit_name='飞创公司' AND kind<>'UNIT' ORDER BY seq""").fetchall()
    assert [r[0] for r in rows]==EXPECTED, rows
    assert sum(n for _,n,_ in rows)==402 and all(n>0 and depth==1 for _,n,depth in rows)
    assert db.execute("""SELECT count(*),count(distinct m.person_id) FROM mart.org_membership m
      JOIN mart.roster r USING(person_id) WHERE m.unit_name='飞创公司'
      AND r.org_id=m.dept_id AND r.admin_count=1 AND NOT pending""").fetchone()==(402,402)
    db.execute("""CREATE TEMP VIEW team AS
        SELECT m.person_id, min(e.from_on) joined_on
        FROM mart.org_membership m JOIN core.employment e USING(person_id)
        WHERE unit_name='飞创公司' AND dept_name='智能产品部' GROUP BY 1""")
    assert db.execute("""SELECT count(*),countif(joined_on BETWEEN '2023-11-30' AND '2026-11-30'),
        countif(joined_on>'2023-12-19') FROM team""").fetchone()==(20,10,10)
    assert not db.execute("""SELECT count(*) FROM team JOIN core.review USING(person_id)
        WHERE review_year<year(joined_on) OR confirmed_on<joined_on""").fetchone()[0]
    assert not db.execute("""SELECT count(*) FROM team JOIN core.employment USING(person_id)
        JOIN core.assignment a ON a.employment_id=employment.id WHERE a.from_on<joined_on""").fetchone()[0]
    print("PASS 1532 / 402 / 14 / 20 / 10", [(r[0],r[1]) for r in rows])
