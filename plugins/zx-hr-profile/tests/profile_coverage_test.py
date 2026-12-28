"""Offline scope regression for the released V1.3 demonstration only."""
from pathlib import Path
import json
import os
import sys
import tempfile
import duckdb

def run():
    arguments = sys.argv.copy()
    root = Path(__file__).resolve().parents[1]
    reader = {"__name__": "tests"}
    for name in ("profile_metrics", "roster_cases", "portrait_source", "profile_queries", "standard_semantics",
                 "standard_catalog", "profile_store", "tag_workflow", "field_rules", "read_profile"):
        exec((root / "runtime" / (name + ".py")).read_text(encoding="utf8"), reader)
    source = root / "data/engine/hr-data.duckdb"
    with tempfile.TemporaryDirectory() as tmp, duckdb.connect(str(source), read_only=True,
            config={"enable_external_access":False,"threads":2}) as db:
        os.environ["ZHIXUN_HR_TAG_HOME"] = tmp
        sys.argv = ["test", str(source)]
        def read(**body):
            return reader["read_profile"](db, {"tags":[], **body})
        group = read(path=[])
        assert group["release"] == reader["INSIGHT_RELEASE"]
        rows = group["facts"]["coverage"]
        assert sum(r["人数"] for r in rows) == group["count"] == 1532
        assert sum(r["人数"] for r in rows if not r["部门"]) == 13
        assert len({(r["单位"],r["部门"]) for r in rows if r["部门"]}) == 81
        assert sum(r["新人"] for r in rows) == 42
        assert all(r["男"]+r["女"]==r["人数"] and 0 <= r["党员"] <= r["人数"]
                   and r["硕士"]+r["博士"]<=r["人数"] for r in rows)
        assert sum(r["党员"] for r in rows) == group["facts"]["summary"][0]["党员含预备"]
        assert sum(r["硕士"] for r in rows) == group["education"]["硕士"]
        assert not read(path=[],tags=[0])["facts"].get("coverage")
        people = read(op="directory",q="",unit="",dept="",sort="organization",desc=False,page=0,segment=0)["entries"]
        schedule=group["facts"]["rotation"]
        assert group["transfers"]==5 and group["org"][1]["年内轮岗事件数"]==7
        assert sum(r["计划"] for r in schedule)==group["org"][1]["快照次日至次年末计划轮岗人数"]==135
        assert sum(r["重合"] for r in schedule)==4
        assert sum(r["计划"] for r in schedule if str(r["日期"])<="2027-03-31")==37
        assert sum(r["已定"] for r in schedule)==107
        assert sum(r["交流"] for r in schedule)==1
        assert sum(r["次数"] for r in schedule)==7
        assert all(not r.get("姓名") and not r.get("工号") for r in schedule)
        assert "rotation" not in read(path=[],tags=[0])["facts"]
        hq=read(path=[next(i for i,r in enumerate(group["units"]) if r["label"]=="集团本部")])
        team=read(path=hq["path"]+[next(i for i,r in enumerate(hq["depts"]) if r["label"]=="信息科技二部")])
        planned=[r for r in team["facts"]["rotation"] if r["计划"]]
        assert team["transfers"]==0 and len(planned)==team["org"][1]["快照次日至次年末计划轮岗人数"]
        assert sum(r["交流"] for r in planned)==1
        gao=next(r for r in planned if r["姓名"]=="高帆")
        person_plan=read(employee=gao["工号"])
        assert person_plan["facts"]["rotation"]==[gao]
        assert str(gao["日期"])==str(person_plan["person"]["基本信息"]["计划轮岗日"])=="2027-03-01"
        assert not gao["已定"] and "交易系统" in gao["方向"]
        assert not read(employee=next(r for r in read(find="张晨")["matches"] if r["dept"]=="信息科技二部")["code"])["facts"]["rotation"]
        trade=read(path=hq["path"]+[next(i for i,r in enumerate(hq["depts"]) if r["label"]=="交易部")])
        changes=trade["facts"]["rotation"]
        assert {r["工号"] for r in changes if r["计划"]}=={"DCEE00345","DCEE00464"}
        assert sum(r["生效"] for r in changes)==1 and sum(r["已定"] for r in changes)==1
        for r in changes:
            assert read(employee=r["工号"])["facts"]["rotation"]==[r]
        assert read(employee="DCEE00350")["facts"]["rotation"][0]["计划"]==1
        distinct=set()
        for item in people[:20]:
            record=read(employee=item["emp"])
            assert not record["facts"].get("coverage")
            task=record["person"]["成就信息"]["个人贡献"][0]
            distinct.add(task["事项"])
            assert any(p["项目"]==task["事项"] for p in record["facts"]["projects"])
            assert record["facts"]["annual"]
            assert record["person"]["基本信息"]["姓名"]==item["name"]
        assert len(distinct)==20
        assert read(employee=people[20]["emp"])["person"]["成就信息"].get("个人贡献")
        if "--ui-data" in arguments:
            from decimal import Decimal
            import subprocess
            with subprocess.Popen(["node","scripts/coverage-check.mjs"],cwd=root,stdin=subprocess.PIPE,
                    text=True,encoding="utf8") as worker:
                def emit(record):
                    worker.stdin.write(json.dumps(record,ensure_ascii=False,
                        default=lambda v:float(v) if isinstance(v,Decimal) else str(v))+"\n")
                def rotation_totals(records):
                    return tuple(sum(r[key] for r in records)
                                 for key in ("计划","生效","次数","已定","交流","重合"))
                emit(group)
                detailed=[]
                for unit_index,unit in enumerate(group["units"]):
                    company=read(path=[unit_index])
                    assert company["count"]==unit["count"]
                    aggregate=company["facts"]["rotation"]
                    assert all(not r.get("工号") and not r.get("姓名") and not r.get("交接") for r in aggregate)
                    assert rotation_totals(aggregate)==rotation_totals([r for r in schedule if r["单位"]==unit["label"]])
                    emit(company)
                    for dept_index,dept in enumerate(company["depts"]):
                        if not dept["label"]:
                            continue
                        team=read(path=[unit_index,dept_index])
                        assert team["count"]==dept["count"]
                        cohort=team["facts"]["coverage"]
                        assert len(cohort)==1
                        assert cohort[0] in rows
                        assert cohort[0]["单位"]==unit["label"] and cohort[0]["部门"]==dept["label"]
                        changes=team["facts"]["rotation"]
                        assert rotation_totals(changes)==rotation_totals([r for r in aggregate if r["部门"]==dept["label"]])
                        assert all(r["工号"] and r["姓名"] and (not r["计划"] or r["方向"]) for r in changes)
                        detailed.extend(changes)
                        emit(team)
                assert rotation_totals(detailed)==rotation_totals(schedule)
                assert len({r["工号"] for r in detailed if r["计划"]})==135
                assert len({r["工号"] for r in detailed if r["生效"]})==5
                for entry in people[:20]:
                    emit(read(employee=entry["emp"]))
                worker.stdin.close()
                if worker.wait():
                    raise RuntimeError("Profile check failed")
        print("PASS 88 department identities, complete roster totals, 20 linked contributions, filtered scope and roster extension")

if __name__ == "__main__":
    run()
