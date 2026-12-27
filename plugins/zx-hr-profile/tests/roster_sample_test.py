"""Offline regression. Count the two rosters but read only a small stratified sample."""
from decimal import Decimal
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import duckdb


def run():
    reader = {"__name__": "tests"}
    for name in ("profile_metrics", "roster_cases", "portrait_source", "profile_queries", "standard_semantics",
                 "standard_catalog", "profile_store", "tag_workflow", "field_rules", "read_profile"):
        exec(Path("runtime", name + ".py").read_text(encoding="utf8"), reader)
    source = Path("data/engine/hr-data.duckdb").resolve()
    sys.argv = ["test", str(source)]
    with tempfile.TemporaryDirectory() as tmp, duckdb.connect(str(source), read_only=True,
            config={"enable_external_access": False, "threads": 2}) as db:
        os.environ["ZHIXUN_HR_TAG_HOME"] = tmp

        def read(**body):
            return reader["read_profile"](db, {"tags": [], **body})

        group = read(path=[])
        assert group["release"] == reader["INSIGHT_RELEASE"]
        assert sum(row["计划"] for row in group["facts"]["rotation"]) == 135
        assert sum(row["已定"] for row in group["facts"]["rotation"]) == 107
        comparable = db.execute("""SELECT count(DISTINCT emp) FROM monthly_work
            WHERE month='2026-11-01' AND workdays>=10 AND hours>=8.5*workdays""").fetchone()[0]
        assert sum(row["本月高负荷"] for row in group["facts"]["coverage"]) == comparable, comparable
        cases = [
            ("集团本部", "商品一部", "执行经理"),
            ("集团本部", "人力资源部（党委组织部）", "高级经理"),
            ("集团本部", "办公室（党委办公室）", "副主任"),
            ("集团本部", "结算部", "经理"),
            ("飞创公司", "交易产品一部", "软件开发工程师"),
            ("飞创公司", "交易产品一部", "软件开发工程师"),
            ("飞创公司", "质控部", "质量管理工程师"),
            ("飞创公司", "系统部", "网络管理工程师"),
            ("飞创公司", "北京分公司 / 开发部", "硬件开发工程师"),
            ("飞创公司", "金融产品部", "总监"),
            ("飞创公司", None, "纪检专员"),
        ]
        payload = []
        for i, (unit, dept, post) in enumerate(cases):
            candidates = db.execute("""SELECT emp, post_start FROM members WHERE unit=?
                AND dept IS NOT DISTINCT FROM ? AND ends_with(post,?) AND
                (insight_actor IS NULL OR starts_with(insight_actor, 'directory-work-'))
                ORDER BY post_start DESC, emp LIMIT 2""", (unit, dept, post)).fetchall()
            assert candidates, (unit, dept, post)
            code, since = candidates[int(i > 0 and cases[i-1] == cases[i])]
            value = read(employee=code)
            b = value["person"]["基本信息"]
            assert (b["工号"], b["单位"], b["部门"]) == (code, unit, dept)
            work = value["person"]["成就信息"].get("个人贡献")
            assert work and len(work) == 1, (unit, dept, "missing work")
            task = work[0]
            assert str(since) <= str(task["日期"]) <= value["date"]
            assert task["个人贡献"] and task["跟进"] and task["专长"]
            assert any(p["项目"] == task["事项"] and p["进度"] == task["进展"] for p in value["facts"]["projects"])
            assert any(r["贡献"] == task["个人贡献"] for r in read(employee=code, detail="achievement")["facts"]["outputs"])
            payload.append(value)
        assert payload[4]["person"]["成就信息"]["个人贡献"][0]["事项"] != payload[5]["person"]["成就信息"]["个人贡献"][0]["事项"]
        assert payload[2]["person"]["基本信息"]["司龄整月"] == 0
        assert not payload[2]["facts"]["annual"]
        sample = payload[4]["person"]
        basic = sample["基本信息"]
        unit = next(i for i, row in enumerate(group["units"]) if row["label"] == "飞创公司")
        depts = read(path=[unit])["depts"]
        dept = next(i for i, row in enumerate(depts) if row["label"] == basic["部门"])
        team = read(path=[unit, dept])
        match = next(r for r in team["facts"]["directoryWork"] if r["工号"] == basic["工号"])
        assert match["贡献"] == sample["成就信息"]["个人贡献"][0]["个人贡献"]
        found = read(op="directory", q=basic["工号"], unit="飞创公司", dept="",
                     sort="organization", desc=True, page=0, segment=0)
        assert found["entries"][0]["emp"] == basic["工号"]
        assert read(employee=basic["工号"])["person"]["成就信息"]["个人贡献"] == sample["成就信息"]["个人贡献"]
        outside = db.execute("SELECT emp FROM members WHERE unit='飞泰公司' ORDER BY emp LIMIT 1").fetchone()[0]
        assert not read(employee=outside)["person"]["成就信息"].get("个人贡献")
        counts = db.execute("""SELECT unit,count(DISTINCT m.emp),count(i.actor) FROM members m
            LEFT JOIN insight_contributions i ON m.insight_actor=i.actor
            WHERE unit IN ('集团本部','飞创公司') GROUP BY unit ORDER BY unit""").fetchall()
        assert counts == [("集团本部",372,372), ("飞创公司",402,402)], counts
        assert db.execute("SELECT count(DISTINCT emp) FROM schooling WHERE school IS NOT NULL").fetchone()[0] == 1521
        print("Roster totals", counts, "sample", len(payload), flush=True)
        subprocess.run(["node", "scripts/roster-sample-check.mjs"], check=True,
                       input=json.dumps([*payload,team], ensure_ascii=False,
                                        default=lambda v: float(v) if isinstance(v,Decimal) else str(v)),
                       text=True, encoding="utf8")


if __name__ == "__main__":
    run()
