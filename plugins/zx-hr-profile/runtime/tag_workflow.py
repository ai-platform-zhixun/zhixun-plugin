"""Local tag definitions. The source connection is always opened read-only."""
from decimal import Decimal
import os
import re
import uuid

TAG_FIELDS = {
    "education": "登记学历分组", "post": "岗位", "reviews": "三年考核",
    "hours": "月度工时", "outputs": "成果采用", "tenure": "现单位任职年限",
    "unit":"登记单位简称","department":"行政部门名称","orgPath":"人员组织路径"
}
TAG_KINDS = ("source", "education", "reviews", "ratio", "field", "insight", "ai", "formula", "condition", "combine", "manual")
TAG_SUBJECTS = ("person", "department", "unit", "group")


class TagError(ValueError):
    pass


def require_tag(condition, message="配置无效，请检查输入"):
    if not condition:
        raise TagError(message)


BOOLEAN_TAGS = ("education", "reviews", "condition", "combine", "manual")
COMPARISONS = {"ge":"≥", "gt":">", "le":"≤", "lt":"<", "eq":"=", "ne":"≠"}
OPERATIONS = {"add":"+", "sub":"−", "mul":"×", "div":"÷"}


def is_boolean(c):
    return c["kind"] in BOOLEAN_TAGS or (c["kind"]=="source" and bool(c["option"]["cmp"]))


def is_numeric(c):
    if c['kind']=='source':
        return not is_boolean(c) and c['option']['op']!='raw'
    return c['kind'] in ('formula','ratio') or (c['kind']=='field' and c['option']=='tenure')


def tag_links(c):
    if c['kind']=='source':
        return []
    option=c["option"]
    return option["refs"] if isinstance(option,dict) else []


def tag_link_config(c):
    opt=c["option"]
    require_tag(isinstance(opt,dict) and set(opt)=={"refs","op","value"})
    links,op,value=opt["refs"],opt["op"],opt["value"]
    require_tag(isinstance(op,str) and isinstance(value,str) and len(value)<=100)
    require_tag(isinstance(links,list) and len(links)<=10 and all(
        isinstance(pair,list) and len(pair)==2 and isinstance(pair[0],str) and
        re.fullmatch(r"[a-f0-9]{32}",pair[0]) and type(pair[1]) is int and pair[1]>0
        for pair in links), "引用格式无效")
    require_tag(len({k for k,_ in links})==len(links),"不能重复引用同一个标签")
    kind=c["kind"]
    if kind=="combine":
        require_tag(op in ("all","any") and not value)
    elif kind=="ai":
        require_tag(not op and not value)
    else:
        require_tag(len(links)<=1 and op in (OPERATIONS if kind=="formula" else COMPARISONS))


def tag_number(text):
    require_tag(re.fullmatch(r"[+-]?[0-9]{1,12}(?:\.[0-9]{1,8})?",text.strip()),
                "请输入有效数值，百分比按百分数填写")
    return Decimal(text.strip())


def tag_dependencies(config, root, tags, ready=True):
    """Validate the complete published graph even if a downstream version is pinned."""
    rows={t["id"]:t for t in tags}
    visiting={root}
    resolved={}
    scopes=set()

    def visit(c):
        links=tag_links(c)
        if ready:
            tag_check_ready(c)
        for key,version in links:
            require_tag(key not in visiting,"标签之间存在循环引用，请重新选择")
            source=rows.get(key)
            require_tag(source and source["live"],"引用的标签未发布或已不存在")
            up=source["live"]
            name=up["name"]
            require_tag(source["enabled"],name+" 已停用，不能引用")
            require_tag(source["version"]==version,name+" 已换版，请在规则配置中重新选择并验证")
            require_tag(up["subject"]==c["subject"],name+" 与当前标签的适用对象不同")
            require_tag(up["kind"] not in ("insight","ai"),"只能引用已发布的结构化标签")
            if source["scope"]:
                scopes.add(source["scope"])
            if key not in resolved:
                require_tag(len(visiting)<32,"引用层数过多，请拆分规则")
                visiting.add(key)
                visit(up)
                visiting.remove(key)
                resolved[key]=source
            numeric=is_numeric(up)
            if c["kind"]=="combine":
                require_tag(is_boolean(up),"组合规则只接受命中或未命中的标签")
            if c["kind"]=="formula":
                require_tag(numeric,"公式只接受数值标签")
            if c["kind"]=="condition":
                opt=c["option"]
                if not numeric:
                    require_tag(opt["op"] in ("eq","ne"),"文本或判定结果只能比较相等或不等")
                if opt["value"].strip():
                    if numeric:
                        tag_number(opt["value"])
                    elif is_boolean(up):
                        require_tag(opt["value"] in ("命中","未命中"),"请选择命中或未命中")
    visit(config)
    require_tag(len(scopes)<=1,"所选标签的发布单位没有交集")
    return resolved, next(iter(scopes),"")


def tag_derive(c, inputs, info):
    opt=c["option"]
    op=opt["op"]
    evidence=[f"{name} v{version} · {row['value']}" for name,version,row in inputs]
    value=None
    if c["kind"]=="combine":
        evidence.append("全部满足" if op=="all" else "任一满足")
        states=[None if r["missing"] else r["value"]=="命中" for _,_,r in inputs]
        # Unknown can only be ignored if another input determines the result.
        decisive=op=="any"
        if decisive in states or None not in states:
            value="命中" if (any(states) if decisive else all(states)) else "未命中"
    else:
        row=inputs[0][2]
        symbol=(OPERATIONS if c["kind"]=="formula" else COMPARISONS)[op]
        evidence.append(f"{symbol} {opt['value']}")
        if not row["missing"]:
            x=row["value"]
            y=opt["value"].strip()
            if "numeric" in row:
                x,y=Decimal(row["numeric"]),tag_number(y)
            if c["kind"]=="formula":
                answer={"add":lambda:x+y,"sub":lambda:x-y,"mul":lambda:x*y,"div":lambda:x/y}[op]()
                value=format(answer.normalize(),"f")
            else:
                match={"eq":x==y,"ne":x!=y,"gt":x>y,"lt":x<y,"ge":x>=y,"le":x<=y}[op]
                value="命中" if match else "未命中"
    result=dict(**info,value=value or "资料不足",missing=value is None,evidence=evidence)
    if c["kind"]=="formula" and value is not None:
        result["numeric"]=value
    return result


def tag_evaluate(db, config, root, tags, groups, scope=None):
    upstream,limit=tag_dependencies(config,root,tags)
    if limit:
        require_tag((scope is None or scope==limit) and all(v[0]["unit"]==limit for v in groups.values()),
                    "所选对象或运行范围超出引用标签的单位："+limit)
    memo={}
    def calculate(c):
        links=tag_links(c)
        if not links:
            return tag_calculate(db,c,groups)
        data=[]
        for key,version in links:
            up=upstream[key]["live"]
            if key not in memo:
                memo[key]={r["key"]:r for r in calculate(up)}
            data.append((up["name"],version,memo[key]))
        return [tag_derive(c,[(name,v,results[k]) for name,v,results in data],info)
                for k,(info,_) in groups.items()]
    return calculate(config)


def tag_config(c):
    required={"name","subject","kind","description","option","fields","text"}
    require_tag(isinstance(c,dict) and (set(c)==required or
                (c.get("kind")=="ai" and set(c)==required|{"bindings"})))
    for key, size in (("name",48),("description",200),("text",1200)):
        require_tag(isinstance(c[key],str) and len(c[key]) <= size and "\x00" not in c[key])
    require_tag(c["name"].strip() == c["name"] and c["name"], "请输入标签名称")
    kind, subject, choice = c["kind"], c["subject"], c["option"]
    require_tag(kind in TAG_KINDS and subject in TAG_SUBJECTS and (kind in ("source","ratio","formula","condition","combine","manual") or subject == "person"))
    fields = c["fields"]
    require_tag(isinstance(fields,list) and all(isinstance(f,str) and f in TAG_FIELDS for f in fields))
    require_tag(len(set(fields)) == len(fields))
    if kind=="source":
        require_tag(not fields and not c["text"])
        check_source_option(choice,subject)
    elif kind in ("condition","combine","formula") or (kind=="ai" and choice!=""):
        tag_link_config(c)
    elif kind=="manual":
        require_tag(isinstance(choice,list) and len(choice)<=80 and
                    all(isinstance(v,str) and re.fullmatch(r"[+-][0-9a-f]{24}",v) for v in choice) and
                    len({v[1:] for v in choice})==len(choice),"认定对象无效或重复")
    elif kind == "education":
        require_tag(isinstance(choice,list) and choice and all(x in ("博士","硕士","本科","其他") for x in choice))
    elif kind == "reviews":
        require_tag(type(choice) is int and 1 <= choice <= 3)
    elif kind == "ratio":
        require_tag(isinstance(choice,list) and (len(choice)==2 or (len(choice)==3 and choice[2]=="exact")) and type(choice[0]) is int and 1<=choice[0]<=11
                    and type(choice[1]) in (float,int) and 1<=choice[1]<=24)
    elif kind == "field":
        require_tag(choice in ("education","post","tenure","unit","department","orgPath"))
    else:
        require_tag(choice == "")


def tag_check_ready(config):
    require_tag(config["kind"] != "ai", "当前文件版未接入模型，提示词可保存为草稿。")
    kind,opt=config["kind"],config["option"]
    if kind=="source":
        check_source_option(opt,config['subject'])
        if opt['cmp']:
            require_tag(opt['value'].strip(),'请填写判断条件')
            if opt['op']!='raw':
                tag_number(opt['value'])
    if kind=="manual":
        require_tag(opt and config["text"].strip(),"请选择认定对象并填写认定依据")
    if kind=="combine":
        require_tag(len(tag_links(config))>=2,"请选择至少两个不同的判定标签")
    if kind in ("condition","formula"):
        require_tag(len(tag_links(config))==1 and opt["value"].strip(),"请选择引用标签并配置比较值或操作数")
        if kind=="formula":
            value=tag_number(opt["value"])
            require_tag(opt["op"]!="div" or value!=0,"除数不能为零")
    if config["kind"]=="insight":
        labels = [TAG_FIELDS[f] for f in config["fields"]]
        text = config["text"]
        tokens = re.findall(r"\{\{([^{}]+)\}\}",text)
        require_tag(labels and sorted(set(tokens))==sorted(labels) and len(tokens)<=16 and
                    text.count("{{")==text.count("}}")==len(tokens),
                    "模板须引用所有已选字段，请检查双花括号内的字段名")


def tag_seeds():
    for kind,name,desc,option in [
        ("education","硕博人员（登记分组）","在册人员的登记学历分组为硕士或博士",["硕士","博士"]),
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


def tag_calculate(db, config, groups):
    tag_check_ready(config)
    if config['kind']=='source':
        return source_calculate(db,config,groups)
    kind, option = config["kind"], config["option"]
    fields = set(config["fields"]) if kind=="insight" else {option if kind=="field" else kind}
    reviews, monthly, outputs = defaultdict(dict), {}, {}
    if "reviews" in fields:
        for emp,year,rating,records in db.execute("""
          SELECT person_id,review_year,min(nullif(trim(grade),'')),count(*)
          FROM mart.review_history WHERE review_year BETWEEN 2023 AND 2025 GROUP BY 1,2
        """).fetchall():
            reviews[emp][year] = rating if records==1 else None
    if kind=="ratio" or "hours" in fields:
        month=option[0] if kind=="ratio" else 11
        monthly={emp:((Decimal(str(hours)),Decimal(str(days))) if kind=="ratio" and len(option)==3 else (float(hours),float(days))) for emp,hours,days in db.execute("""
            SELECT person_id,sum(hours),sum(workdays) FROM core.work_month
            WHERE closed AND month_on=? AND hours>=0 AND workdays>0 GROUP BY person_id HAVING count(*)=1
        """,[date(2026,month,1)]).fetchall()}
    if "outputs" in fields:
        outputs=dict(db.execute("""
            SELECT c.person_id,count(DISTINCT a.deliverable_id)
            FROM core.acceptance a JOIN core.contributor c USING(deliverable_id)
            WHERE a.state='已采用' AND a.occurred_at::DATE BETWEEN '2026-01-01' AND ? GROUP BY c.person_id
        """,[ASOF]).fetchall())
    result=[]
    for info, members in groups.values():
        emp,post,edu,years,unit,dept,org_path=members[0]
        if edu in ("未登记","",None):
            edu=None
        raw=[reviews[emp].get(y) for y in range(2023,2026)]
        grades="、".join(str(y)+" 年 "+(v or "资料不足") for y,v in enumerate(raw,2023))
        evidence=[]
        value=None
        if kind=="manual":
            if "+"+info["key"] in option:
                value="命中"
            elif "-"+info["key"] in option:
                value="未命中"
            evidence=[config["text"] if value else "未登记认定结论"]
        elif kind=="ratio":
            valid=[monthly[m[0]] for m in members if m[0] in monthly]
            hours=sum(v[0] for v in valid)
            days=sum(v[1] for v in valid)
            if days:
                rate=hours*100/(days*(Decimal(str(option[1])) if len(option)==3 else option[1]))
                value=f"{rate:.1f}%"
            evidence=[f"2026 年 {month} 月 · 有效 {len(valid)} / {len(members)} 人",
                      f"{hours:g} 小时 ÷（{days:g} 工作日 × {option[1]} 小时）× 100%"]
        elif kind=="reviews":
            value=("命中" if raw.count("优秀")>=option else "未命中") if all(raw) else None
            evidence=[grades, f"三个年度各需一条有效记录，至少 {option} 次优秀"]
        elif kind=="education":
            value=("命中" if edu in option else "未命中") if edu else None
            evidence=["登记学历分组："+(edu or "未登记"),"命中范围："+"、".join(option)]
        else:
            facts=dict(unit=unit,department=dept,orgPath=org_path,education=edu, post=post, tenure=str(years)+" 年" if years is not None else None,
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
        row=dict(**info,value=value or "资料不足",missing=not value,evidence=evidence)
        if value and (kind=="ratio" or (kind=="field" and option=="tenure")):
            row["numeric"]=value.removesuffix("%").removesuffix(" 年")
        if value and kind=="ratio" and len(option)==3:
            row["numeric"]=format(rate.normalize(),"f")
            evidence.append("判定用原值 "+row["numeric"]+"%")
        result.append(row)
    return result


def tag_execute(db, state, row, revision, action, tags):
    config=row["live"]
    subjects=tag_subjects(db,config["subject"])
    scope=row["scope"]
    require_tag(not scope or config["subject"]!="group")
    chosen={k:v for k,v in subjects.items() if not scope or v[0]["unit"]==scope}
    require_tag(chosen,"运行范围内没有符合条件的对象")
    results=tag_evaluate(db,config,row["id"],tags,chosen,scope)
    task=dict(id=uuid.uuid4().hex, name=config["name"], version=row["version"], time=tag_time(),
              revision=revision, scope=scope, count=len(results), missing=sum(r["missing"] for r in results),
              hits=sum(r["value"]=="命中" for r in results) if is_boolean(config) else None,
              action=action)
    publish_features(db,state,row,task,results)
    return task


def init_tag_groups(state):
    # Create the directory once, including for existing workspaces. Never recreate deleted folders.
    if state.execute("SELECT 1 FROM information_schema.tables WHERE table_schema='app' AND table_name='tag_groups'").fetchone():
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
    return [dict(id=k,name=n) for k,n in state.execute("SELECT id,name FROM tag_groups ORDER BY rowid").fetchall()]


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


def field_schema(db):
    return {k:v[0] for k,v in dictionary(db)[1].items()}


def field_bindings(db,state):
    tables,fields=dictionary(db)
    entries={}
    persisted={p:(label,unit) for p,label,unit in state.execute(
        "SELECT semantic_key,meaning,unit FROM feature.semantic_field WHERE revision='v13.0'").fetchall()}
    for (source,column),(kind,label,unit,note) in fields.items():
        label,unit=persisted[source+'.'+column]
        entries[source,column]=dict(id=binding_key(source,column),source=source,column=column,kind=kind,
            label=label,unit=unit,note=note,stamp=0,valid=True,tableName=tables[source]['label'])
    rows = state.execute("SELECT id,source,field,kind,label,unit,note,stamp FROM field_bindings ORDER BY rowid")
    for key, source, column, kind, label, unit, note, stamp in rows.fetchall():
        entries[source, column] = dict(id=key, source=source, column=column, kind=kind, label=label,
            unit=unit, note=note, stamp=stamp, valid=fields.get((source,column),(None,))[0]==kind,
            tableName=tables[source]["label"] if source in tables else source)
    return list(entries.values())


def define_field(db,state,b):
    for key,limit in (("source",128),("column",128),("label",48),("unit",16),("note",240)):
        require_tag(isinstance(b.get(key),str) and len(b[key])<=limit and "\x00" not in b[key])
    source,field=b["source"],b["column"]
    kind=field_schema(db).get((source,field))
    require_tag(kind and not source.startswith("ingest."),"字段不在本批可引用目录")
    label=b["label"].strip()
    require_tag(label,"请填写业务名称")
    entries=field_bindings(db,state)
    old=next((m for m in entries if (m["source"],m["column"])==(source,field)),None)
    require_tag(type(b["stamp"]) is int and b["stamp"]==(old["stamp"] if old else 0),
                "字段语义已更新，请重新读取后编辑")
    require_tag(not any(m!=old and m["source"]==source and m["label"].casefold()==label.casefold() for m in entries),
                "业务名称已使用，请补充范围或时间粒度区分")
    key=old["id"] if old else uuid.uuid4().hex
    state.execute("""INSERT INTO field_bindings VALUES (?,?,?,?,?,?,?,?)
                     ON CONFLICT(source,field) DO UPDATE SET kind=excluded.kind,label=excluded.label,
                     unit=excluded.unit,note=excluded.note,stamp=excluded.stamp""",
                  (key,source,field,kind,label,b["unit"].strip(),b["note"].strip(),b["stamp"]+1))
    state.execute("INSERT INTO feature.semantic_field VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        semantic_record(source,field,label,b["unit"].strip(),b["note"].strip(),b["stamp"]+1,
                        dictionary(db)[0][source]["grain"]))
    return dict(bindings=describe_fields(db,field_bindings(db,state)))


def profile_summary(state):
    profile=[]
    for name,note in state.execute("""SELECT table_schema||'.'||table_name,table_comment
        FROM information_schema.tables WHERE table_schema IN ('feature','insight') ORDER BY 1""").fetchall():
        profile.append(dict(name=name,note=note,rows=state.execute('SELECT count(*) FROM '+name).fetchone()[0]))
    return profile


def tag_process(db, state, revision, b):
    action=b["action"]
    if action=="define":
        return define_field(db,state,b)
    if action=="pick":
        term=b["query"].strip().lower()
        group=tag_subjects(db,b["subject"])
        if b.get("scope"):
            group={k:v for k,v in group.items() if v[0]["unit"]==b["scope"]}
        if "keys" in b:
            return dict(options=[group[k][0] for k in b["keys"] if k in group])
        return dict(options=[i for i,_ in group.values() if term in (i["name"]+" "+i["detail"]).lower()][:30])
    if action=="results":
        require_tag(state.execute("SELECT 1 FROM tasks WHERE id=?",(b["task"],)).fetchone(),"未找到运行记录")
        records=state.execute("SELECT evidence FROM tag_results WHERE task=? ORDER BY position LIMIT 20 OFFSET ?",
                              [b["task"], b["offset"]]).fetchall()
        return dict(rows=[json.loads(r[0]) for r in records])
    tags=[json.loads(r[0]) for r in state.execute("SELECT payload FROM tags ORDER BY rowid DESC").fetchall()]
    if action in ("move","groupAdd","groupRename","groupRemove"):
        return change_tag_group(state,tags,b)
    if action=="list":
        units=[r[0] for r in db.execute("""SELECT display_name FROM mart.org_directory WHERE kind='UNIT' ORDER BY seq""").fetchall()]
        for item in tags:
            item["checked"]=None
        tasks=[json.loads(r[0]) for r in state.execute("SELECT payload FROM tasks ORDER BY rowid DESC LIMIT 100").fetchall()]
        return dict(tags=tags,tasks=tasks,units=units,groups=group_list(state),
                    bindings=describe_fields(db,field_bindings(db,state)),profile=profile_summary(state))
    row=next((t for t in tags if t["id"]==b["id"]),None)
    new=action=="save" and not b["id"] and b["stamp"]==0
    require_tag(new or (row and b["stamp"]==row["stamp"]), "标签已被修改，请刷新列表后重新打开")
    answer={}
    if action=="save":
        config=b["config"]
        tag_config(config)
        # Earlier published versions use their displayed precision for comparisons.
        if config['kind']=='ratio' and len(config['option'])==2:
            config=dict(config,option=[*config['option'],'exact'])
        if config['kind']=='source':
            validate_source_option(db,config['option'])
        if "bindings" in config:
            ids=config["bindings"]
            valid={m["id"] for m in field_bindings(db,state) if m["valid"] and not m["source"].startswith("ingest.")}
            require_tag(isinstance(ids,list) and len(ids)<=20 and
                        all(isinstance(k,str) and k in valid for k in ids) and len(set(ids))==len(ids),
                        "引用字段失效或重复，请重新选择")
        if tag_links(config):
            tag_dependencies(config,b["id"],tags,ready=False)
        if config["kind"]=="manual" and config["option"]:
            members=tag_subjects(db,config["subject"])
            require_tag(all(v[1:] in members for v in config["option"]),"有认定对象已不在本批次，请重新选择")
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
        answer["sample"]=tag_evaluate(db,row["draft"],row["id"],tags,{k:subjects[k] for k in keys})
        row["checked"]=dict(keys=keys,revision=revision,units=[subjects[k][0]["unit"] for k in keys])
    elif action=="publish":
        checked=row["checked"]
        require_tag(row["draft"] and checked and checked["revision"]==revision and checked["keys"]==b["approved"],
                    "请按当前数据和配置完成验证与复核")
        require_tag(not b["scope"] or b["scope"] in checked.get("units",[]),"验证样本没有覆盖发布单位，请重新验证")
        if row["live"]:
            row["history"].append(dict(version=row["version"],config=row["live"],scope=row["scope"]))
        row.update(live=row["draft"],draft=None,version=row["version"]+1,scope=b["scope"],checked=None,enabled=True)
        answer["task"]=tag_execute(db,state,row,revision,action,tags)
    elif action=="run":
        require_tag(row["live"] and row["enabled"], "标签尚未启用")
        answer["task"]=tag_execute(db,state,row,revision,action,tags)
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
    try:
        target=profile_path(Path(sys.argv[1]).resolve())
        with open_store(target) as state:
            state.execute("BEGIN")
            try:
                initialize_store(db,state)
                answer=tag_process(db,state,revision,body)
                if body["action"] in ("define","publish","run"):
                    answer["profile"]=profile_summary(state)
                state.execute("COMMIT")
                return answer
            except Exception:
                state.execute("ROLLBACK")
                raise
    except TagError as exc:
        return dict(error=str(exc))
