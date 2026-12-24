"""Local development connector. Executed only inside the existing WeKnora hr-stats container."""
import sys, json, http.client
from contextlib import closing
sys.path.insert(0, "/srv/hr")
from server import AUTH
from query_hr import connect
path=json.loads(sys.argv[1])
assert type(path)==list and len(path)<=2 and all(type(i)==int and 0<=i<512 for i in path)
def call(method,params,idx=1):
    c=http.client.HTTPConnection("127.0.0.1",8098,timeout=8)
    msg=dict(jsonrpc="2.0",method=method,params=params)
    if idx:msg["id"]=idx
    headers={"Content-Type":"application/json","Authorization":AUTH}
    c.request("POST","/mcp",json.dumps(msg),headers)
    res=c.getresponse()
    if res.status not in (200,202):raise ValueError("MCP status "+str(res.status))
    raw=res.read(2097152)
    c.close()
    if idx:return json.loads(raw)["result"]
info=call("initialize",{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"zx-hr-profile","version":"0.1.11"}})
if info["serverInfo"]["name"]!="hr-stats": raise ValueError("service")
call("notifications/initialized",{},None)
def data(topic,name="hr_portrait",**args):
    result=call("tools/call",{"name":name,"arguments":dict(topic=topic,**args)},2)
    if result.get("isError"):raise ValueError(topic)
    return json.loads(result["content"][0]["text"])

def check(r):
    if r["版本"]!="P1-20261219.1" or r["基准日"]!="2026-12-19":raise ValueError("version")
    return r
def groups(unit=""):
    items=[]
    while True:
        g=check(data("部门对比" if unit else "单位对比",unit=unit,limit=30,offset=len(items)))
        for x in g["分组"]:
            items.append(dict(label=x["部门" if unit else "单位"],count=x["在册人数"],
                hours=x["平均周工时"],weeks=x["有效人周"],end=x["平均下班时间"]))
        if not g["还有下一页"]:break
        if not g["分组"] or len(items)>=512:raise ValueError("pagination")
    if len(items)!=g["分组总数"]:raise ValueError("incomplete")
    return items
units=groups()
unit=(units[path[0]]["label"] if path else "")
if path and not unit:raise ValueError("unit")
depts=groups(unit) if unit else []
dept=depts[path[1]]["label"] if len(path)==2 else ""
if len(path)==2 and not dept:raise ValueError("department")
r=check(data("综合画像",unit=unit,department=dept))
s,p,a,h=[r[k] for k in ["组织结构","人员配置","组织能力","工时投入"]]
if r["匹配数"]!=s["在册人数"] or r["匹配数"]!=(depts[path[1]]["count"] if dept else units[path[0]]["count"] if unit else sum(x["count"] for x in units)):
    raise ValueError("roster")
# Only the active roster and aggregate day-shift view granted to hr_core_ro.
# Filter parameters never come from raw client text.
with closing(connect()) as db,db,db.cursor() as cur:
    cur.execute("SELECT current_user,current_setting('transaction_read_only'),current_database()")
    if cur.fetchone()!=("hr_core_ro","on","hr_core_20261219"):raise ValueError("role")
    cur.execute("""SELECT work_day,count(*),round(avg(hours),2),
      floor(avg(extract(epoch FROM day_in::time)/60)),floor(avg(extract(epoch FROM day_out::time)/60)),
      count(day_in),count(day_out)
      FROM profile_v1.display_days d JOIN profile_v1.staff s USING(emp)
      WHERE active AND (%s='' OR unit=%s) AND (%s='' OR dept=%s)
      AND d.hours BETWEEN 0 AND 24 GROUP BY work_day ORDER BY work_day""",(unit,unit,dept,dept))
    days=[dict(date=d.isoformat(),n=n,hours=float(v),start=int(b) if bn else None,end=int(e) if en else None,
               ins=bn,outs=en) for d,n,v,b,e,bn,en in cur.fetchall()]
if not path:
    detail=data("画像展示",dimension="工时投入")
    if detail["截至"]!=r["基准日"]:raise ValueError("date")
    t=detail["画像"]["工时投入"]
    if [(v["日期"],v["有记录人数"],v["登记日均小时"]) for v in t["日班登记"]]!=[(d["date"],d["n"],d["hours"]) for d in days] or t["有效人周"]!=h["有效人周"] or t["平均周工时"]!=h["平均周工时"]:raise ValueError("reconciliation")
out=dict(version=r["版本"],date=r["基准日"],units=units,depts=depts,path=path,days=days,
 count=s["在册人数"],education=s["学历分类"],ages=s["基本年龄段"],status=s["当日工作状态"],
 masters=s["硕士及以上人数"],age=s["平均年龄"],hired=p["本年入职且当前在册人数"],
 transfers=p["年内已轮岗人数"],promotions=p["年内晋升人数"],retire=p["未来三年预计退休人数"],
 certificates=a["资格记录数"],qualified=a["有资格登记人数"],reviews=a["测评"]["360受评人数"],
 reports=a["成果"]["关联研究文稿份数"],tasks=a["成果"]["任务"]["登记条数"],
 hours=h["平均周工时"],weeks=h["有效人周"],end=h["平均下班时间"],punches=h["有效打卡条数"],
 trips=h["年内已完成出差次数"],leave=h["人均休假天数"])
print(json.dumps(out,ensure_ascii=True,allow_nan=False))
