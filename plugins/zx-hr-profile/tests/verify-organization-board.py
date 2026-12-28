"""Expected answers derived independently from the approved November demo tables."""
from pathlib import Path
import os
import sys
import json
import duckdb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "runtime"))
from portrait_v2 import v2_read, v2_approved


def verify(file):
    with duckdb.connect(str(file),read_only=True,config={"enable_external_access":False,"threads":2}) as db:
        def scope(path):
            with db.cursor() as cur:
                return v2_read(cur,{"path":path})
        root = scope([])
        nodes = root["profile"]["insights"]
        def get(org):
            row = next(r for r in root["directory"] if r["department"]==org)
            return scope(row["path"])["profile"]["insights"]
        def branches(group):
            return {r["label"]:r["facts"] for r in group["children"]}
        assert (nodes["work"]["met"],nodes["work"]["due"])==(176,183)
        f=nodes["facts"]
        assert (f["slots"],f["frozen"],f["short"],f["over"])==(1542,2,9,1)
        assert (f["high"],f["sustained"],f["frequent"])==(287,1,3)
        assert f["party"] is not None and f["conflicts"]==2
        assert f["next"] and f["late"]
        assert branches(nodes)["市场服务公司"]["frequent"]==3
        fc=scope([next(i for i,x in enumerate(root["units"]) if x["label"]=="飞创公司")])["profile"]["insights"]
        assert branches(fc)["审计部"]["party"] is None
        assert branches(fc)["智能产品部"]["conflicts"]==2
        assert branches(fc)["测试二部"]["over"]==1
        assert fc["facts"]["slots"]==406 and fc["facts"]["short"]==5
        for value in [nodes,fc]:
            assert all(k not in json.dumps(value,ensure_ascii=False,default=str) for k in ("杜旭轩","萧晗和","E11-","E21-"))
            for key in ["high","sustained","frequent","slots","short","over","verified","conflicts"]:
                assert sum(r["facts"][key] for r in value["children"])==value["facts"][key],key
        z=get("测试二部")["facts"]
        assert (z["slots"],z["short"],z["over"],z["party"])==(22,1,1,4)
        assert any(r["label"]=="非功能测试工程师" and r["short"]==1 for r in z["roles"])
        assert any(r["label"]=="功能测试工程师" and r["over"]==1 for r in z["roles"])
        assert get("交割部")["facts"]["ages"]==[3,10,11]
        smart=get("智能产品部")
        assert smart["facts"]["slots"]==20 and smart["facts"]["conflicts"]==2
        assert smart["facts"]["party"]==7 and smart["facts"]["verified"]==15
        assert "party" not in json.dumps(v2_read(db.cursor(),{"employee":root["directory"][0]["id"]}),default=str)
        assert v2_approved(file)
    print("PASS group, unit, role placement, aggregate privacy, high load, travel and dispatch conflict")


if __name__=="__main__":
    verify(Path(os.environ.get('ZHIXUN_HR_DATA_DIR',ROOT/'data'))/'engine/hr-data.duckdb')
