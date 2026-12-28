"""Live projections for the approved, synthetic 2026-11-30 DuckDB. No persistent writes."""
from collections import defaultdict as V2Groups
from pathlib import Path as V2Path
import hashlib as v2_hash

V2_SHA = "3fe92489a30d92962c4ef049031ddded2a0f046344e836049925fcbd29dcd9c1"
V2_DATE = "2026-11-30"
V2_VERSION = "V2.0-20261130"


def v2_approved(file):
    with V2Path(file).open("rb") as stream:
        return v2_hash.file_digest(stream, "sha256").hexdigest() == V2_SHA


def v2_table(title, headings, rows, source, links=False):
    rows = list(rows)
    return dict(title=title, columns=headings.split(), source=source,
                rows=[dict(values=list(row[1:] if links else row), employee=row[0] if links else None)
                      for row in rows])


def v2_section(title, heading, detail, tables, metrics, bars=None):
    return dict(title=title, heading=heading, detail=detail, tables=tables,
                metrics=metrics, bars=bars or [])


def v2_num(x):
    return f"{float(x):,.2f}".rstrip("0").rstrip(".")


def v2_rate(x, y):
    return f"{100 * float(x) / float(y):.1f}%" if y else "待核"


def v2_validated(assignment):
    return (assignment["结论"] == "独立完成" and assignment["结果"] == "通过"
            and assignment["介入"] in ("无", "例行复核")
            and assignment["角色"] in ("主办", "牵头"))


def v2_read(db, body):
    if (body.get("op") not in (None, "selfPreview") or body.get("tags")
            or set(body)-{"path","tags","employee","op"}):
        raise ValueError("Unsupported V2 operation")
    scope_path = body.get("path", [])
    identity = body.get("employee")
    personal = body.get("op") == "selfPreview"
    if personal and not identity:
        raise ValueError("Missing simulation subject")
    out = dict(edition="simulation", version=V2_VERSION, date=V2_DATE, model="2.0",
               revision=V2_SHA[:32], path=scope_path, tags=[], file="hr-data.duckdb")
    db.execute("""CREATE TEMP VIEW v2_roster AS
        SELECT e.记录号 AS 员工,e.显示名 AS 姓名,e.首入集团日,e.参加工作日,
          a.记录号 AS 任职,a.职务,a.职级,a.起日 AS 现岗起日,
          j.名称 AS 岗位,j.岗位族,j.记录号 AS 岗位号,j.核心任务,
          d.记录号 AS 部门号,d.名称 AS 部门,u.记录号 AS 单位号,u.名称 AS 单位,
          e.首入集团日>DATE '2023-11-30' AS 新人
        FROM E11 e JOIN E21 a ON e.记录号=a.员工 JOIN O21 z ON z.记录号=a.岗位额度
        JOIN O12 j ON z.岗位=j.记录号 JOIN O11 d ON z.部门=d.记录号
        JOIN O11 u ON u.记录号=d.上级
        WHERE a.关系='主岗' AND e.在册状态='在册' AND a.起日<=DATE '2026-11-30'
          AND (a.止日 IS NULL OR a.止日>=DATE '2026-11-30')""")
    if identity:
        db.execute("CREATE TEMP TABLE v2_scope AS SELECT * FROM v2_roster WHERE 员工=?", [identity])
        who = v2_records(db, "SELECT * FROM v2_scope")
        if len(who) != 1:
            raise ValueError("Employee outside snapshot")
        out["profile"] = v2_person(db, who[0], personal)
        return out
    grouped = V2Groups(list)
    for uid, unit, did, name, count in db.execute("""
        SELECT 单位号,单位,部门号,部门,count(*) FROM v2_roster GROUP BY ALL ORDER BY 1,3""").fetchall():
        grouped[uid, unit].append(dict(id=did, index=len(grouped[uid, unit]), label=name, count=count))
    units = [dict(id=uid, label=unit, count=sum(d["count"] for d in deps))
             for (uid,unit),deps in grouped.items()]
    structure = list(grouped.values())
    name, unit, where, args = "大连商品交易所集团", "", "true", []
    if scope_path:
        u = units[scope_path[0]]
        name, where, args = u["label"], "单位号=?", [u["id"]]
        if len(scope_path)==2:
            dep = structure[scope_path[0]][scope_path[1]]
            unit, name, where, args = name, dep["label"], "部门号=?", [dep["id"]]
    else:
        out.update(units=units, structure=structure)
        index = {d["id"]:[i,d["index"]] for i,ds in enumerate(structure) for d in ds}
        out["directory"] = [dict(id=e,name=n,unit=u,department=d,job=j,family=f,
                                 path=index[k],fresh=fresh,skills=skills or "")
                            for e,n,u,d,j,f,k,fresh,skills in db.execute("""
            SELECT r.员工,姓名,单位,部门,岗位,岗位族,部门号,新人,skills FROM v2_roster r
            LEFT JOIN (SELECT 员工,string_agg(DISTINCT k.名称,'、' ORDER BY k.名称) skills
                       FROM E32 JOIN E31 k ON k.记录号=E32.能力 GROUP BY 员工) s USING (员工)
            ORDER BY r.员工""").fetchall()]
        out["catalog"] = db.execute("""SELECT j.岗位族,j.名称,a.名称,r.要求,r.最低履职,
          r.准入,j.核心任务,j.验收条件 FROM O22 r JOIN O12 j ON j.记录号=r.岗位
          JOIN E31 a ON a.记录号=r.能力 ORDER BY r.记录号""").fetchall()
    db.execute("CREATE TEMP TABLE v2_scope AS SELECT * FROM v2_roster WHERE "+where, args)
    out["profile"] = v2_org(db, name, unit)
    return out


def v2_records(db, sql, args=()):
    cur=db.execute(sql,args)
    fields=[c[0] for c in cur.description]
    return [dict(zip(fields,r)) for r in cur.fetchall()]


def v2_hours(db, org):
    series = db.execute("""SELECT m.月份,sum(m.核实工作小时),sum(m.应出勤小时-m.休假小时),
               sum(m.批准加班小时),count(*)
        FROM E61 m JOIN v2_scope USING(员工) JOIN O41 s ON m.标准=s.记录号
        WHERE m.状态='已核' AND s.确认='已核' GROUP BY 1 ORDER BY 1""").fetchall()
    if not series:
        return v2_section("工时投入" if org else "工作投入", "本期暂无核实工时", "待核对出勤与班制。", [], [])
    month, total, base, overtime, coverage = series[-1]
    uses = db.execute("""SELECT a.类型,sum(a.占用小时) h FROM E62 a JOIN E61 m ON a.出勤=m.记录号
        JOIN v2_scope v ON v.员工=m.员工 WHERE m.月份=? AND m.状态='已核'
        GROUP BY 1 ORDER BY h DESC,1""",[month]).fetchall()
    purpose,hours=uses[0] if uses else ("未分类",0)
    complete = sum(r[1] for r in uses) == total
    rate=v2_rate(total,base)
    tables=[v2_table("每月投入","月份 核实小时 净应出勤 已含加班 投入比例 覆盖人数",
        [(m,v2_num(h),v2_num(b),v2_num(o),v2_rate(h,b),n) for m,h,b,o,n in reversed(series)],"E61 月度出勤、O41 部门工时标准")]
    if org:
        plan = dict(db.execute("""SELECT 工作分类,sum(计划小时) FROM O43
          WHERE 部门 IN (SELECT 部门号 FROM v2_scope) AND 月份=? GROUP BY 1""",[month]).fetchall())
        actual=dict(uses)
        diff=[(k,v2_num(actual.get(k,0)),v2_num(plan[k]) if k in plan else "未列计划",
               v2_num(actual.get(k,0)-plan[k]) if k in plan else "待核")
              for k in dict.fromkeys([*actual,*sorted(plan)]) if actual.get(k) or plan.get(k)]
        tables.append(v2_table("计划与实际投入（小时）","类别 实际 计划 实际减计划",diff,"O43 计划投入、E62 时间分配"))
        support=db.execute("""SELECT o.名称,sum(a.占用小时) h FROM E62 a JOIN E61 m ON m.记录号=a.出勤
           JOIN v2_scope s USING(员工) JOIN O11 o ON a.受益组织=o.记录号
           WHERE m.月份=? AND a.类型='跨组织支援' GROUP BY o.记录号,o.名称 ORDER BY h DESC,1""",[month]).fetchall()
        if support: tables.append(v2_table("本月跨组织支援","受益部门 小时",support,"E62 受益组织，已含在总工时"))
    else:
        trips=db.execute("""SELECT 起日,止日,城市,目的,结果 FROM E63 JOIN v2_scope USING(员工)
                            WHERE 结果<>'取消' ORDER BY 起日 DESC""").fetchall()
        tables.append(v2_table("出差与回访","开始 结束 城市 目的 结果",trips,"E63 出差经历"))
        rows=db.execute("""SELECT d.日期,d.类型,d.首次到岗,d.末次离岗,d.核实分钟 FROM E64 d JOIN E61 m
            ON m.记录号=d.出勤 JOIN v2_scope v USING(员工) WHERE m.月份=? ORDER BY 1 DESC""",[month]).fetchall()
        tables.append(v2_table("当月出勤","工作日 类型 到岗 离岗 核实分钟",rows,"E64 工作日明细"))
    bars=[[k,float(v)] for k,v in uses]
    head=f"{int(month[5:])} 月主要投入在{purpose}，占 {v2_rate(hours,total)}" if complete else "分配与月度工时尚未核平"
    detail=f"已核 {v2_num(total)} 小时，其中加班 {v2_num(overtime)} 小时。扣除休假后的应出勤为 {v2_num(base)} 小时，投入比例 {rate}。"
    if len(series)>1:
        prev=series[-2]
        if base and prev[2]:
            gap=float(total/base-prev[1]/prev[2])*100
            detail+=f"较上月{'增加' if gap>=0 else '减少'} {abs(gap):.1f} 个百分点。" if abs(gap)>=.05 else "与上月基本持平。"
    return v2_section("工时投入" if org else "工作投入",head,detail,tables,
        [["核实工时",v2_num(total)+" h"],["已含加班",v2_num(overtime)+" h"],["投入比例",rate]],bars)

def v2_coverage(db):
    # A candidate can fill at most one mutually exclusive slot in the same time window.
    reqs = v2_records(db,"""SELECT n.*,t.名称,t.责任部门,k.名称 AS 专长 FROM O32 n
        JOIN O31 t ON t.记录号=n.任务 JOIN E31 k ON k.记录号=n.能力
        WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope) AND t.状态<>'取消'
        AND n.止日>=DATE '2026-11-30' ORDER BY n.记录号""")
    candidates=v2_records(db,"""SELECT c.*,s.姓名,n.起日,n.止日,n.要求授权,n.难度要求,
        n.必须角色,n.能力,g.责任部门,v.难度,v.介入,v.结论,f.结果,p.角色,p.能力 AS 已验能力,
        z.员工 AS 已验员工,u.员工 AS 被授权人,u.范围,u.权限,u.能力 AS 授权能力,u.状态,u.生效日,u.到期日,
        r.准入, r.资格名称, EXISTS(SELECT 1 FROM E13 l WHERE l.员工=c.员工 AND l.核验='已核'
        AND l.名称=r.资格名称 AND l.取得日<=n.起日 AND (l.截止日 IS NULL OR l.截止日>=n.止日)) AS 持证
        FROM O33 c JOIN O32 n ON n.记录号=c.需求 JOIN O31 g ON g.记录号=n.任务
        JOIN v2_roster s ON s.员工=c.员工 LEFT JOIN E35 v ON v.记录号=c.验证
        LEFT JOIN E24 p ON p.记录号=v.分工 LEFT JOIN E21 z ON z.记录号=p.任职
        LEFT JOIN E51 f ON f.记录号=v.成果 AND f.任务=p.任务
        LEFT JOIN E36 u ON u.记录号=c.授权
        LEFT JOIN O22 r ON r.岗位=s.岗位号 AND r.能力=n.能力 AND r.要求='必需'
        WHERE c.调度<>'撤回' AND g.责任部门 IN (SELECT 部门号 FROM v2_scope) ORDER BY c.记录号""")
    options=V2Groups(list)
    for r in candidates:
        missing=[]
        if not (v2_validated(r) and r["已验员工"]==r["员工"] and r["已验能力"]==r["能力"]
                and r["难度"]==r["难度要求"]):
            missing.append("同类验证")
        if "持证" in (r["准入"] or "") and not r["持证"]:
            missing.append("资格")
        if r["要求授权"]=="是" or "授权" in (r["准入"] or ""):
            if not (r["状态"]=="生效" and r["被授权人"]==r["员工"] and r["权限"]==r["必须角色"]
                    and r["范围"]==r["责任部门"] and r["能力"]==r["授权能力"] and r["生效日"]<=r["起日"]
                    and (not r["到期日"] or r["到期日"]>=r["止日"])):
                missing.append("授权")
        if r["意愿"]!="愿意": missing.append("意愿")
        if r["全段可用"]!="是": missing.append("档期")
        if r["原岗"]!="已保障": missing.append("原岗交接")
        r["missing"]=missing
        options[r["需求"]].append(r)
    conflicts=set()
    reserved=V2Groups(list)
    rows=[]
    for req in reqs:
        for r in options[req["记录号"]]:
            if r["调度"]=="备选": continue
            periods=reserved[r["员工"]]
            for old in periods:
                if max(req["起日"],old["起日"])<=min(req["止日"],old["止日"]):
                    conflicts.add((r["员工"],old["记录号"]))
                    conflicts.add((r["员工"],req["记录号"]))
            periods.append(req)
    deficit,exposed=0,None
    # Evaluate each overlap boundary independently. Complete matching is only a necessary condition.
    for boundary in sorted({r["起日"] for r in reqs}):
        slots=[]
        for r in reqs:
            if r["起日"]<=boundary<=r["止日"]:
                slots.extend([r["记录号"]]*r["最少人数"])
        links={}
        def match(slot,seen):
            for x in options[slots[slot]]:
                e=x["员工"]
                if x["missing"] or e in seen: continue
                seen.add(e)
                if e not in links or match(links[e],seen):
                    links[e]=slot
                    return True
            return False
        for i in range(len(slots)):match(i,set())
        if len(slots)-len(links)>deficit:
            deficit=len(slots)-len(links)
            exposed=boundary
    primary=alternative=None
    for req in reqs:
        for r in options[req["记录号"]]:
            overlap=(r["员工"],req["记录号"]) in conflicts
            if overlap and not primary:primary=r
            status="、".join(r["missing"])+"待核" if r["missing"] else "条件已核"
            if overlap:status="排期冲突"+(" · "+status if r["missing"] else "，只能承担一项")
            rows.append((r["员工"],req["名称"],str(req["起日"])[5:]+" 至 "+str(req["止日"])[5:],
                         r["姓名"],r["调度"],r["结论"] or "待核",status))
    if primary:
        related={k for e,k in conflicts if e==primary["员工"]}
        alternative=next((r for r in candidates if r["需求"] in related and r["调度"]=="备选"
                          and r["missing"] and "同类验证" not in r["missing"]),None)
    rows.sort(key=lambda r: (not r[-1].startswith("排期冲突"),r[1],r[4]))
    return reqs,rows,primary,alternative,deficit,exposed


def v2_org(db,name,unit):
    count,fresh= db.execute("SELECT count(*),countif(新人) FROM v2_scope").fetchone()
    if not count: raise ValueError("Empty scope")
    groups=db.execute("SELECT 岗位族,count(*),countif(新人) FROM v2_scope GROUP BY 1 ORDER BY 2 DESC,1").fetchall()
    outside,checked=db.execute("""SELECT countif(参加工作日<首入集团日),countif(员工 IN
      (SELECT 员工 FROM E14 WHERE 核验='已核')) FROM v2_scope WHERE 新人""").fetchone()
    org_rows=db.execute("""SELECT 单位,部门,count(*),countif(新人),count(DISTINCT 岗位族)
            FROM v2_scope GROUP BY 1,2 ORDER BY 3 DESC,1,2""").fetchall()
    structure=v2_section("组织结构",f"{count:,} 人中有 {fresh} 名集团新人",
        f"近三年首次加入集团占 {v2_rate(fresh,count)}。其中 {outside} 人有更早的工作记录，{checked} 人有已核实的集团外履历。"
        f"当前覆盖 {len(groups)} 个岗位族，{groups[0][0]}人数最多。",
        [v2_table("专业分布","岗位族 在岗人数 集团新人",groups,"E11、E21、O12、O21 有效主岗"),
         v2_table("组织归属","单位 部门 在岗人数 集团新人 岗位族数",org_rows,"O11 组织层级，物业与行政服务本级分列")],
        [["主岗人数",count],["集团新人",fresh],["岗位族",len(groups)]],[[f,n] for f,n,_ in groups[:6]])
    duties=db.execute("""SELECT d.名称,a.岗位族,a.职责,a.性质 FROM O13 a JOIN O11 d ON d.记录号=a.组织
       WHERE a.组织 IN (SELECT 部门号 FROM v2_scope) AND a.生效日<=DATE '2026-11-30'
       AND (a.止日 IS NULL OR a.止日>=DATE '2026-11-30') ORDER BY a.记录号""").fetchall()
    structure["tables"].append(v2_table("组织职责","部门 岗位族 职责 性质",duties,"O13 在有效期内的职责"))
    if unit:
        survey=db.execute("""SELECT 轮次,主题,受邀,有效,正向,发布日 FROM E72
          WHERE 组织 IN (SELECT 部门号 FROM v2_scope) AND 有效>=8 AND 发布日<=DATE '2026-11-30'
          ORDER BY 发布日 DESC,记录号""").fetchall()
        if survey:
            structure["tables"].append(v2_table("部门匿名反馈","轮次 主题 受邀 有效 正向 发布日",survey,
                                               "E72 仅显示有效回答至少 8 份的群体汇总，无法回溯个人"))
    positions=db.execute("""WITH occupied AS (
         SELECT 岗位额度,count(*) n FROM E21 WHERE 关系='主岗' AND 起日<=DATE '2026-11-30'
           AND (止日 IS NULL OR 止日>=DATE '2026-11-30') GROUP BY 1)
       SELECT u.名称,d.名称,j.名称,a.核定人数,a.冻结人数,coalesce(o.n,0),a.核定人数-a.冻结人数-coalesce(o.n,0) gap
       FROM O21 a JOIN O11 d ON a.部门=d.记录号 JOIN O11 u ON u.记录号=d.上级
       JOIN O12 j ON j.记录号=a.岗位 LEFT JOIN occupied o ON o.岗位额度=a.记录号
       WHERE a.部门 IN (SELECT 部门号 FROM v2_scope) AND a.起日<=DATE '2026-11-30'
        AND (a.止日 IS NULL OR a.止日>=DATE '2026-11-30') ORDER BY gap DESC,1,2,3""").fetchall()
    slots=sum(p[3] for p in positions)
    vacant=sum(max(0,p[-1]) for p in positions)
    frozen=sum(p[4] for p in positions)
    plans=db.execute("""SELECT d.名称,j.名称,b.方式,b.需要人数,b.需要日,b.状态 FROM O23 b
        JOIN O21 a ON a.记录号=b.额度 JOIN O11 d ON a.部门=d.记录号 JOIN O12 j ON j.记录号=a.岗位
        WHERE a.部门 IN (SELECT 部门号 FROM v2_scope) AND b.状态<>'取消' ORDER BY 5,1,2""").fetchall()
    gaps=[p for p in positions if p[-1]>0]
    detail=f"核定 {slots} 人，冻结 {frozen} 个名额。"
    if gaps:
        detail+=f"{gaps[0][2]}有 {gaps[0][-1]} 个可补名额。" if len(gaps)==1 else f"涉及 {len(gaps)} 个部门岗位组合。"
    detail+="补充计划按实际到岗确认，兼岗不重复占编。"
    staffing=v2_section("人员配置",f"{vacant} 个可补名额" if vacant else "暂无可补名额",detail,
        [v2_table("岗位与编制","单位 部门 岗位 核定 冻结 主岗 差额",positions,"O21 岗位额度、E21 任职区间"),
         v2_table("补充计划","部门 岗位 方式 人数 需要日 状态",plans,"O23 岗位补充申请")],
         [["核定人数",slots],["主岗实到",count],["可补名额",vacant]])
    succession=db.execute("""SELECT v.员工,v.姓名,d.名称,j.名称,a.计划日,a.安排,a.意愿,a.原岗释放,a.交接
       FROM O24 a JOIN O21 s ON s.记录号=a.额度 JOIN v2_roster v ON v.员工=a.接续人
       JOIN O11 d ON d.记录号=s.部门 JOIN O12 j ON j.记录号=s.岗位
       WHERE s.部门 IN (SELECT 部门号 FROM v2_scope) ORDER BY a.计划日,a.记录号""").fetchall()
    if succession:
        staffing["tables"].append(v2_table("岗位接续","员工 部门 岗位 计划日 安排 意愿 原岗释放 交接",succession,
                                          "O24 接续计划不计入到岗",True))
    requirements,rows,main,alt,gap,peak=v2_coverage(db)
    passed,all_results=db.execute("""SELECT countif(g.结果='通过'),count(*) FROM E51 g
       JOIN O31 t ON t.记录号=g.任务 WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope)""").fetchone()
    people=db.execute("""SELECT v.员工,v.姓名,v.岗位,count(DISTINCT k.记录号),
       string_agg(DISTINCT b.名称,'、' ORDER BY b.名称)
       FROM E35 k JOIN E24 a ON a.记录号=k.分工 JOIN E21 n ON n.记录号=a.任职
       JOIN v2_scope v ON v.员工=n.员工 JOIN E31 b ON b.记录号=a.能力
       JOIN E51 o ON o.记录号=k.成果 AND o.任务=a.任务
       WHERE k.结论='独立完成' AND k.介入 IN ('无','例行复核') AND o.结果='通过'
       AND a.角色 IN ('主办','牵头') GROUP BY 1,2,3 ORDER BY 4 DESC,1""").fetchall()
    facts=f"{passed} 项成果通过验收，{len(people)} 人有独立履职记录。"
    if main and unit:
        conflicting={r[1] for r in rows if r[0]==main["员工"] and r[-1].startswith("排期冲突")}
        head=f"{len(conflicting)} 项同期任务都拟由{main['姓名']}经办"
        finding=f"{peak.month} 月 {peak.day} 日至少还缺 {gap} 名符合条件的经办人。" if gap else "已有备选条件，仍需确认实际排班。"
        if alt:
            later=next((s for s in succession if s[0]==alt["员工"] and s[4]>alt["止日"]),None)
            finding+=f"{alt['姓名']}已独立完成同类任务，"
            if later:
                finding+=f"但{later[5]}计划在 {later[4].month} 月 {later[4].day} 日，晚于本次任务。"
                finding+="如需并行，"
                staffing["detail"]+=f"{later[1]}计划于 {later[4].month} 月 {later[4].day} 日{later[5]}，原岗{later[7]}。"
            finding+=f"需先核实{'、'.join(alt['missing'])}。"
    elif gap:
        head=f"{peak.month} 月 {peak.day} 日至少有 {gap} 个任务席位未落实"
        finding="核对同难度验证、授权有效期和原岗保障，再安排人选。"+facts
    else:
        head=f"{passed} 项成果通过验收，{len(people)} 人有独立验证"
        finding="排期中未见同时段人选不足，仍需核对最终派工和原岗保障。" if requirements else "尚无待验证的后续排期。"
    summary=db.execute("""SELECT t.名称,g.成果名称,g.结果,g.验收日 FROM O31 t JOIN E51 g ON t.记录号=g.任务
         WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope) ORDER BY 4 DESC,g.记录号""").fetchall()
    capability=v2_section("组织能力",head,finding,
        [v2_table("同期任务与候选人","任务 排期 经办人 安排 履职验证 条件核查",rows,
                  "O32、O33、E35、E36，按重叠时段排除同一人员重复占位",True),
         v2_table("经办要求","任务 能力 难度 角色 最少人数 需要授权",
                  [(r["名称"],r["专长"],r["难度要求"],r["必须角色"],r["最少人数"],r["要求授权"]) for r in requirements],
                  "O31 任务、O32 最低履职条件"),
         v2_table("独立履职记录","员工 岗位 次数 已验证能力",people,"E24、E35、E51，已通过且无实质接手",True),
         v2_table("交付与验收","任务 成果 结果 验收日",summary,"O31、E51，按成果去重")],
        [["通过验收",f"{passed}/{all_results}"],["独立履职",f"{len(people)} 人"],["最低缺口",f"{gap} 人"]])
    follow=db.execute("""SELECT d.名称,a.主题,a.措施,a.复查期限,a.复查日,a.结论,f.成果名称 FROM O34 a
       JOIN O11 d ON a.组织=d.记录号 LEFT JOIN E51 f ON f.记录号=a.证据成果
       WHERE a.组织 IN (SELECT 部门号 FROM v2_scope) ORDER BY a.决定日 DESC,a.记录号""").fetchall()
    if follow:
        capability["tables"].append(v2_table("管理措施复查","部门 主题 措施 期限 复查日 结论 对应成果",follow,"O34 复查、E51 成果"))
    workload=v2_hours(db,True)
    support=db.execute("""SELECT v.员工,v.姓名,d.名称,p.开始日,p.结束日,p.目的,p.原岗接续,p.接收反馈
        FROM O42 p JOIN E21 a ON a.记录号=p.派出任职 JOIN v2_scope v ON a.员工=v.员工
        JOIN O11 d ON d.记录号=p.接收部门 ORDER BY p.开始日 DESC,p.记录号""").fetchall()
    if support:
        workload["tables"].append(v2_table("支援记录","员工 接收部门 开始日 结束日 目的 原岗接续 反馈",support,"O42 支援安排，不另加工时",True))
    return dict(title=name,subtitle=unit or ("集团所属单位" if name!="大连商品交易所集团" else "集团汇总"),
        count=count,newcomers=fresh,headline=head,detail=finding,
        sections=[structure,staffing,capability,workload],focus=2,
        metrics=[["主岗人数",f"{count:,}"],["集团新人",str(fresh)],["独立履职人数",str(len(people))],
                 ["通过验收",f"{passed}/{all_results}"]])

def v2_personal(db, personal):
    style,engagement=[],[]
    if personal:
        # The host permits this branch only for the exact, synthetic V2 payload.
        db.execute("""CREATE TEMP VIEW v2_consent AS SELECT c.记录号,c.用途,c.开始日,c.到期日
            FROM E40 c JOIN v2_scope s USING(员工)
            WHERE c.可见 IN ('仅本人','本人及授权辅导员')
            AND DATE '2026-11-30' BETWEEN c.开始日 AND c.到期日
            AND (c.撤回日 IS NULL OR c.撤回日>DATE '2026-11-30')""")
        styles=db.execute("""SELECT f.情境,f.偏好,f.强度,f.评估日 FROM E41 f
             JOIN v2_consent c ON c.记录号=f.许可 WHERE c.用途='工作风格反馈'
             AND f.评估日 BETWEEN c.开始日 AND c.到期日 ORDER BY f.记录号""").fetchall()
        examples=db.execute("""SELECT f.情境,f.观察日,f.行为描述 FROM E42 f
             JOIN v2_consent c ON c.记录号=f.许可 WHERE c.用途='工作风格反馈'
             AND f.本人确认='同意' AND f.观察日 BETWEEN c.开始日 AND c.到期日 ORDER BY f.观察日 DESC""").fetchall()
        if styles:
            style=[v2_table("情境偏好","情境 偏好 程度 评估日",styles,"E40 有效许可、E41 自愿偏好")]
            if examples:style.append(v2_table("本人确认的事例","情境 日期 行为",examples,"E42 已确认反馈"))
        feedback=db.execute("""SELECT f.日期,f.主题,f.回答,f.希望跟进 FROM E71 f
             JOIN v2_consent c ON c.记录号=f.许可 WHERE c.用途='个人敬业度回顾'
             AND f.日期 BETWEEN c.开始日 AND c.到期日 ORDER BY f.日期 DESC,f.记录号""").fetchall()
        if feedback:
            engagement=[v2_table("本人体验回顾","日期 主题 回答 希望跟进",feedback,"E40 有效许可、E71 个人自述")]
            support=db.execute("""SELECT f.提出日,f.类别,f.状态,f.结果 FROM E73 f
               JOIN v2_consent c ON c.记录号=f.许可 WHERE c.用途='个人敬业度回顾'
               AND f.提出日 BETWEEN c.开始日 AND c.到期日 ORDER BY f.提出日 DESC""").fetchall()
            if support:engagement.append(v2_table("支持与跟进","提出日 类型 状态 反馈",support,"E73 支持跟进"))
    absent="本批次无有效许可或反馈" if personal else "仅本人可查看"
    style_section=v2_section("性格特点",
        "沟通时偏好"+next((p for key,p,_,_ in styles if key=="沟通"),"未明确") if style else absent,
        "按具体情境展示自述与已确认事例，不能据此判定固定性格。" if style else "工作偏好需本人许可，不能从同事评价推断。",
        style,[])
    engagement_section=v2_section("敬业度",
        f"{len(set(x[0] for x in feedback))} 次本人回顾" if engagement else absent,
        "最近一次希望跟进的主题为"+'、'.join(x[1] for x in feedback if x[0]==feedback[0][0] and x[3]=='是')+"。"
        if engagement and any(x[0]==feedback[0][0] and x[3]=='是' for x in feedback)
        else "最近一次没有提出跟进请求。" if engagement else "匿名调查只展示群体结果。工时和绩效不能说明个人敬业度。",engagement,[])
    return style_section,engagement_section


def v2_person(db, who, personal):
    e=who["员工"]
    def q(sql):
        return db.execute(sql,[e]).fetchall()
    edu=q("SELECT 专业,学历,学位,结果,核验 FROM E12 WHERE 员工=? ORDER BY 结束月 DESC,记录号")
    jobs=q("""SELECT j.名称,d.名称,t.关系,t.起日,t.止日,t.投入份额 FROM E21 t JOIN O21 o ON o.记录号=t.岗位额度
              JOIN O12 j ON j.记录号=o.岗位 JOIN O11 d ON d.记录号=o.部门 WHERE t.员工=? ORDER BY t.起日 DESC""")
    history=q("SELECT 行业,岗位族,开始日,结束日,核验 FROM E14 WHERE 员工=? ORDER BY 开始日 DESC")
    certs=q("SELECT 名称,等级,取得日,截止日,核验 FROM E13 WHERE 员工=? ORDER BY 取得日 DESC")
    titles=[v2_table("岗位与职责","岗位 部门 关系 生效日 止日 份额（%）",jobs,"E21 任职、O21 额度、O12 岗位"),
            v2_table("教育经历","专业 学历 学位 结果 核验",edu,"E12 教育经历")]
    transfers=q("SELECT 生效日,变动,原岗交接 FROM E22 WHERE 员工=? ORDER BY 生效日 DESC,记录号")
    if transfers:titles.append(v2_table("任职变动","生效日 变动 原岗交接",transfers,"E22 变动记录"))
    if history:titles.append(v2_table("集团外经历","行业 岗位族 开始 结束 依据",history,"E14 外部履历"))
    if certs:titles.append(v2_table("资格与证照","名称 等级 取得日 截止日 核验",certs,"E13 资格不代表业务授权"))
    basic=v2_section("基本信息",who["岗位"]+"，"+who["职级"],
        f"{who['首入集团日']} 加入集团，当前核心任务为{who['核心任务']}。"+
        (f"曾有{history[0][0]}行业记录（{history[0][-1]}）。" if history else "尚无已登记的集团外经历。"),
        titles,[["岗位族",who["岗位族"]],["职务",who["职务"]],["开始工作",str(who["参加工作日"])[:7]]])
    parts=q("""SELECT t.名称,a.角色,a.环节,k.名称,a.责任 FROM E24 a JOIN E21 r ON r.记录号=a.任职
       JOIN O31 t ON t.记录号=a.任务 JOIN E31 k ON k.记录号=a.能力
       WHERE r.员工=? ORDER BY a.起日 DESC,a.记录号""")
    actions=q("""SELECT p.发生日,p.动作,p.事实摘要,t.名称 FROM E25 p JOIN E24 f ON p.分工=f.记录号
         JOIN E21 a ON a.记录号=f.任职 JOIN O31 t ON t.记录号=f.任务
         WHERE a.员工=? ORDER BY p.发生日 DESC,p.记录号""")
    training=q("""SELECT k.名称,t.形式,t.状态,t.实践机会,t.到期日 FROM E23 t JOIN E31 k ON t.目标能力=k.记录号
         WHERE t.员工=? ORDER BY t.到期日 DESC""")
    track=v2_records(db,"""SELECT a.能力,k.名称 AS 专长,t.名称 AS 任务,v.核验日,v.难度,v.介入,v.结论,g.结果,a.角色
      FROM E35 v JOIN E24 a ON v.分工=a.记录号 JOIN E21 r ON a.任职=r.记录号
      JOIN O31 t ON t.记录号=a.任务 JOIN E51 g ON v.成果=g.记录号 AND g.任务=t.记录号
      JOIN E31 k ON k.记录号=a.能力 WHERE r.员工=? ORDER BY v.核验日 DESC,v.记录号""",[e])
    ok=[r for r in track if v2_validated(r)]
    growth=next(((r,b) for r in ok for b in track if r['能力']==b['能力'] and r['难度']==b['难度']
                and b['核验日']<r['核验日'] and b['介入'] in ('指导','专家接手')),None)
    if growth:
        latest,prior=growth
        change=f"{latest['专长']}，从{prior['介入']}到独立完成"
        evidence=(f"在「{prior['任务']}」中需要{prior['介入']}。随后「{latest['任务']}」通过验收，"+
            f"{'保留例行复核' if latest['介入']=='例行复核' else '未登记额外介入'}。")
    elif actions:
        change=actions[0][1]+" · "+actions[0][3]
        evidence=f"{actions[0][0]}，{actions[0][2]}。"
    else:
        change,evidence="尚无过程记录","需核实实际承担的环节。"
    timeline=[v2_table("实际处理过程","发生日 动作 可核实事实 任务",actions,"E25 按事项和日期核对介入"),
              v2_table("分工与角色","任务 角色 环节 能力 实际责任",parts,"E24 任务分工")]
    if growth:
        timeline.insert(0,v2_table("两次同难度任务对照","核验日 任务 难度 他人介入 本人表现 验收结果",
            [(r['核验日'],r['任务'],r['难度'],r['介入'],r['结论'],r['结果']) for r in (prior,latest)],
            "E24、E35、E51 同一项能力的两次验证"))
        process=q("""SELECT t.名称,p.发生日,v.姓名,p.动作,p.事实摘要 FROM E25 p JOIN E24 f ON f.记录号=p.分工
            JOIN E21 a ON a.记录号=f.任职 JOIN v2_roster v ON v.员工=a.员工 JOIN O31 t ON t.记录号=f.任务
            WHERE (f.任务,p.事项号) IN (SELECT b.任务,x.事项号 FROM E25 x JOIN E24 b ON b.记录号=x.分工
            JOIN E21 n ON n.记录号=b.任职 WHERE n.员工=?) ORDER BY p.事项号,p.发生日,p.记录号""")
        timeline.insert(1,v2_table("同一事项的处理分工","任务 发生日 处理人 动作 可核实事实",process,"E25 同任务、同事项，区分接手与例行复核"))
    if training:timeline.append(v2_table("培养与实践","能力 形式 状态 实践机会 到期日",training,"E23 培养实践"))
    experience=v2_section("关键历练",change,evidence,timeline,[["任务分工",len(parts)],["过程记录",len(actions)],["培养安排",len(training)]])
    claims=q("""SELECT k.名称,l.自评,l.使用月数,l.最近使用月,l.应用场景 FROM E32 l JOIN E31 k ON k.记录号=l.能力
                WHERE l.员工=? ORDER BY l.记录号""")
    reviews=q("""SELECT k.名称,r.方法,r.结果,r.评定日 FROM E33 r JOIN E31 k ON k.记录号=r.能力
                 WHERE r.员工=? ORDER BY r.评定日 DESC""")
    groups=q("""SELECT r.轮次,k.名称,r.来源组,r.反馈人数,r.组均值,r.核准摘要 FROM E34 r JOIN E31 k ON k.记录号=r.能力
                WHERE r.员工=? AND (r.来源组='上级' OR r.反馈人数>=3) ORDER BY r.记录号""")
    licenses=q("""SELECT k.名称,a.权限,o.名称,a.状态,a.到期日 FROM E36 a JOIN E31 k ON k.记录号=a.能力
                  JOIN O11 o ON o.记录号=a.范围 WHERE a.员工=? ORDER BY a.生效日 DESC""")
    hidden=sorted({row['专长'] for row in ok}-{x[0] for x in claims})
    verified=[(x['核验日'],x['专长'],x['难度'],x['介入'],x['结论'],x['结果']) for x in track]
    skillhead=("、".join(hidden)+" 有实践验证，尚未自报" if hidden else
               f"{ok[0]['专长']}有 {sum(r['能力']==ok[0]['能力'] for r in ok)} 次独立验证" if ok else "尚无独立完成的验证记录")
    skillinfo=f"{len(claims)} 项自报，{len(reviews)} 项专业评审。"
    if ok:skillinfo+=f"最近通过「{ok[0]['任务']}」的{ok[0]['难度']}任务验证。"
    elif track:skillinfo+=f"最近验证为{track[0]['结论']}，需结合当时的分工和支持条件复核。"
    skillinfo+=f"有 {len(licenses)} 条授权记录，适用范围需逐项核对。" if licenses else "未见业务授权记录，调度前应核对准入条件。"
    skills=v2_section("能力素质",skillhead,skillinfo,[
        v2_table("履职验证","日期 能力 难度 他人介入 本人表现 成果验收",verified,"E24、E35、E51 同任务验证"),
        v2_table("本人申报","能力 自评 月数 最近使用 应用场景",claims,"E31 能力词目、E32 本人登记"),
        v2_table("专业评审","能力 方法 结果 评定日",reviews,"E33 专业测评"),
        v2_table("360 评价","轮次 能力 来源 人数 组均值 行为反馈",groups,"E34 同事与下级各至少 3 人，满分 5 分"),
        v2_table("授权边界","能力 权限 范围 状态 截止日",licenses,"E36 业务授权")],
        [["本人申报",len(claims)],["独立验证",len(ok)],["授权记录",len(licenses)]])
    contributions=q("""SELECT g.验收日,g.成果名称,c.贡献,c.具体贡献,g.结果,
            (SELECT count(DISTINCT 采用方) FROM E55 WHERE 成果=g.记录号 AND 状态='持续使用'),g.记录号
            FROM E52 c JOIN E24 f ON c.分工=f.记录号 JOIN E21 a ON f.任职=a.记录号
            JOIN E51 g ON g.记录号=c.成果 AND g.任务=f.任务 WHERE a.员工=? AND c.确认<>'待核'
            ORDER BY g.验收日 DESC,g.记录号""")
    annual=q("SELECT 年度,等级,发布日,适用标准 FROM E53 WHERE 员工=? ORDER BY 1 DESC")
    awards=q("SELECT 名称,层级,角色,获得日 FROM E54 WHERE 员工=? ORDER BY 获得日 DESC")
    accepted={r[-1] for r in contributions if r[4]=='通过'}
    reused={r[-1] for r in contributions if r[5] and r[-1] in accepted}
    output_tables=[v2_table("已确认的贡献","验收日 成果 贡献类型 本人工作 验收 复用部门",
                            [r[:-1] for r in contributions],"E51、E52、E55 按成果号去重"),
                   v2_table("年度考核","年度 结果 发布日 口径",annual,"E53 已发布结果")]
    if awards:output_tables.append(v2_table("荣誉与创新","名称 层级 角色 获得日",awards,"E54 荣誉创新"))
    results=v2_section("成就信息",f"参与 {len(accepted)} 项通过验收的成果"+(f"，其中 {len(reused)} 项被复用" if reused else ""),
         contributions[0][3]+"。" if contributions else "尚无已确认贡献，不能从项目署名推定。",output_tables,
         [["通过验收",len(accepted)],["持续复用",len(reused)],["荣誉记录",len(awards)]])
    style,feedback=v2_personal(db,personal)
    effort=v2_hours(db,False)
    focus=1 if growth or any(x[1]=="接手" for x in actions) else 2 if hidden or not reused else 4
    sections=[basic,experience,skills,style,results,effort,feedback]
    return dict(title=who["姓名"],subtitle=who["单位"]+" / "+who["部门"]+" / "+who["岗位"],
                headline=sections[focus]["heading"],detail=sections[focus]["detail"],personal=personal,
                metrics=[["首入集团",str(who["首入集团日"])[:7]],["任务分工",len(parts)],
                         ["独立验证",len(ok)],["验收成果",len(accepted)]],sections=sections,focus=focus)
