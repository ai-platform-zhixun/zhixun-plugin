"""Local development connector. Executed only inside the existing WeKnora hr-stats container."""
import sys, json, http.client
from contextlib import closing
sys.path.insert(0, "/srv/hr")
from server import AUTH
from query_hr import connect, use_edition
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
info=call("initialize",{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"zx-hr-profile","version":"0.1.16"}})
if info["serverInfo"]["name"]!="hr-stats": raise ValueError("service")
call("notifications/initialized",{},None)
def data(topic,name="hr_portrait",**args):
    result=call("tools/call",{"name":name,"arguments":dict(topic=topic,edition="拟真版",**args)},2)
    if result.get("isError"):raise ValueError(topic)
    value=json.loads(result["content"][0]["text"])
    if value.get("数据版本")!="拟真版":raise ValueError("edition")
    return value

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
from display import COMPANY, PEOPLE, TAGS, organization, individual, select, ASOF
from portrait import structure, workload
from datetime import date, datetime
from decimal import Decimal
import hashlib, base64
request=json.loads(base64.b64decode(INPUT))
path=request.get("path",[])
tags=[TAGS[i] for i in request.get("tags",[])]
out=dict(edition="simulation",version="P1-20261219.1",date="2026-12-19",path=path,tags=request.get("tags",[]))
if ASOF!=date(2026,12,19):raise ValueError("date")
def clean(v):
    if isinstance(v,Decimal):return float(v)
    if isinstance(v,datetime):return v.strftime("%H:%M")
    if isinstance(v,date):return v.isoformat()
    return str(v)
def days(cur,ids):
    cur.execute("""SELECT work_day,count(*),round(avg(hours),2),
      floor(avg(extract(epoch FROM day_in::time)/60)),floor(avg(extract(epoch FROM day_out::time)/60)),
      count(day_in),count(day_out)
      FROM profile_v1.display_days WHERE emp=ANY(%s) AND hours BETWEEN 0 AND 24
      GROUP BY work_day ORDER BY work_day""",(ids,))
    return [dict(date=d.isoformat(),n=n,hours=float(v),start=int(b) if bn else None,end=int(e) if en else None,
               ins=bn,outs=en) for d,n,v,b,e,bn,en in cur.fetchall()]
def person(cur):
    if "find" in request:
        text=request["find"].strip()
        out["matches"]=select(cur,'''SELECT emp AS code,"姓名" AS name,unit,dept,post
        FROM profile_v1.display_facts JOIN hr.people ON emp="工号"
        WHERE active AND (%s='' OR emp=%s OR strpos("姓名",%s)>0)
        ORDER BY (emp=%s) DESC,emp LIMIT 12''',(text,text,text,text))
        return
    code=request["employee"]
    rows=select(cur,"select * from profile_v1.display_facts where active and emp=%s",(code,))
    if len(rows)!=1:raise ValueError("identity")
    s=rows[0]
    records={}
    for d in PEOPLE:
        records.update(individual(cur,s,d))
    if records["基本信息"]["工号"]!=code:raise ValueError("employee")
    records["基本信息"].update(单位=s["unit"],部门=s["dept"])
    out.update(person=records,days=days(cur,[code]),scope=hashlib.sha256(code.encode()).hexdigest())
def compare(cur,unit,items):
    # Weekly quartiles use valid person-weeks, weekdays use day-shift records.
    cur.execute("""WITH people AS (
      SELECT CASE WHEN %s='' THEN unit ELSE dept END AS label,emp,total_hours,weeks,tags,work_status,trips,leave_days
      FROM profile_v1.display_facts WHERE active AND (%s='' OR unit=%s) AND tags @> %s::text[]
    ), per AS (
      SELECT label,count(*),round(avg(total_hours) filter(where weeks=1),2),count(*) filter(where weeks=1),
        percentile_cont(ARRAY[0,0.25,0.5,0.75,1]) WITHIN GROUP(ORDER BY total_hours) filter(where weeks=1),
        count(*) filter(where work_status='在岗'),sum(trips),round(avg(leave_days),2),
        count(*) filter(where '有资格登记'=ANY(tags)),count(*) filter(where '有360测评'=ANY(tags))
        FROM people GROUP BY label
    ), daily AS (
      SELECT label,floor(avg(extract(epoch FROM day_in::time)/60)) first_in,
      floor(avg(extract(epoch FROM day_out::time)/60)) last_out,
      """+",".join("round(avg(hours) filter(where extract(isodow from work_day)="+str(i)+"),2)" for i in range(1,6))+"""
      FROM people JOIN profile_v1.display_days USING(emp) WHERE hours BETWEEN 0 AND 24 GROUP BY label
    ) SELECT per.*,daily.* FROM per LEFT JOIN daily USING(label)""",(unit,unit,unit,tags))
    results={r[0]:r for r in cur.fetchall()}
    clock=lambda n: "%02d:%02d"%(int(n)//60,int(n)%60) if n is not None else None
    for g in items:
        r=results.get(g["label"])
        if not r:
            g.update(count=0,hours=None,weeks=0,end=None,weekdays=[None]*5)
            continue
        g.update(count=r[1],box=r[4],present=r[5],trips=r[6],leave=r[7],qualified=r[8],reviews=r[9],
                 start=clock(r[11]),dailyEnd=clock(r[12]),weekdays=list(r[13:]))
        if tags:g.update(hours=r[2],weeks=r[3],end=clock(r[12]))
def company(cur):
    units=groups()
    unit=units[path[0]]["label"] if path else ""
    if path and not unit:raise ValueError("unit")
    depts=groups(unit) if unit else []
    dept=depts[path[1]]["label"] if len(path)==2 else ""
    if len(path)==2 and not dept:raise ValueError("department")
    if request.get("roster") is True:
        if not unit or not dept:raise ValueError("scope")
        cur.execute("""SELECT emp,"姓名",post,work_status,
          CASE WHEN weeks=1 THEN total_hours END
          FROM profile_v1.display_facts JOIN hr.people ON emp="工号"
          WHERE active AND unit=%s AND dept=%s AND tags @> %s::text[] ORDER BY emp""",(unit,dept,tags))
        rows={e:dict(code=e,name=name,post=post,status=status,hours=h,daily=[None]*5)
              for e,name,post,status,h in cur.fetchall()}
        cur.execute("""SELECT emp,work_day,avg(hours) FROM profile_v1.display_days
          WHERE emp=ANY(%s) AND work_day BETWEEN '2026-12-07' AND '2026-12-11'
          AND hours BETWEEN 0 AND 24 GROUP BY emp,work_day""",(list(rows),))
        for e,d,h in cur.fetchall():rows[e]["daily"][d.day-7]=round(h,2)
        out.update(roster=list(rows.values()),unit=unit,dept=dept)
        return
    r=check(data("综合画像",unit=unit,department=dept))
    staff=select(cur,"""SELECT * FROM profile_v1.display_facts WHERE active AND (%s='' OR unit=%s)
                  AND (%s='' OR dept=%s) AND tags @> %s::text[] ORDER BY emp""",(unit,unit,dept,dept,tags))
    n=len(staff)
    compare(cur,unit,depts if unit else units)
    out.update(units=units,depts=depts,count=n)
    if not n:return
    if not tags and n!=r["匹配数"]:raise ValueError("roster")
    if not path and tags and data("画像标签",tags=tags)["匹配人数"]!=n:raise ValueError("cohort")
    s,p,a,h=[organization(cur,staff,k)[k] for k in COMPANY]
    w=workload(staff)
    ds=days(cur,[x["emp"] for x in staff])
    if not path and not tags:
        t=data("画像展示",dimension="工时投入")["画像"]["工时投入"]
        if [(v["日期"],v["有记录人数"],v["登记日均小时"]) for v in t["日班登记"]]!=[(d["date"],d["n"],d["hours"]) for d in ds] or t["有效人周"]!=w["有效人周"] or t["平均周工时"]!=w["平均周工时"]:raise ValueError("reconciliation")
    h.pop("日班登记",None)
    a["资格与360交集"]=sum("有资格登记" in v["tags"] and "有360测评" in v["tags"] for v in staff)
    out.update(education=s["学历分类"],ages=s["基本年龄段"],status=p["状态"],
        masters=structure(staff)["硕士及以上人数"],age=s["平均年龄"],hired=p["本年入职且当前在册人数"],
        transfers=p["年内已轮岗人数"],promotions=p["年内晋升人数"],retire=p["未来三年预计退休人数"],
        certificates=a["资格记录数"],qualified=a["有资格登记人数"],reviews=a["历史360受评人数"],
        reports=a["关联研究文稿份数"],tasks=a["任务登记条数"],
        hours=w["平均周工时"],weeks=w["有效人周"],end=w["平均下班时间"],punches=w["有效打卡条数"],
        trips=w["年内已完成出差次数"],leave=w["人均休假天数"],days=ds,org=[s,p,a,h])
with use_edition("拟真版"),closing(connect()) as db,db,db.cursor() as cur:
    cur.execute("SELECT current_user,current_setting('transaction_read_only'),current_database()")
    if cur.fetchone()!=("hr_core_ro","on","hr_sim_20261219"):raise ValueError("role")
    if "path" in request:company(cur)
    else:person(cur)
print(json.dumps(out,ensure_ascii=True,allow_nan=False,default=clean))
