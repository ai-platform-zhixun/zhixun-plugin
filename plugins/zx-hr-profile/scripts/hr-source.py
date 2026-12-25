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
info=call("initialize",{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"zx-hr-profile","version":"0.1.17"}})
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
# Cache inside the connector's volatile tmpfs only, after service and role checks.
def snapshot(cur, identity, build):
    # A read never consults source timestamps. One explicit refresh publishes an entire generation.
    import os, stat, tempfile, fcntl
    from pathlib import Path
    folder=Path("/dev/shm/zx-hr-profile-layered-v1")
    folder.mkdir(mode=0o700,exist_ok=True)
    st=folder.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid!=os.getuid() or st.st_mode & 0o077:
        raise ValueError("cache permissions")
    base=dict(identity) if isinstance(identity,dict) else {}
    part=base.pop("detail",None)
    main="directory" if not base else "roster" if base.get("roster") else "core"
    parts=(("basic","career","competency","achievement","effort") if "employee" in base else
           ("structure","staffing","capability","workload")) if main=="core" else ()
    if part is not None and part not in parts:raise ValueError("dimension")
    key=hashlib.sha256(json.dumps(["hr_core_ro","hr_sim_20261219",out["version"],out["date"],base],sort_keys=True).encode()).hexdigest()
    root=folder/key
    root.mkdir(exist_ok=True,mode=0o700)
    manifest=root/"manifest.json"
    def write(file,value):
        tmp=None
        try:
            with tempfile.NamedTemporaryFile(dir=root,delete=False,mode="wb") as f:
                tmp=Path(f.name)
                f.write(value)
            tmp.replace(file)
        finally:
            if tmp:tmp.unlink(missing_ok=True)
    with (root/"lock").open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not request.get("_refresh") and manifest.exists():
            meta=json.loads(manifest.read_bytes())
            name=part or main
            raw=(root/(meta.get("prefix","")+name+".json")).read_bytes()
            if meta["key"]!=key or hashlib.sha256(raw).hexdigest()!=meta["files"][name]:
                raise ValueError("cache integrity")
            out.update(cacheHit=True,revision=meta["revision"])
            return json.loads(raw)
        request.pop("detail",None)
        data={main:build()}
        revision=os.urandom(16).hex()
        if parts:
            initial=out.copy()
            for label in parts:
                out.clear()
                out.update({k:initial[k] for k in ("version","edition","date","path","tags")})
                extend(cur,cohort,label,"employee" in base)
                data[label]=out.copy()
            out.clear()
            out.update({k:initial[k] for k in ("version","edition","date","path","tags")})
        # Alternate slots so a failed explicit refresh cannot damage the selected snapshot.
        prefix="a-"
        if manifest.exists():
            try:
                if json.loads(manifest.read_bytes()).get("prefix")=="a-":prefix="b-"
            except (ValueError,OSError,AttributeError):
                pass
        meta=dict(key=key,revision=revision,prefix=prefix,files={})
        for name,value in data.items():
            raw=json.dumps(value,default=clean,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode()
            write(root/(prefix+name+".json"),raw)
            meta["files"][name]=hashlib.sha256(raw).hexdigest()
        write(manifest,json.dumps(meta).encode())
        out.update(cacheHit=False,revision=revision)
        for previous in ("","a-","b-"):
            if previous!=prefix:
                for name in data:
                    (root/(previous+name+".json")).unlink(missing_ok=True)
        return json.loads((root/(prefix+(part or main)+".json")).read_bytes())
cohort=[]
collected={}
def load_directory(cur):
    # The server owns the projection. Input never supplies SQL identifiers.
    return select(cur,'''SELECT emp,"姓名" AS name,unit,dept,post,grade,work_status,edu,degree,major,
        joined_company,post_start,company_years,post_years,posts,rotation_due,retirement,
        CASE WHEN '有资格登记'=ANY(tags) THEN '已登记' ELSE '未登记' END AS certification,
        CASE WHEN '有360测评'=ANY(tags) THEN '有记录' ELSE '未登记' END AS review,
        CASE WHEN weeks=1 THEN round(total_hours,2) END AS hours,trips,leave_days,reports,papers,tags
        FROM profile_v1.display_facts JOIN hr.people ON emp="工号" WHERE active ORDER BY emp''',())
def directory(cur):
    from collections import Counter
    rows=snapshot(cur,"directory",lambda:load_directory(cur))
    unit,dept,q=request["unit"],request["dept"],request["q"].strip().casefold()
    out["units"]=dict(Counter(r["unit"] for r in rows if r["unit"]))
    out["departments"]=dict(Counter(r["dept"] for r in rows if r["unit"]==unit and r["dept"]))
    base=[r for r in rows if (not unit or r["unit"]==unit) and (not dept or r["dept"]==dept)]
    groups=[base,[r for r in base if r["work_status"]=="在岗"],
        [r for r in base if r["work_status"]=="出差"],
        [r for r in base if r["rotation_due"] and out["date"]<str(r["rotation_due"])<=date(ASOF.year+1,12,31).isoformat()],
        [r for r in base if TAGS[7] in (r["tags"] or [])]]
    out.update(counts=list(map(len,groups)),headcount=len(rows))
    scope=[r for r in groups[request["segment"]]
        if (not q or q==r["emp"].casefold() or q in (r["name"] or "").casefold())
        and all(tag in (r["tags"] or []) for tag in tags)]
    key=request["sort"]
    if key=="organization":
        def position(r):
            post=(r["post"] or "").strip()
            level=1 if post.endswith(("副总监","副主任","副部长","副总经理")) else 0 if post.endswith(("总监","主任","部长","总经理")) else 2
            return r["unit"]!="集团本部",r["unit"] or "",r["dept"]!="管理层",r["dept"] or "",level,r["emp"]
        scope.sort(key=position,reverse=request["desc"])
        filled=scope
    else:
        filled=[r for r in scope if r[key] is not None]
        filled.sort(key=lambda r:r[key], reverse=request["desc"])
        filled.extend(r for r in scope if r[key] is None)
    size=25
    start=request["page"]*size
    entries=filled[start:start+size]
    for row in entries:row.pop("tags")
    out.update(entries=entries,total=len(filled),size=size)
def recent_months(cur,members):
    # Fixed current cohort. Do not silently compare different monthly rosters.
    return select(cur,'''SELECT to_char(month,'YYYY-MM') AS 月份,
      count(distinct emp) AS 记录人数,round(avg(hours),2) AS 人均有效小时,
      round(avg(project_hours),2) AS 人均项目小时,round(avg(study_hours),2) AS 人均学习小时,
      round(avg(workdays),2) AS 人均工作日,
      round(sum(hours)/nullif(sum(workdays),0)::numeric,2) AS 每工作日有效小时
      FROM sim36.monthly WHERE emp=ANY(%s) AND month>=date_trunc('month',%s::date)-interval '3 months'
      AND month<date_trunc('month',%s::date) AND hours IS NOT NULL AND workdays>0
      GROUP BY month ORDER BY month''',(members,ASOF,ASOF))

def extend(cur,ids,part,person_scope):
    if not part:cohort.extend(ids)
    facts={}
    out.update(facts=facts,detail=part)
    if not ids:return
    def rows(name,sql):
        # One authorized cohort per invoker. Several dimensions share the same monthly and team totals.
        if sql not in collected:
            collected[sql]=select(cur,sql,(ids,))
        facts[name]=collected[sql]
    if not part or part in ("effort","career","structure","workload","capability"):
        rows("months","""SELECT to_char(month,'YYYY-MM') AS 月份,count(distinct emp) AS 人数,
        sum(workdays) AS 工作日,round(sum(hours)::numeric,2) AS 工时,
        round(sum(project_hours)::numeric,2) AS 项目,round(sum(study_hours)::numeric,2) AS 学习,
        round(sum(trip_hours)::numeric,2) AS 差旅,count(distinct emp) filter(where courses>0) AS 培训人数,
        count(distinct emp) filter(where projects>0) AS 项目人数,
        count(*) filter(where hours>=8.4*workdays and workdays>0) AS 达标组
        FROM sim36.monthly WHERE emp=ANY(%s) AND hours IS NOT NULL AND workdays>0
        AND month between '2024-01-01' and '2026-12-19' """+
        ("" if part else "AND month>='2026-06-01' " )+"GROUP BY month ORDER BY month")
    if person_scope:
        if not part:
            rows("profile",'''SELECT grade_start AS 职级起始,post_start AS 现岗起始,
              sex AS 性别,affiliation AS 党群,ethnic AS 民族,birthplace AS 出生地,
              to_char("出生日期",'MM-DD') AS 生日 FROM profile_v1.display_facts
              JOIN hr.people ON emp="工号" WHERE emp=ANY(%s)''')
            rows("annual",'''SELECT "考核年度" AS 年度,"考核等级" AS 等级,"绩效分数" AS 分数
              FROM hr.t07 WHERE "工号"=ANY(%s) AND "考核年度"<=2026 AND
              ("考核日期" IS NULL OR "考核日期"<='2026-12-19') ORDER BY 1''')
            rows("courses",'''SELECT on_day AS 日期,course AS 课程,level AS 级别,skill AS 主题,
              score AS 分数,hours AS 学时 FROM sim36.training WHERE emp=ANY(%s) AND
              on_day<='2026-12-19' ORDER BY 1''')
        elif part=="basic":
            rows("team",'''SELECT post AS 岗位,count(*) AS 人数 FROM profile_v1.display_facts
            WHERE active AND (unit,dept) IN (SELECT unit,dept FROM profile_v1.display_facts
            WHERE emp=ANY(%s) AND dept IS NOT NULL AND dept<>'') GROUP BY post ORDER BY 2 DESC''')
        elif part=="achievement":
            rows("stages",'''SELECT project AS 项目,to_char(month,'YYYY-MM') AS 月份,role AS 角色,
            result AS 阶段,hours AS 小时 FROM sim36.project_month WHERE emp=ANY(%s)
            AND end_day<='2026-12-19' ORDER BY month,project''')
        elif part=="competency":
            rows("practice",'''SELECT DISTINCT t.on_day AS 日期,t.course AS 课程,p.project AS 同月项目,p.role AS 角色
              FROM sim36.training t LEFT JOIN sim36.project_month p ON p.emp=t.emp AND
              date_trunc('month',t.on_day)=p.month AND p.end_day<='2026-12-19'
              WHERE t.emp=ANY(%s) AND t.on_day<='2026-12-19' ORDER BY 1''')
    elif not part:
        rows("learning",'''WITH people AS (SELECT unnest(%s::text[]) AS emp),
          learn AS (SELECT DISTINCT emp FROM sim36.training WHERE on_day BETWEEN '2026-01-01' AND '2026-12-19'),
          proj AS (SELECT DISTINCT emp FROM sim36.project_month WHERE month BETWEEN '2026-01-01' AND '2026-12-19')
          SELECT count(learn.emp) AS 培训,count(proj.emp) AS 项目,
          count(*) filter(where proj.emp is not null and learn.emp is not null) AS 两者
          FROM people LEFT JOIN learn USING(emp) LEFT JOIN proj USING(emp)''')
        rows("follow",'''WITH start AS (SELECT emp,project_id,min(start_day) AS d
           FROM sim36.project_month WHERE project_id IS NOT NULL GROUP BY 1,2)
           SELECT count(distinct t.emp) AS 九月培训,
           count(distinct t.emp) filter(where t.on_day+90<='2026-12-19') AS 已满观察期,
           count(distinct s.emp) AS 新项目 FROM sim36.training t LEFT JOIN start s ON t.emp=s.emp
           AND s.d>t.on_day AND s.d<=least(t.on_day+90,date '2026-12-19')
           WHERE t.emp=ANY(%s) AND t.on_day BETWEEN '2026-09-01' AND '2026-09-30' ''')
        rows("bands",'''SELECT CASE WHEN hours<7*workdays THEN '低于100'
           WHEN hours<8.4*workdays THEN '100–120以下' ELSE '120及以上' END AS 区间,
           count(*) AS 人数 FROM sim36.monthly WHERE emp=ANY(%s) AND month='2026-11-01'
           AND hours IS NOT NULL AND workdays>0 GROUP BY 1 ORDER BY 1''')
        rows("leaders",'''SELECT band AS 年龄段,count(*) AS 人数 FROM profile_v1.display_facts
          WHERE emp=ANY(%s) AND post ~ '总监$' GROUP BY 1''')
    elif part in ("structure","staffing","capability","workload"):
        rows("teams",'''WITH training AS (SELECT distinct emp FROM sim36.training WHERE on_day BETWEEN '2026-01-01' AND '2026-12-19'),
          proj AS (SELECT distinct emp FROM sim36.project_month WHERE month BETWEEN '2026-01-01' AND '2026-12-19'),
          grades AS (SELECT distinct "工号" AS emp FROM hr.t07 WHERE "考核年度"=2025 AND "考核等级" IS NOT NULL AND ("考核日期" IS NULL OR "考核日期"<='2026-12-19'))
          SELECT concat_ws(' / ',x.unit,coalesce(nullif(x.dept,''),'直属')) AS 部门,
          count(*) AS 人数,count(*) filter(where post ~ '总监$') AS 正副职,
          count(*) filter(where work_status='在岗') AS 在岗,count(*) filter(where work_status='出差') AS 出差,
          count(*) filter(where work_status='休假') AS 休假,count(*) filter(where work_status='未打卡') AS 未打卡,
          round(avg(years)::numeric,1) AS 平均年龄,count(*) filter(where edu in ('硕士','博士')) AS 硕博,
          count(*) filter(where company_years>=10) AS 十年以上,count(training.emp) AS 培训,
          count(proj.emp) AS 项目,count(grades.emp) AS 上年考核,
          sum(trips) AS 差旅次数,sum(leave_days) AS 休假天数,
          round(sum(m.hours)::numeric,2) AS 月工时,
          round(sum(m.hours)/nullif(sum(m.workdays),0)::numeric,2) AS 日均
          FROM profile_v1.display_facts x LEFT JOIN training USING(emp) LEFT JOIN proj USING(emp)
          LEFT JOIN grades USING(emp) LEFT JOIN (SELECT emp,hours,workdays FROM sim36.monthly
          WHERE month='2026-11-01' AND workdays>0 AND hours IS NOT NULL) m USING(emp)
          WHERE x.emp=ANY(%s) GROUP BY 1 ORDER BY 2 DESC,1''')
        if part=="capability":
            rows("popular",'''SELECT course AS 课程,count(distinct emp) AS 人数 FROM sim36.training
             WHERE emp=ANY(%s) AND on_day BETWEEN '2026-01-01' AND '2026-12-19' GROUP BY 1 ORDER BY 2 DESC,1''')
        if part=="staffing":
            rows("moves",'''SELECT extract(year FROM effective_day) AS 年度,reason AS 事项,count(*) AS 次数
              FROM sim36.events WHERE emp=ANY(%s) AND effective_day<='2026-12-19' GROUP BY 1,2 ORDER BY 1 DESC''')
            rows("plans",'''SELECT post AS 岗位,rotation_due AS 计划轮岗,retirement AS 预计退休,count(*) AS 人数
              FROM profile_v1.display_facts WHERE emp=ANY(%s) AND (rotation_due BETWEEN '2026-12-20' AND '2027-12-31'
              OR retirement BETWEEN '2026-12-20' AND '2029-12-19') GROUP BY 1,2,3 ORDER BY least(rotation_due,retirement)''')
    if part in ("effort","workload"):
        rows("away",'''WITH pool AS (SELECT unnest(%s::text[]) AS emp),events AS (
           SELECT emp,'出差' AS 事项,"实际出发日期" AS 开始,"实际返回日期" AS 结束,"登记出差天数" AS 天数
           FROM hr.t15 JOIN pool ON "工号"=emp WHERE "审批状态"='审批通过'
           UNION ALL SELECT emp,'请假',"开始日期","结束日期","登记请假天数"
           FROM hr.t14 JOIN pool ON "工号"=emp WHERE "审批状态"='3')
           SELECT 开始,结束,事项,count(distinct emp) AS 人数,sum(天数) AS 登记天数 FROM events
           WHERE 开始>='2026-01-01' AND 结束<='2026-12-19' GROUP BY 1,2,3 ORDER BY 1 DESC''')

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
    details=request.get("detail")
    extend(cur,[code],details,True)
    if details:return
    records={}
    for d in PEOPLE:
        records.update(individual(cur,s,d))
    if records["基本信息"]["工号"]!=code:raise ValueError("employee")
    records["基本信息"].update(单位=s["unit"],部门=s["dept"])
    career=records["关键历练"]
    career["任职详情"]=select(cur,'''SELECT CASE scope WHEN 'PRE_ENTRY' THEN '入职前'
      WHEN 'EXTERNAL_SECONDMENT' THEN '外派' ELSE assignment END AS 任职类型,
      employer AS 单位,department AS 部门,post AS 岗位,starts AS 开始,
      least(ends,%s) AS 计至,change_type AS 变动
      FROM profile_v1.history WHERE emp=%s AND (starts IS NULL OR starts<=%s)
      ORDER BY starts DESC NULLS LAST,ends DESC,post''',(ASOF,code,ASOF))
    result=records["成就信息"]
    result["项目经历"]=select(cur,'''SELECT project AS 项目,
      string_agg(DISTINCT role,'、' ORDER BY role) AS 角色,
      (array_agg(result ORDER BY end_day DESC,start_day DESC,month DESC))[1] AS 阶段,
      min(start_day) AS 起始,max(end_day) AS 截至,round(sum(hours)::numeric,2) AS 小时
      FROM sim36.project_month WHERE emp=%s AND project_id IS NOT NULL
      AND start_day<=%s AND end_day<=%s
      GROUP BY project_id,project ORDER BY min(start_day),project_id''',(code,ASOF,ASOF))
    records["能力素质"]["培训经历"]=select(cur,'''SELECT on_day AS 日期,
      skill AS 技能,hours AS 学时 FROM sim36.training
      WHERE emp=%s AND on_day<=%s ORDER BY on_day DESC,skill''',(code,ASOF))
    out["months"]=recent_months(cur,[code])
    result["任务角色"]=select(cur,'''SELECT responsibility_role AS 角色,count(distinct task_name) AS 件数
        FROM profile_v1.sim_tasks WHERE emp=%s AND assigned_date<=%s GROUP BY 1''',(code,ASOF.isoformat()))
    result["奖惩明细"]=select(cur,'''SELECT "发生日期" AS 日期,"记录类型" AS 类型,
      "撤销标记" AS 撤销,"记录名称" AS 名称,"记录等级" AS 等级
      FROM hr.t12 WHERE "工号"=%s AND ("发生日期" IS NULL OR "发生日期"<=%s)
      ORDER BY 1 DESC NULLS LAST,row_no''',(code,ASOF))
    result["年度材料"]=select(cur,'''SELECT extract(year FROM document_date)::int AS 年度,
      count(DISTINCT doc) filter(where origin='E9') AS 签报,
      count(DISTINCT doc) filter(where origin='MKPAAS') AS 研究文稿
      FROM profile_v1.documents WHERE emp=%s AND document_date<=%s GROUP BY 1 ORDER BY 1 DESC''',(code,ASOF))
    records["能力素质"]["测评指标"]=select(cur,'''SELECT period_start AS 起始,period_end AS 截至,
      dimension AS 分项,indicator AS 指标,round(avg(score)::numeric,2) AS 均分,count(score) AS 条数
      FROM profile_v1.assessment WHERE emp=%s AND kind='360测评' AND score IS NOT NULL
      AND (assessment_date IS NULL OR assessment_date<=%s) GROUP BY 1,2,3,4
      ORDER BY 1 DESC NULLS LAST,2 DESC NULLS LAST,3,4''',(code,ASOF))
    if s["unit"] and s["dept"]:
        team=select(cur,'''SELECT count(*) AS 在册,count(*) filter(where work_status='在岗') AS 在岗,
          count(*) filter(where joined_company BETWEEN date '2026-01-01' AND %s) AS 年内入司
          FROM profile_v1.display_facts WHERE active AND unit=%s AND dept=%s''',(ASOF,s["unit"],s["dept"]))[0]
        for label,column in [('年龄','band'),('司龄','tenure_band'),('职级','grade')]:
            team[label]=select(cur,'SELECT '+column+''' AS 名称,count(*) AS 人数 FROM profile_v1.display_facts
              WHERE active AND unit=%s AND dept=%s GROUP BY 1 ORDER BY 2 DESC,1''',(s["unit"],s["dept"]))
        records["所在团队"]=team
    result["同名事项"]=select(cur,'''SELECT m.task_name AS 事项,f.unit AS 单位,f.dept AS 部门
      FROM profile_v1.sim_tasks m JOIN profile_v1.sim_tasks a USING(task_name)
      JOIN profile_v1.display_facts f ON f.emp=a.emp AND f.active
      WHERE m.emp=%s AND a.emp<>m.emp AND m.assigned_date<=%s AND a.assigned_date<=%s
      AND f.dept IS NOT NULL AND (f.unit,f.dept) IS DISTINCT FROM (%s,%s)
      GROUP BY 1,2,3 ORDER BY 1,2,3''',(code,ASOF.isoformat(),ASOF.isoformat(),s["unit"],s["dept"]))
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
def board(cur, staff, unit, dept):
    # Keep the historical series at its registered scope. Never join current employees to past headcounts.
    from collections import Counter, defaultdict
    def buckets(rows, key):
        return dict(Counter(v[key] or "未登记" for v in rows).most_common())
    def bands(values, cut, titles):
        counts = Counter(sum(v >= t for t in cut) for v in values if v is not None)
        return {label: counts[i] for i, label in enumerate(titles)}
    def tenure(rows):
        return bands([(ASOF-v["dept_start"]).days/365.2425 for v in rows if v["dept_start"] and v["dept_start"]<=ASOF],
                     [1,3,5,10], ["不足1年","1–3年","3–5年","5–10年","10年以上"])
    def rotation(rows, year):
        return sum(1 for v in rows if v["rotation_due"] and v["rotation_due"].year<=year)
    members=[v["emp"] for v in staff]
    b=dict(origin=dict(Counter("未登记" if not v["birthplace"] else "大连" if "大连" in v["birthplace"]
            else "东北其他" if v["birthplace"].startswith(("辽宁","黑龙江","吉林")) else "其他地区" for v in staff)),
        service=tenure(staff), age=bands([v["years"] for v in staff],[36,41,46,51,56],
            ["≤35岁","36–40","41–45","46–50","51–55","≥56岁"]),
        retiring=sum(1 for v in staff if v["retirement"] and ASOF<v["retirement"]<=date(ASOF.year,12,31)))
    if not unit and not tags:
        b["annual"]=select(cur,'''SELECT "年度" AS year, "单位" AS label, "年末在册人数" AS size,
            "新入职人数" AS hires, "完整度" AS quality FROM hr.t05 WHERE "层级"='一级单位'
            AND "年度" BETWEEN %s AND %s ORDER BY 1,2''',(ASOF.year-5, ASOF.year-1))
    if dept:
        b["tasks"]=select(cur,'''SELECT task_name AS title,count(distinct emp) AS n
            FROM profile_v1.sim_tasks WHERE emp=ANY(%s) AND assigned_date BETWEEN %s AND %s
            AND task_name IS NOT NULL GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 4''',(members, ASOF.replace(month=1,day=1).isoformat(),ASOF.isoformat()))
    else:
        groups=defaultdict(list)
        for v in staff:groups[v["dept" if unit else "unit"]].append(v)
        b["groups"]={}
        for label,rows in groups.items():
            if not label:continue
            age=[v["years"] for v in rows if v["years"] is not None]
            b["groups"][label]=dict(status=buckets(rows,"work_status"),majors=buckets(rows,"major"),
                grades=buckets(rows,"grade_group"),service=tenure(rows),current=rotation(rows,ASOF.year),
                next=rotation(rows,ASOF.year+1),ages=[min(age),round(sum(age)/len(age),1),max(age)] if age else [None]*3)
    out["board"]=b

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
        cur.execute('''SELECT "工号","考核年度",string_agg(distinct "考核等级",'、' order by "考核等级")
          FROM hr.t07 WHERE "工号"=ANY(%s) AND "考核年度" BETWEEN %s AND %s AND ("考核日期" IS NULL OR "考核日期"<=%s)
          GROUP BY 1,2''',(list(rows),ASOF.year-3,ASOF.year-1,ASOF))
        for e,year,grade in cur.fetchall():rows[e].setdefault("grades",{})[str(year)]=grade
        out.update(roster=list(rows.values()),unit=unit,dept=dept)
        return
    r=check(data("综合画像",unit=unit,department=dept))
    staff=select(cur,"""SELECT * FROM profile_v1.display_facts WHERE active AND (%s='' OR unit=%s)
                  AND (%s='' OR dept=%s) AND tags @> %s::text[] ORDER BY emp""",(unit,unit,dept,dept,tags))
    n=len(staff)
    details=request.get("detail")
    extend(cur,[v["emp"] for v in staff],details,False)
    if details:return
    compare(cur,unit,depts if unit else units)
    out.update(units=units,depts=depts,count=n)
    if not n:return
    if not tags and n!=r["匹配数"]:raise ValueError("roster")
    if not path and tags and data("画像标签",tags=tags)["匹配人数"]!=n:raise ValueError("cohort")
    s,p,a,h=[organization(cur,staff,k)[k] for k in COMPANY]
    board(cur,staff,unit,dept)
    out["months"]=recent_months(cur,[v["emp"] for v in staff])
    p["轮岗与预计退休交集"]=sum(
        TAGS[7] in (v["tags"] or []) and v["rotation_due"] is not None and
        ASOF.isoformat()<str(v["rotation_due"])<=date(ASOF.year+1,12,31).isoformat()
        for v in staff)
    s["现岗不足三年人数"]=sum(v["post_years"] is not None and 0<=v["post_years"]<3 for v in staff)
    # Count people once in the filtered cohort. Registration does not establish individual ownership.
    cur.execute("""SELECT DISTINCT emp FROM profile_v1.sim_tasks WHERE emp=ANY(%s)
        AND assigned_date BETWEEN %s AND %s""",
        ([v["emp"] for v in staff],ASOF.replace(month=1,day=1).isoformat(),ASOF.isoformat()))
    assigned={row[0] for row in cur}
    a["本年有任务登记人数"]=len(assigned)
    a["资格与历史测评且本年有任务人数"]=sum(v["emp"] in assigned and
        "有资格登记" in (v["tags"] or []) and "有360测评" in (v["tags"] or []) for v in staff)
    s["司龄满五年且现岗不足三年"]=sum(
        v["company_years"] is not None and v["company_years"]>=5 and
        v["post_years"] is not None and 0<=v["post_years"]<3 for v in staff)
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
def ready():
    from time import sleep
    from psycopg2 import OperationalError
    for delay in (0.35,0.7,1.4):
        try:return connect()
        except OperationalError as e:
            if "database system is starting up" not in str(e):raise
            sleep(delay)
    return connect()
with use_edition("拟真版"),closing(ready()) as db,db,db.cursor() as cur:
    cur.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
    cur.execute("SELECT current_user,current_setting('transaction_read_only'),current_database()")
    if cur.fetchone()!=("hr_core_ro","on","hr_sim_20261219"):raise ValueError("role")
    if request.get("op")=="directory":directory(cur)
    elif "find" in request:person(cur)
    else:
        def read_profile():
            if "path" in request:company(cur)
            else:person(cur)
            return out.copy()
        identity={k:v for k,v in request.items() if k!="_refresh"}
        if "path" in identity:identity.setdefault("tags",[])
        out.update(snapshot(cur,identity,read_profile))
print(json.dumps(out,ensure_ascii=True,allow_nan=False,default=clean))
