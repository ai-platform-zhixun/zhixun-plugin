"""Run against the local simulation without materializing projections."""
import json
import os
from pathlib import Path
import sys
import duckdb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "runtime"))
from portrait_v2 import v2_approved, v2_read


def check(db, query, expected):
    with db.cursor() as view:
        response = v2_read(view, query)
    p = response["profile"]
    assert len(p["sections"]) == expected and p["headline"] and p["detail"]
    for section in p["sections"]:
        for table in section["tables"]:
            assert all(len(r["values"]) == len(table["columns"]) for r in table["rows"]), table["title"]
    json.dumps(response, ensure_ascii=False, default=str, allow_nan=False)
    return response


def main():
    path = Path(os.environ.get("ZHIXUN_HR_DATA_DIR", ROOT / "data")) / "engine/hr-data.duckdb"
    assert v2_approved(path)
    with duckdb.connect(str(path),read_only=True,config={"enable_external_access":False,"threads":2}) as probe:
        local=("R01",) in probe.execute("SHOW TABLES").fetchall()
    if local:
        import runpy
        os.environ['ZHIXUN_HR_DATA_DIR']=str(path.parents[1])
        runpy.run_path(str(ROOT/'tests/verify-local-book.py'),run_name='__main__')
        return
    size = path.stat().st_size
    with duckdb.connect(str(path), read_only=True, config={"enable_external_access":False,"threads":2}) as db:
        tables = db.execute("SHOW TABLES").fetchall()
        assert len(tables) == (55 if ("O27",) in tables else 54 if ("O26",) in tables else 53 if ("O18",) in tables else 48 if ("O15",) in tables else 46)
        total=0
        for (t,) in tables:
            n,unique = db.execute(f'SELECT count(*),count(DISTINCT 记录号) FROM "{t}"').fetchone()
            assert n == unique, t
            total += n
        group = check(db, {}, 4)
        assert len({r["id"] for r in group["directory"]})==len(group["directory"])==1532
        n_org=1
        for i, unit in enumerate(group["units"]):
            assert check(db, {"path":[i]},4)["profile"]["count"]==unit["count"]
            n_org+=1
            for dept in group["structure"][i]:
                p = check(db, {"path":[i,dept["index"]]},4)["profile"]
                assert p["title"]==dept["label"] and p["count"]==dept["count"]
                n_org+=1
        print(f"PASS tables={len(tables)}, rows={total}, organizations={n_org}",flush=True)
        dimensions=[0]*7
        for i, r in enumerate(group["directory"]):
            p=check(db, {"employee":r["id"]},7)["profile"]
            assert p["title"]==r["name"]
            text=json.dumps(p,ensure_ascii=False,default=str)
            assert not any(token in text for token in ["仅本人","本人演示","情境自述V1","体验回顾V1"])
            for k,s in enumerate(p["sections"]):
                assert s["heading"] and s["detail"] and any(t["rows"] for t in s["tables"]), (r["id"],s["title"])
                dimensions[k]+=1
            assert len(p["sections"][6]["tables"][0]["rows"])==5
            assert len(p["sections"][6]["tables"][1]["rows"])==2
            if (i+1)%500==0:
                print(f"Verified {i+1} employees",flush=True)
        assert db.execute("SHOW TABLES").fetchall()==tables
    assert size==path.stat().st_size and v2_approved(path) and not Path(str(path)+".wal").exists()
    print(f"PASS employees={i+1}, leadership dimensions={dimensions}, bytes={size}, unchanged SHA-256, no WAL")


if __name__=="__main__":
    main()
