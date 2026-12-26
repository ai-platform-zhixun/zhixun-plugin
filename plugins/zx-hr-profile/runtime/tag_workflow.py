"""Local tag definitions. The source connection is always opened read-only."""
import os
import re
import sqlite3
import uuid
from contextlib import closing

TAG_FIELDS = {
    "education": "画像学历分组", "post": "岗位", "reviews": "三年考核",
    "hours": "月度工时", "outputs": "成果采用", "tenure": "司龄"
}
TAG_KINDS = ("education", "reviews", "ratio", "field", "insight", "ai")
TAG_SUBJECTS = ("person", "department", "unit", "group")


class TagError(ValueError):
    pass


def require_tag(condition, message="配置无效，请检查输入"):
    if not condition:
        raise TagError(message)


def tag_config(c):
    require_tag(isinstance(c, dict) and set(c) == {"name","subject","kind","description","option","fields","text"})
    for key, size in (("name",48),("description",200),("text",1200)):
        require_tag(isinstance(c[key],str) and len(c[key]) <= size and "\x00" not in c[key])
    require_tag(c["name"].strip() == c["name"] and c["name"], "请输入标签名称")
    kind, subject, choice = c["kind"], c["subject"], c["option"]
    require_tag(kind in TAG_KINDS and subject in TAG_SUBJECTS and (kind == "ratio" or subject == "person"))
    fields = c["fields"]
    require_tag(isinstance(fields,list) and all(isinstance(f,str) and f in TAG_FIELDS for f in fields))
    require_tag(len(set(fields)) == len(fields))
    if kind == "education":
        require_tag(isinstance(choice,list) and choice and all(x in ("博士","硕士","本科","其他") for x in choice))
    elif kind == "reviews":
        require_tag(type(choice) is int and 1 <= choice <= 3)
    elif kind == "ratio":
        require_tag(isinstance(choice,list) and len(choice)==2 and type(choice[0]) is int and 1<=choice[0]<=11
                    and type(choice[1]) in (float,int) and 1<=choice[1]<=24)
    elif kind == "field":
        require_tag(choice in ("education","post","tenure"))
    else:
        require_tag(choice == "")


def tag_check_ready(config):
    require_tag(config["kind"] != "ai", "当前文件版未接入模型，提示词可保存为草稿。请切换到本地模板后验证。")
    if config["kind"]=="insight":
        labels = [TAG_FIELDS[f] for f in config["fields"]]
        text = config["text"]
        tokens = re.findall(r"\{\{([^{}]+)\}\}",text)
        require_tag(labels and sorted(set(tokens))==sorted(labels) and len(tokens)<=16 and
                    text.count("{{")==text.count("}}")==len(tokens),
                    "模板须引用所有已选字段，请检查双花括号内的字段名")


def tag_seeds():
    for kind,name,desc,option in [
        ("education","硕博人员（画像分组）","在册人员的画像学历分组为硕士或博士",["硕士","博士"]),
        ("ratio","工时饱和度","按完整月份计算有效工时与标准工时的比值",[11,7]),
        ("reviews","三年考核优秀","近三个完整考核年度中至少两次优秀",2),
        ("insight","员工履历与表现摘要","按登记资料整理员工岗位、考核及成果",""),
    ]:
        fields = ["post","reviews","outputs"] if kind=="insight" else []
        yield dict(name=name,subject="department" if kind=="ratio" else "person",kind=kind,
                   description=desc,option=option,fields=fields,
                   text="岗位：{{岗位}}\n考核表现：{{三年考核}}\n成果：{{成果采用}}" if fields else "")


def tag_row(config):
    return dict(id=uuid.uuid4().hex, stamp=1, version=0, live=None, draft=config,
                history=[], scope="", checked=None, updated=tag_time(), enabled=False)


def tag_time():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def tag_subjects(db, subject):
    records=db.execute("""
      SELECT x.emp,h.姓名,p.unit,p.dept,p.display_post,x.edu,x.company_years
      FROM profile_v1.display_facts x JOIN hr_plus.people p USING(emp)
      JOIN hr.people h ON h.工号=x.emp WHERE x.active ORDER BY x.emp
    """).fetchall()
    size=db.execute("SELECT count(*) FROM profile_v1.display_facts WHERE active").fetchone()[0]
    require_tag(len(records)==size==len({r[0] for r in records}), "在册人员和主档未能唯一匹配")
    groups={}
    for emp,name,unit,dept,post,edu,years in records:
        identity = {"person":[emp], "group":[], "unit":[unit], "department":[unit,dept]}[subject]
        key=hashlib.sha256(json.dumps([subject,identity]).encode()).hexdigest()[:24]
        label = {"person":name,"group":"集团","unit":unit,"department":dept}[subject] or "未登记"
        detail = {"person":f"{unit} · {dept} · {emp}", "department":unit, "unit":"单位", "group":"全部在册"}[subject]
        info = dict(key=key,name=label,detail=detail,unit=unit if subject!="group" else "")
        groups.setdefault(key,(info,[]))[1].append((emp,post,edu,years))
    return groups


def tag_calculate(db, config, groups):
    tag_check_ready(config)
    kind, option = config["kind"], config["option"]
    fields = set(config["fields"]) if kind=="insight" else {option if kind=="field" else kind}
    reviews, monthly, outputs = defaultdict(dict), {}, {}
    if "reviews" in fields:
        for emp,year,rating,records in db.execute("""
          SELECT 工号,考核年度,min(nullif(trim(考核等级),'')),count(*)
          FROM hr.t07 WHERE 考核年度 BETWEEN 2023 AND 2025 GROUP BY 1,2
        """).fetchall():
            reviews[emp][year] = rating if records==1 else None
    if kind=="ratio" or "hours" in fields:
        month=option[0] if kind=="ratio" else 11
        monthly={emp:(float(hours),float(days)) for emp,hours,days in db.execute("""
            SELECT emp,sum(hours),sum(workdays) FROM hr_plus.monthly
            WHERE month=? AND hours>=0 AND workdays>0 GROUP BY emp
        """,[date(2026,month,1)]).fetchall()}
    if "outputs" in fields:
        outputs=dict(db.execute("""
            SELECT emp,count(*) FROM hr_plus.outputs WHERE status='已采用'
            AND adopted BETWEEN '2026-01-01' AND ? GROUP BY emp
        """,[ASOF]).fetchall())
    result=[]
    for info, members in groups.values():
        emp,post,edu,years=members[0]
        if edu in ("未登记","",None):
            edu=None
        raw=[reviews[emp].get(y) for y in range(2023,2026)]
        grades="、".join(str(y)+" 年 "+(v or "资料不足") for y,v in enumerate(raw,2023))
        evidence=[]
        value=None
        if kind=="ratio":
            valid=[monthly[m[0]] for m in members if m[0] in monthly]
            hours=sum(v[0] for v in valid)
            days=sum(v[1] for v in valid)
            if days:
                value=f"{hours*100/(days*option[1]):.1f}%"
            evidence=[f"2026 年 {month} 月 · 有效 {len(valid)} / {len(members)} 人",
                      f"{hours:g} 小时 ÷（{days:g} 工作日 × {option[1]} 小时）× 100%"]
        elif kind=="reviews":
            value=("命中" if raw.count("优秀")>=option else "未命中") if all(raw) else None
            evidence=[grades, f"三个年度各需一条有效记录，至少 {option} 次优秀"]
        elif kind=="education":
            value=("命中" if edu in option else "未命中") if edu else None
            evidence=["画像学历分组："+(edu or "未登记"),"命中范围："+"、".join(option)]
        else:
            facts=dict(education=edu, post=post, tenure=str(years)+" 年" if years is not None else None,
                       reviews=grades if any(raw) else None,
                       hours=f"2026 年 11 月 {monthly[emp][0]:g} 小时" if emp in monthly else None,
                       outputs=f"年内已采用 {outputs[emp]} 项" if emp in outputs else None)
            if kind=="field":
                value=facts[option]
                evidence=[TAG_FIELDS[option]+"："+(value or "未登记")]
            else:
                text=config["text"]
                for f in config["fields"]:
                    content=facts[f] or "资料不足"
                    text=text.replace("{{"+TAG_FIELDS[f]+"}}",content)
                    evidence.append(TAG_FIELDS[f]+"："+content)
                if any(facts[f] for f in fields):
                    value=text
        result.append(dict(**info,value=value or "资料不足",missing=not value,evidence=evidence))
    return result


def tag_execute(db, state, target, row, revision, action):
    config=row["live"]
    subjects=tag_subjects(db,config["subject"])
    scope=row["scope"]
    require_tag(not scope or config["subject"]!="group")
    chosen={k:v for k,v in subjects.items() if not scope or v[0]["unit"]==scope}
    require_tag(chosen,"运行范围内没有符合条件的对象")
    results=tag_calculate(db,config,chosen)
    task=dict(id=uuid.uuid4().hex, name=config["name"], version=row["version"], time=tag_time(),
              revision=revision, scope=scope, count=len(results), missing=sum(r["missing"] for r in results),
              hits=sum(r["value"]=="命中" for r in results) if config["kind"] in ("reviews","education") else None,
              action=action)
    # Isolate this derived store from the read-only source. Only committed task IDs can be looked up.
    with duckdb.connect(str(target),config={"enable_external_access":False,"threads":2}) as dest:
        dest.execute("CREATE TABLE IF NOT EXISTS tag_results(task VARCHAR, position INTEGER, object_key VARCHAR, result VARCHAR, evidence JSON)")
        dest.execute("""INSERT INTO tag_results SELECT ?, ordinality, item->>'key', item->>'value', item
                        FROM unnest(?::JSON[]) WITH ORDINALITY AS t(item,ordinality)""",
                     [task["id"],[json.dumps(r,ensure_ascii=False) for r in results]])
    state.execute("INSERT INTO tasks VALUES (?,?)",(task["id"],json.dumps(task)))
    return task


def init_tag_groups(state):
    # Create the directory once, including for existing workspaces. Never recreate deleted folders.
    if state.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='tag_groups'").fetchone():
        return
    state.execute("CREATE TABLE tag_groups(id TEXT PRIMARY KEY, name TEXT NOT NULL)")
    names = {"education":"人员基础","reviews":"绩效考核","ratio":"工时投入","insight":"人才发展"}
    ids = {kind:uuid.uuid4().hex for kind in names}
    state.executemany("INSERT INTO tag_groups VALUES (?,?)", [(ids[k],v) for k,v in names.items()])
    seeds = {(c["kind"],c["name"]):ids[c["kind"]] for c in tag_seeds()}
    for key, payload in state.execute("SELECT id,payload FROM tags").fetchall():
        row = json.loads(payload)
        config = row["draft"] or row["live"]
        row["group"] = seeds.get((config["kind"],config["name"]), "")
        state.execute("UPDATE tags SET payload=? WHERE id=?", (json.dumps(row),key))


def group_list(state):
    return [dict(id=k,name=n) for k,n in state.execute("SELECT id,name FROM tag_groups ORDER BY rowid")]


def change_tag_group(state, tags, b):
    action = b["action"]
    groups = {g["id"]:g["name"] for g in group_list(state)}
    if action == "move":
        target, pairs = b["group"], b["items"]
        require_tag(target=="" or target in groups, "目标分组已变更，请刷新")
        rows = {r["id"]:r for r in tags}
        require_tag(1<=len(pairs)<=50 and len(dict(pairs))==len(pairs))
        require_tag(all(key in rows and rows[key]["stamp"]==stamp for key,stamp in pairs),
                    "标签已变更，本次未移动任何标签，请刷新")
        for key,_ in pairs:
            item = rows[key]
            if item["group"]!=target:
                item.update(group=target,stamp=item["stamp"]+1,updated=tag_time())
                state.execute("UPDATE tags SET payload=? WHERE id=?", (json.dumps(item),key))
    else:
        target = uuid.uuid4().hex if action=="groupAdd" else b["id"]
        if action!="groupAdd":
            require_tag(groups.get(target)==b["previous"], "分组已变更，请刷新")
        if action=="groupRemove":
            require_tag(not any(t["group"]==target for t in tags), "请先移走组内标签，再删除空分组")
            state.execute("DELETE FROM tag_groups WHERE id=?", (target,))
        else:
            name = b["name"].strip()
            require_tag(0<len(name)<=24 and name.isprintable(), "请输入 1 至 24 个可见字符")
            require_tag(name not in ("全部标签","未分组") and
                        not any(k!=target and n.casefold()==name.casefold() for k,n in groups.items()),
                        "分组名称已存在，请换一个名称")
            state.execute("INSERT INTO tag_groups VALUES (?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
                          (target,name))
    for item in tags:
        item["checked"]=None
    return dict(tags=tags,groups=group_list(state),groupId=target)


def tag_process(db, state, target, revision, b):
    action=b["action"]
    if action=="pick":
        term=b["query"].strip().lower()
        group=tag_subjects(db,b["subject"])
        return dict(options=[i for i,_ in group.values() if term in (i["name"]+" "+i["detail"]).lower()][:30])
    if action=="results":
        require_tag(state.execute("SELECT 1 FROM tasks WHERE id=?",(b["task"],)).fetchone(),"未找到运行记录")
        with duckdb.connect(str(target),read_only=True,config={"enable_external_access":False}) as dest:
            records=dest.execute("SELECT evidence FROM tag_results WHERE task=? ORDER BY position LIMIT 20 OFFSET ?",
                                 [b["task"], b["offset"]]).fetchall()
        return dict(rows=[json.loads(r[0]) for r in records])
    tags=[json.loads(r[0]) for r in state.execute("SELECT payload FROM tags ORDER BY rowid")]
    if action in ("move","groupAdd","groupRename","groupRemove"):
        return change_tag_group(state,tags,b)
    if action=="list":
        units=[r[0] for r in db.execute("""SELECT DISTINCT unit FROM hr_plus.people JOIN
            profile_v1.display_facts USING(emp) WHERE active AND unit IS NOT NULL ORDER BY 1""").fetchall()]
        for item in tags:
            item["checked"]=None
        tasks=[json.loads(r[0]) for r in state.execute("SELECT payload FROM tasks ORDER BY rowid DESC LIMIT 100")]
        return dict(tags=tags,tasks=tasks,units=units,groups=group_list(state))
    row=next((t for t in tags if t["id"]==b["id"]),None)
    new=action=="save" and not b["id"] and b["stamp"]==0
    require_tag(new or (row and b["stamp"]==row["stamp"]), "标签已被修改，请刷新列表后重新打开")
    answer={}
    if action=="save":
        config=b["config"]
        tag_config(config)
        require_tag(not any(c and c["name"].casefold()==config["name"].casefold()
                    for other in tags if other!=row for c in (other["live"],other["draft"])),"标签名称已存在")
        if new:
            row=tag_row(config)
        else:
            row.update(draft=config,checked=None)
        group=b.get("group",row.get("group",""))
        require_tag(group=="" or any(g["id"]==group for g in group_list(state)), "分组已变更，请刷新")
        row["group"]=group
    elif action=="validate":
        require_tag(row["draft"],"请先保存草稿")
        subjects=tag_subjects(db,row["draft"]["subject"])
        keys=b["keys"]
        require_tag(1<=len(keys)<=20 and len(set(keys))==len(keys) and all(k in subjects for k in keys),"请重新选择验证对象")
        answer["sample"]=tag_calculate(db,row["draft"],{k:subjects[k] for k in keys})
        row["checked"]=dict(keys=keys,revision=revision)
    elif action=="publish":
        checked=row["checked"]
        require_tag(row["draft"] and checked and checked["revision"]==revision and checked["keys"]==b["approved"],
                    "请按当前数据和配置完成验证与复核")
        if row["live"]:
            row["history"].append(dict(version=row["version"],config=row["live"],scope=row["scope"]))
        row.update(live=row["draft"],draft=None,version=row["version"]+1,scope=b["scope"],checked=None,enabled=True)
        answer["task"]=tag_execute(db,state,target,row,revision,action)
    elif action=="run":
        require_tag(row["live"] and row["enabled"], "标签尚未启用")
        answer["task"]=tag_execute(db,state,target,row,revision,action)
    elif action=="toggle":
        require_tag(row["live"],"请先发布")
        row["enabled"]=not row["enabled"]
    else:
        raise TagError("不支持的操作")
    row["stamp"]+=1
    row["updated"]=tag_time()
    state.execute("INSERT INTO tags VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
                  (row["id"],json.dumps(row)))
    return dict(current=row,**answer)


def tag_workflow(db, revision, body):
    path=Path(sys.argv[1]).resolve()
    base=Path(os.environ.get("ZHIXUN_HR_TAG_HOME") or os.environ["LOCALAPPDATA"])
    require_tag(base.is_absolute())
    home=base/"Zhixun"/"hr-profile"/hashlib.sha256(str(path).casefold().encode()).hexdigest()[:24]
    home.mkdir(parents=True,exist_ok=True)
    try:
        with closing(sqlite3.connect(home/"definitions.sqlite",timeout=5)) as state, state:
            state.execute("BEGIN IMMEDIATE")
            state.execute("CREATE TABLE IF NOT EXISTS tags(id TEXT PRIMARY KEY, payload TEXT NOT NULL)")
            state.execute("CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, payload TEXT NOT NULL)")
            if not state.execute("SELECT 1 FROM tags LIMIT 1").fetchone():
                for config in tag_seeds():
                    row=tag_row(config)
                    state.execute("INSERT INTO tags VALUES (?,?)",(row["id"], json.dumps(row)))
            init_tag_groups(state)
            return tag_process(db,state,home/"results.duckdb",revision,body)
    except TagError as exc:
        return dict(error=str(exc))
