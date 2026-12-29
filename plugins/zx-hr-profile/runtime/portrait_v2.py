"""Read-only projections for approved simulations and the local head-office roster."""
from collections import defaultdict as V2Groups
from pathlib import Path as V2Path
import hashlib as v2_hash

V2_SHA = "1da6f1d1ea062ce8dc3947d6f663337857d4f6876cadd7fb136f2e82e49ee7fe"
V2_MONTHLY_SHA = "dc3251a4ac46c53082b944761cb57ace1c17c17216716f426f9c06ee9875845d"
V2_PLAN_SHA = "bbcd3128baa76876538a6cc8795ca7952e1fbb88f51e339a94fe68269e0fbe93"
V2_EXCHANGE_SHA = "6afb36823f03c7921d0f060f0cee5aa86e9b7dcb42517efd82c3a44c97db75cd"
V2_BOARD_SHA = "00e8ea128e21159cac813b9c0386ed2f9f87d6fb8f8785a53a40c9f7123c68bb"
V2_DATE = "2026-11-30"
V2_VERSION = "V2.1-20261130"
V2_BOOK_SHA = "a231078f3b91bc5bb38b34405f5daf76ff1a81a25f909c291aaa1d4fcaffac0f"
V2_FOCUS_SHA = "9d51800983a440345caafc0808aa2d200d7d49dd14ac3066afa19e8c0fcc7512"
V2_ANNUAL_SHA = "74e6acd5de0b2774c72ea7b7de80cdd1d2576a15b15b5239e848cb2394450276"
V2_GRADE_SHA = "ce7cb0ef1b48eb1ed2482dfbee6f53798c47074add7daec4758cd83565b5ef25"
V2_PRODUCT_SHA = "79464dda8c9ab20aa9c7c30b6e8c4821d45ef34f8b837194aefe9b2d4d6458eb"
V2_GRADED_SOURCES = (V2_GRADE_SHA, V2_PRODUCT_SHA)
V2_GRADED_REVISIONS = tuple(sha[:32] for sha in V2_GRADED_SOURCES)
V2_DEMO_FILE = "hr-personality-demo.duckdb"
V2_TRAIT_FILE = "hr-personality-report.duckdb"
V2_TRAIT_SHA = "9c53ab59819ad9e8020607095d98548e4d8d58c87f52750afb0019fedae5f1b6"
V2_DEMO_SHA = "e2f31eaf286f20403fccfbcb985a5e9a4643d48b3628491d37d1b6dfc48d0038"
V2_DIRECTORY_SHA = "c05cb4a729db53ff71f1926ccf3f36be87e1f3d35b5eba90e75c23f01f93884c"
V2_SKILLS_SHA = "c8ecbf9eaac7a576c220f23af22c32a825d681286a9f0cf9e82b80540c916db4"
V2_CLEAN_BOOK_SHA = "f9de9fc36c0a6b1bcee4be806648d71287cfb8f6ceb9fcba980182c9165bd910"


def v2_approved_revision(file, *, allow_roster=True):
    """Identify the approved file even when two releases use the same tables."""
    with V2Path(file).open("rb") as stream:
        digest=v2_hash.file_digest(stream,"sha256").hexdigest()
    if digest in (V2_BOOK_SHA, V2_FOCUS_SHA, V2_CLEAN_BOOK_SHA, V2_ANNUAL_SHA, V2_SKILLS_SHA, V2_DIRECTORY_SHA, *V2_GRADED_SOURCES):
        return digest[:32] if allow_roster else None
    if digest in (V2_SHA, V2_MONTHLY_SHA, V2_PLAN_SHA, V2_EXCHANGE_SHA, V2_BOARD_SHA):
        return digest[:32]
    return None


def v2_approved(file, *, allow_roster=True):
    return v2_approved_revision(file, allow_roster=allow_roster) is not None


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


def v2_demo_measurement(file, revision, employee, *, traits=False):
    """Read one authorized synthetic record. The supplement is optional and local only."""
    if revision not in V2_GRADED_REVISIONS:
        return None
    import duckdb
    source = V2Path(file).with_name(V2_TRAIT_FILE if traits else V2_DEMO_FILE)
    try:
        if source.is_symlink() or not source.is_file() or V2Path(str(source)+'.wal').exists():
            return None
        with source.open('rb') as stream:
            if v2_hash.file_digest(stream, 'sha256').hexdigest() != (V2_TRAIT_SHA if traits else V2_DEMO_SHA):
                return None
        config = {'enable_external_access': False, 'autoinstall_known_extensions': False,
                  'autoload_known_extensions': False, 'threads': 1}
        with duckdb.connect(str(source), read_only=True, config=config) as demo:
            if traits:
                report = demo.execute("""SELECT 测评日,版本,'性格测评',指标,得分,等级,释义
                    FROM E45 WHERE 员工=? AND 发布状态='演示可见' AND 版本='WORK10-D1'
                    AND 测评日<=DATE '2026-12-28' ORDER BY 顺序 LIMIT 11""",[employee]).fetchall()
                if len(report) != 10 or len({i[3] for i in report}) != 10:
                    return None
                return v2_table('性格测评','测评日 版本 来源 指标 得分 等级 释义',report,
                                'E45 · 个性特质。按报告原有等级展示。')
            rows = demo.execute("""SELECT 测评日,版本,来源,外向性,宜人性,尽责性,情绪稳定性,开放性
                FROM E44 WHERE 员工=? AND 发布状态='演示可见' AND 来源='模拟自评'
                AND 版本='BF5-D1' AND 测评日<=DATE '2026-12-28' LIMIT 2""", [employee]).fetchall()
    except (OSError, duckdb.Error):
        return None
    if len(rows) != 1 or any(n is None or not 1 <= n <= 5 for n in rows[0][3:]):
        return None
    return v2_table('五因素性格测评', '测评日 版本 来源 外向性 宜人性 尽责性 情绪稳定性 开放性',
                    [(*row[:2], '性格测评', *row[3:]) for row in rows],
                    'E44 · 五因素性格测评，1 至 5 分。未进行常模换算。')


def v2_demo_factors(file, revision, employee):
    return v2_demo_measurement(file, revision, employee)


V2_TALENT_FILE = "hr-talent-review.duckdb"
V2_TALENT_SHA = "0514626c5959adc1271da1e4aa1f58ddb49724d73a828d87b4996403b678d1e5"


def v2_talent_review(file, employee, year, as_of):
    """Optional individual calibration. Never estimate potential from other employee data."""
    import duckdb
    source = V2Path(file).with_name(V2_TALENT_FILE)
    try:
        if source.is_symlink() or not source.is_file() or V2Path(str(source)+'.wal').exists():
            return None
        with source.open('rb') as stream:
            if v2_hash.file_digest(stream, 'sha256').hexdigest() != V2_TALENT_SHA:
                return None
        cfg = dict(enable_external_access=False, autoinstall_known_extensions=False,
                   autoload_known_extensions=False, threads=1)
        with duckdb.connect(str(source), read_only=True, config=cfg) as db:
            rows = db.execute("""SELECT 盘点日,发展潜力,培养意见 FROM E56
                WHERE 员工=? AND 年度=? AND 发布范围='合成演示' AND 盘点日<=? LIMIT 2""",
                [employee,year,as_of]).fetchall()
    except (OSError, duckdb.Error):
        return None
    if len(rows) != 1 or rows[0][1] not in ('低','中','高'):
        return None
    day, potential, note = rows[0]
    return dict(year=year, date=day.isoformat(), potential=potential, note=note)


def v2_performance_reference(db, file, employee, as_of):
    """Use one completed review year and one scheme for both current-roster cohorts."""
    year = db.execute("""SELECT max(e.年度) FROM E53 e JOIN v2_reference r USING(员工)
        WHERE e.发布日<=? AND e.年度<? AND e.适用标准='年度考核V1'""",
        [as_of, int(as_of[:4])]).fetchone()[0]
    if not year:
        return None
    levels = ('优秀','良好','合格','待改进')
    rows = db.execute("""SELECT r.本部门, min(e.等级), r.员工=? FROM E53 e
        JOIN v2_reference r USING(员工) WHERE e.年度=? AND e.发布日<=?
        GROUP BY r.员工,r.本部门 HAVING count(DISTINCT e.等级)=1
        AND bool_and(e.适用标准='年度考核V1')""", [employee, year, as_of]).fetchall()

    def summarize(local):
        values = [grade for team,grade,_ in rows if (team or not local) and grade in levels]
        return dict(count=len(values), grades=[values.count(g) for g in levels] if len(values)>=5 else None)

    eligible = any(own and grade in levels for _,grade,own in rows)
    return dict(year=year, team=summarize(True), company=summarize(False),
                review=v2_talent_review(file,employee,year,as_of) if eligible else None)


V2_FILE_DEMO = "hr-employee-file.duckdb"
V2_FILE_SHA = "2da1f1c01720f29f82d16f9f770e20b79f33a4b01704abc5d8cb5ac268051b39"


def v2_demo_file(file, employee, revision):
    """Supplement synthetic employee records only. Never join a name or a photograph."""
    import duckdb
    if revision != V2_GRADE_SHA[:32]:
        return {}
    source = V2Path(file).with_name(V2_FILE_DEMO)
    try:
        if source.is_symlink() or not source.is_file() or V2Path(str(source)+'.wal').exists():
            return {}
        with source.open('rb') as stream:
            if v2_hash.file_digest(stream, 'sha256').hexdigest() != V2_FILE_SHA:
                return {}
        cfg = dict(enable_external_access=False, autoinstall_known_extensions=False,
                   autoload_known_extensions=False, threads=1)
        with duckdb.connect(str(source), read_only=True, config=cfg) as extra:
            rows = extra.execute("SELECT 籍贯,民族,政治面貌,n FROM (SELECT *, row_number() OVER(ORDER BY 员工) AS n FROM E15) WHERE 员工=? LIMIT 2",[employee]).fetchall()
            if len(rows)!=1:
                return {}
            jobs = extra.execute("SELECT 开始日,单位,职位 FROM E16 WHERE 员工=?",[employee]).fetchall()
    except (OSError, duckdb.Error):
        return {}
    origin, ethnicity, affiliation, number = rows[0]
    # One synthetic studio portrait per record in this exact signed-off demo file.
    portraits = (12, 13, 1, 0, 3, 2, 5, 7, 15, 8, 16, 18, 4, 22, 20, 11, 9, 23, 21, 17, 6, 14, 19, 10)
    return dict(origin=origin,ethnicity=ethnicity,affiliation=affiliation,portrait=portraits[number-1],
                employers={day.isoformat():(company,role) for day,company,role in jobs})


def v2_employee_file(db, file, employee, as_of, revision):
    # The employee is already scoped and the separate personnel book is excluded.
    head = db.execute("""SELECT e.出生年月,e.性别,e.首入集团日,e.用工形式,e.在册状态
        FROM E11 e JOIN v2_reference r ON e.记录号=r.员工 WHERE r.员工=?""",[employee]).fetchone()
    if not head:
        return None
    posts = db.execute("""SELECT a.起日,a.止日,d.名称,j.名称,a.职务,a.职级,a.关系,t.变动
        FROM E21 a JOIN O21 z ON z.记录号=a.岗位额度 JOIN O11 d ON d.记录号=z.部门
        JOIN O12 j ON j.记录号=z.岗位
        LEFT JOIN E22 t ON t.新任职=a.记录号 AND t.员工=a.员工 AND t.生效日<=?
        WHERE a.员工=? AND a.起日<=? ORDER BY a.起日,a.记录号""",[as_of,employee,as_of]).fetchall()
    study = db.execute("""SELECT 入学月,结束月,学校,专业,学历,学位,学习方式,结果 FROM E12
        WHERE 员工=? AND 入学月<=? ORDER BY 入学月""",[employee,as_of[:7]]).fetchall()
    return dict(birth=head[0],gender=head[1],joined=head[2],employment=head[3],status=head[4],
                study=study,posts=posts,**v2_demo_file(file,employee,revision))


V2_CARD_DEMO = "hr-employee-review.duckdb"
V2_CARD_SHA = "99261a95f849de96053ac3dde952e7d226ac4714460efb3bd3131737a705e6a8"
V2_DETAIL_FILE = "hr-assessment-detail.duckdb"
V2_DETAIL_SHA = "9d64de1323a4288e455651077a3922146e985c6c769afad4e80e885ac31685e1"


def v2_review_rows(file, name, sha, sql, args):
    """Only approved, closed demo files. Never expose peer rows to the client."""
    import duckdb
    source = V2Path(file).with_name(name)
    try:
        if source.is_symlink() or not source.is_file() or V2Path(str(source)+'.wal').exists():
            return []
        with source.open('rb') as stream:
            if v2_hash.file_digest(stream, 'sha256').hexdigest() != sha:
                return []
        config = dict(enable_external_access=False, autoinstall_known_extensions=False,
                      autoload_known_extensions=False, threads=1)
        with duckdb.connect(str(source), read_only=True, config=config) as db:
            return db.execute(sql,args).fetchall()
    except (OSError, duckdb.Error):
        return []


def v2_employee_cards(db, file, employee, as_of, revision, context, has_report):
    """Match assessment form, feedback cycle and attendance window separately."""
    peers = [r[0] for r in db.execute("SELECT 员工 FROM v2_reference WHERE 本部门").fetchall()]
    if employee not in peers:
        return {}
    def rank(values):
        if employee not in values or len(values)<5:
            return None
        own = values[employee]
        return dict(count=len(values),position=1+sum(v>own for v in values.values()),
                    tied=sum(v==own for v in values.values())>1)

    result = {}
    work = context['work']
    if has_report:
        values = v2_review_rows(file,V2_TRAIT_FILE,V2_TRAIT_SHA,"""SELECT 员工,avg(得分)
            FROM E45 WHERE 员工 IN (SELECT unnest(?)) AND 发布状态='演示可见'
            AND 版本='WORK10-D1' AND 测评日<=? GROUP BY 员工
            HAVING count(*)=10 AND count(distinct 指标)=10 AND min(得分)>=1 AND max(得分)<=9""",
            [peers,as_of])
        result['traits'] = rank(dict(values))
    if revision==V2_GRADE_SHA[:32]:
        more = v2_review_rows(file,V2_CARD_DEMO,V2_CARD_SHA,"""SELECT e.综合分,e.岗位工作能力,
            e.工作价值观,l.开始月,l.结束月,l.已休年假 FROM E46 e LEFT JOIN E67 l USING(员工)
            WHERE e.员工=? LIMIT 2""",[employee])
        if len(more)==1:
            overall, skills, preferences, start, end, leave = more[0]
            if has_report and len(skills)==4 and len(preferences)==6:
                result['report']=dict(overall=overall,aptitude=skills,values=preferences)
                # Optional, synthetic and scoped to this employee. Never substitute a peer's data.
                full = v2_review_rows(file,V2_DETAIL_FILE,V2_DETAIL_SHA,
                                      "SELECT 报告 FROM E47 WHERE 员工=? LIMIT 2",[employee])
                if len(full)==1:
                    import json
                    result['report']['detail']=json.loads(full[0][0])
            if work and start==work['start'] and end==work['end'] and 0<=leave<=work['leave']:
                result['vacation']=leave
    if work:
        start,end=work['start'],work['end']
        periods=int(end[5:])-int(start[5:])+1
        hours=db.execute("""SELECT a.员工,round(sum(a.核实工作小时)*100.0/
                 nullif(sum(a.应出勤小时-a.休假小时),0),1) rate
            FROM E61 a JOIN O41 s ON s.记录号=a.标准 AND s.月份=a.月份
            WHERE a.员工 IN (SELECT unnest(?)) AND a.月份 BETWEEN ? AND ? AND a.状态='已核'
              AND s.确认='已核' AND s.日标准小时>0 AND a.应出勤小时>=a.休假小时 AND a.核实工作小时>=0
            GROUP BY a.员工 HAVING count(*)=? AND count(distinct a.月份)=? AND rate IS NOT NULL""",
            [peers,start,end,periods,periods]).fetchall()
        scores=dict(hours)
        if work['rate'] is not None and employee in scores:
            scores[employee]=work['rate']
            result['load']=rank(scores)
        checkouts=db.execute("""SELECT d.日期,max(d.末次离岗) FROM E64 d JOIN E61 a ON d.出勤=a.记录号
            WHERE a.员工=? AND a.月份 BETWEEN ? AND ? AND d.日期<=? AND a.状态='已核'
            AND d.类型='现场' AND regexp_full_match(d.末次离岗,'([01][0-9]|2[0-3]):[0-5][0-9]')
            GROUP BY d.日期""",[employee,start,end,as_of]).fetchall()
        if checkouts:
            total=sum(int(t[:2])*60+int(t[3:]) for _,t in checkouts)
            h,m=divmod(round(total/len(checkouts)),60)
            result.update(checkout=f"{h:02d}:{m:02d}", days=len(checkouts))
    if context['cycle']:
        # Supervisors are counted once, separately from peer and direct-report groups.
        feedback=db.execute("""SELECT k.员工,n.名称,k.来源组,k.反馈人数,k.组均值
            FROM E34 k JOIN E31 n ON n.记录号=k.能力
            WHERE k.员工 IN (SELECT unnest(?)) AND k.轮次=? AND k.评价日<=?
            AND n.名称 IN ('责任落实','沟通表达','协作推进') AND k.组均值 BETWEEN 1 AND 5
            AND ((k.来源组='上级' AND k.反馈人数>=1) OR
                 (k.来源组 IN ('同事','下级') AND k.反馈人数>=3))""",[peers,context['cycle'],as_of]).fetchall()
        grouped=V2Groups(list)
        for eid,name,source,n,value in feedback:
            grouped[eid].append((name,source,n,float(value)))
        scores={}
        for eid,rows in grouped.items():
            others=[r for r in rows if r[1]!='上级']
            managers=[r for r in rows if r[1]=='上级']
            if len(set((r[0],r[1]) for r in rows))!=len(rows):
                continue
            if len(managers)!=3 or len(set(r[0] for r in others))!=3:
                continue
            lead=round(sum(r[3] for r in managers)/3,2)
            peer=round(sum(r[2]*r[3] for r in others)/sum(r[2] for r in others),2)
            scores[eid]=round((lead+peer)/2+1e-9,2)
            if eid==employee:
                result['engagement']=dict(peer=peer,leader=lead,score=scores[eid])
        if employee in scores:
            result['engagement']['rank']=rank(scores)
    return result


def v2_leader_employee(db, file, profile, employee, as_of, revision):
    """Project people, not individual tickets, process narratives or deliverable labels."""
    context = profile['employeeContext']
    perf = v2_performance_reference(db, file, employee, as_of)
    context['performance'] = perf
    context['file'] = v2_employee_file(db, file, employee, as_of, revision)
    basic, career, skill, style, result, effort, pulse = profile['sections']
    context['cards'] = v2_employee_cards(db,file,employee,as_of,revision,context,
                                        any(t['title']=='性格测评' for t in style['tables']))

    def visible(section, names):
        return [t for t in section['tables'] if t['title'] in names]

    def without(table, hidden):
        indices = [i for i,c in enumerate(table['columns']) if c not in hidden]
        return v2_table(table['title'], ' '.join(table['columns'][i] for i in indices),
                        ([r['values'][i] for i in indices] for r in table['rows']), table['source'])

    basic['tables'] = visible(basic, ('岗位与专业方向','岗位与职责','教育经历','任职变动','资格与证照','集团外经历','入职前工作经历'))
    basic['tables'] = [without(t, ('职责',)) if t['title']=='入职前工作经历' else t for t in basic['tables']]
    roles = visible(basic, ('岗位与职责',))
    history = [(v[3],v[4],v[1],v[0]) for t in roles for row in t['rows']
               if (v:=row['values'])[2]=='主岗']
    direction = next((row['values'][3] for t in visible(basic, ('岗位与专业方向',))
                      for row in t['rows']), basic['heading'])
    basic.update(detail='专业方向为'+direction+'。')
    profile['sections'][1] = v2_section('关键历练',direction,'主要任职与专业经历',
        [v2_table('任职历程','起始日 结束日 部门 岗位',history,'E21 · 主要任职')]
        + [without(t, ('员工','现部门','轮岗前技能','轮岗后技能','返岗后技能','现岗位'))
           for t in visible(career, ('轮岗经历',))], [])
    # Only retain the registered skill, level, dates and origin. Scenario fields may contain ticket text.
    skill['tables'] = [without(t, ('应用场景','实践说明')) for t in visible(skill, ('本人申报','技能来源','360 评价'))]
    # The legacy import attributed a modern technique to earlier employment.
    for t in visible(skill, ('本人申报','技能来源')):
        t['rows'] = [r for r in t['rows'] if r['values'][2] != 'RAG知识库构建'
                     or str(r['values'][4 if t['title']=='技能来源' else 5])[:4] >= '2020']
    shown = {r['values'][2] for t in visible(skill, ('本人申报',)) for r in t['rows']}
    context['skills'] = [s for s in context['skills'] if s['name'] in shown]
    skill.update(heading='本人登记技能', detail='按登记的熟练程度展示。', metrics=[], bars=[])
    style['tables'] = [t for t in style['tables'] if t['title'] != '协作事例与建议']
    result['tables'] = visible(result, ('年度考核','荣誉与创新'))
    result.update(heading='年度绩效与人才盘点', detail='按年度区分任职阶段。', metrics=[], bars=[])
    effort.update(heading='工作饱和度、休假与出差', detail='按同一考勤周期统计。',metrics=[],bars=[])
    pulse['tables'] = [without(t, ('跟进事项',)) for t in pulse['tables']]
    profile.update(headline=direction, detail=basic['detail'], focus=0,
                   metrics=[m for m in profile['metrics'] if m[0]=='首入集团'])


def v2_employee_context(db, who, as_of):
    """Return the subject's history and non-identifying, same-company summaries."""
    from datetime import date, timedelta

    employee, department = who['员工'], who['部门号']
    end = date.fromisoformat(as_of)
    db.execute("""CREATE TEMP TABLE v2_reference AS
        SELECT v.员工,v.部门号=? AS 本部门 FROM v2_roster v
        ANTI JOIN R01 r ON v.员工=r.员工 WHERE v.单位号=?
        QUALIFY count(*) OVER (PARTITION BY v.员工)=1""", [department,who['单位号']])
    if not db.execute("SELECT 1 FROM v2_reference WHERE 员工=?", [employee]).fetchone():
        return None
    education = db.execute("""SELECT 入学月,结束月,学校,专业,学历,学位 FROM E12
        WHERE 员工=? AND 入学月<=? ORDER BY 入学月""", [employee,as_of[:7]]).fetchall()
    external = db.execute("""SELECT 开始日,结束日,行业,岗位族 FROM E14
        WHERE 员工=? AND 开始日<=? AND 核验 IN ('已核','本人陈述') ORDER BY 开始日""", [employee,end]).fetchall()

    def summarize(values, ordinal=False):
        count = len(values)
        value = None
        if count >= 5:
            values.sort()
            low, high = values[(count-1)//2], values[count//2]
            if ordinal:
                labels = ('了解','熟悉','熟练','精通')
                value = labels[low] if low == high else labels[low]+'至'+labels[high]
            else:
                value = round((low+high)/2, 2)
        return dict(count=count, value=value)

    def references(data, ordinal=False):
        return [dict(name=name, team=summarize([v for local,v in rows if local], ordinal),
                     company=summarize([v for _,v in rows], ordinal)) for name,rows in sorted(data.items())]

    skills = V2Groups(list)
    for name, local, grade in db.execute("""
        SELECT n.名称,r.本部门,any_value(s.自评) FROM E32 s JOIN v2_reference r USING(员工)
        JOIN E31 n ON n.记录号=s.能力 WHERE s.申报日<=?
        AND (n.名称<>'RAG知识库构建' OR s.最近使用月>='2020-01')
        AND s.能力 IN (SELECT 能力 FROM E32 WHERE 员工=? AND 申报日<=?)
        GROUP BY n.名称,r.员工,r.本部门 HAVING count(*)=1""",[end,employee,end]).fetchall():
        if grade in ('了解','熟悉','熟练','精通'):
            skills[name].append((local,('了解','熟悉','熟练','精通').index(grade)))
    ratings = V2Groups(list)
    rounds = db.execute("""SELECT DISTINCT 轮次 FROM E34 WHERE 员工=? AND 来源组='同事'
        AND 反馈人数>=3 AND 评价日<=?""",[employee,end]).fetchall()
    cycle = rounds[0][0] if len(rounds)==1 else None
    if cycle:
        for name,local,score in db.execute("""
            SELECT n.名称,r.本部门,any_value(k.组均值) FROM E34 k JOIN v2_reference r USING(员工)
            JOIN E31 n ON n.记录号=k.能力 WHERE k.轮次=? AND k.评价日<=?
            AND k.来源组='同事' AND k.反馈人数>=3 AND k.组均值 BETWEEN 1 AND 5
            GROUP BY r.员工,r.本部门,n.名称 HAVING count(*)=1""",[cycle,end]).fetchall():
            ratings[name].append((local,float(score)))

    # Compare only complete, matching months. Leave is in workdays, travel in calendar days.
    months = db.execute("""SELECT a.月份,a.应出勤小时,a.休假小时,a.核实工作小时,s.日标准小时
        FROM E61 a JOIN O41 s ON a.标准=s.记录号 AND a.月份=s.月份
        WHERE a.员工=? AND a.状态='已核' AND s.确认='已核' AND s.日标准小时>0
        AND a.月份 BETWEEN ? AND ? AND a.应出勤小时>=a.休假小时 AND a.休假小时>=0
        ORDER BY a.月份""",[employee,as_of[:4]+'-01',as_of[:7]]).fetchall()
    work = None
    if months:
        first = date.fromisoformat(months[0][0]+'-01')
        last = date.fromisoformat(months[-1][0]+'-01')
        last = min(end, (last.replace(day=28)+timedelta(days=4)).replace(day=1)-timedelta(days=1))
        covered = {m[0] for m in months}
        if len(months)==len(covered)==last.month-first.month+1:
            days = set()
            trips = db.execute("""SELECT 起日,止日 FROM E63 WHERE 员工=? AND 起日<=? AND 止日>=?
                AND 止日>=起日 AND 结果<>'取消'""",[employee,last,first]).fetchall()
            for start,stop in trips:
                start,stop=max(first,start),min(last,stop)
                days.update(start+timedelta(days=i) for i in range((stop-start).days+1))
            base = sum(m[1]-m[2] for m in months)
            total = sum(m[3] for m in months)
            work = dict(start=months[0][0], end=months[-1][0], trips=len(trips), days=len(days),
                        leave=float(round(sum(m[2]/m[4] for m in months),2)),
                        rate=float(round(100*total/base,1)) if base>0 else None)
    # Compare each month's individual ratios. A change in the visible cohort
    # must never disclose a peer's attendance or convert a missing month to zero.
    history = []
    if work:
        rates = V2Groups(list)
        for month,local,rate in db.execute("""
            SELECT a.月份,r.本部门,100*sum(a.核实工作小时)/nullif(sum(a.应出勤小时-a.休假小时),0)
            FROM E61 a JOIN O41 s ON a.标准=s.记录号 AND a.月份=s.月份
            JOIN v2_reference r USING (员工)
            WHERE a.月份 BETWEEN ? AND ? AND a.状态='已核' AND s.确认='已核'
              AND s.日标准小时>0 AND a.应出勤小时>a.休假小时 AND a.休假小时>=0 AND a.核实工作小时>=0
            GROUP BY a.月份,r.本部门,a.员工 HAVING count(*)=1""",[work['start'],work['end']]).fetchall():
            rates[month].append((local,float(rate)))
        for month,_,leave,_,standard in months:
            sample = rates[month]
            history.append(dict(month=month, leave=float(round(leave/standard,2)),
                                days=sum(day.strftime('%Y-%m')==month for day in days),
                                team=summarize([v for local,v in sample if local]),
                                company=summarize([v for _,v in sample])))
    return dict(education=education, external=external, started=who['参加工作日'],
                skills=references(skills,True), ratings=references(ratings), cycle=cycle, work=work,
                history=history)


def v2_product_workload_demo(db):
    """Shape the approved sample only. Keep attendance and allocated hours in balance."""
    db.execute("""CREATE TEMP TABLE product_load_delta AS
        WITH targets AS (
            SELECT unnest(range(1,12)) mon,
                   unnest([21,18,22,21,22,17,23,5.2,20,23,26.5]) overtime_pct
        ), base AS (
            SELECT e.记录号 id,e.月份 m,e.批准加班小时 ot,e.应出勤小时-e.休假小时 available,
                   row_number() OVER (PARTITION BY e.月份 ORDER BY e.批准加班小时,e.记录号) seq,
                   overtime_pct
            FROM E61 e JOIN O41 o ON o.记录号=e.标准 AND o.月份=e.月份
            JOIN targets ON mon=cast(right(e.月份,2) AS INT)
            WHERE o.部门='O11-0000027' AND e.月份 BETWEEN '2026-01' AND '2026-11'
              AND e.状态='已核' AND o.确认='已核' AND e.应出勤小时>e.休假小时
        ), distribution AS (
            SELECT *, CASE WHEN seq<=4 THEN 0 ELSE available END weight,
                   sum(available*overtime_pct/100-ot) OVER (PARTITION BY m) budget
            FROM base
        )
        SELECT id,cast(round(2*weight*budget/nullif(sum(weight) OVER (PARTITION BY m),0))/2 AS DECIMAL(12,2)) extra
        FROM distribution""")
    db.execute("""CREATE TEMP TABLE E61 AS
        SELECT e.* REPLACE (cast(e.核实工作小时+coalesce(d.extra,0) AS DECIMAL(12,2)) AS 核实工作小时,
                          cast(e.批准加班小时+coalesce(d.extra,0) AS DECIMAL(12,2)) AS 批准加班小时)
        FROM main.E61 e LEFT JOIN product_load_delta d ON d.id=e.记录号""")
    # Cumulative rounding keeps the allocations exact, even for split assignments.
    db.execute("""CREATE TEMP TABLE E62 AS
        WITH parts AS (
            SELECT a.记录号 id, a.出勤 attendance,
                   round(2*d.extra*sum(a.占用小时) OVER (PARTITION BY a.出勤 ORDER BY a.记录号)
                        /nullif(sum(a.占用小时) OVER (PARTITION BY a.出勤),0))/2 total
            FROM main.E62 a JOIN product_load_delta d ON a.出勤=d.id
        ), changes AS (
            SELECT id,total-lag(total,1,0) OVER (PARTITION BY attendance ORDER BY id) extra FROM parts
        )
        SELECT a.* REPLACE (cast(a.占用小时+coalesce(d.extra,0) AS DECIMAL(12,2)) AS 占用小时)
        FROM main.E62 a LEFT JOIN changes d ON d.id=a.记录号""")


def v2_read(db, body, *, allow_roster=True):
    photos=body.get("op")=="rosterPhotos"
    if not photos and (body.get("op") is not None or body.get("tags")
            or set(body)-{"path","tags","employee"}):
        raise ValueError("Unsupported V2 operation")
    scope_path = body.get("path", [])
    identity = body.get("employee")
    file=db.execute("SELECT path FROM duckdb_databases() WHERE database_name=current_database()").fetchone()[0]
    revision=v2_approved_revision(file, allow_roster=allow_roster) if file else None
    if not revision:
        raise ValueError("Unapproved local payload")
    tables = {r[0] for r in db.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='main' AND table_name IN ('O14','O18','O26','O27','O28','O29','O30','R01','E37','E32','E61','O22','E31','E23','E33','E62','E63','E64','E65','O41','O43','O19','O31')").fetchall()}
    book="R01" in tables
    monthly, planned = 'O14' in tables, 'O18' in tables
    exchange = 'O26' in tables
    annual = 'O29' in tables
    out = dict(edition="local" if book else "simulation", version=V2_VERSION, date=V2_DATE, model="2.0",
               revision=revision, path=scope_path, tags=[], file="hr-data.duckdb")
    if annual:
        out.update(date="2026-12-28",version="V2.1-20261228")
    if photos:
        if not book:
            raise ValueError("No local roster")
        out["photos"]=v2_book_photos(db,body)
        return out
    # Approved December demos use stable O12/E31 keys across the roster, role
    # requirements and skill history. Project the business names once per connection.
    if revision in V2_GRADED_REVISIONS:
        v2_product_workload_demo(db)
        db.execute("""CREATE TEMP TABLE O12 AS SELECT * REPLACE (
            CASE WHEN 记录号='O12-0910002' AND 名称='人工智能应用工程师'
                 THEN '智能应用岗' ELSE 名称 END AS 名称) FROM main.O12""")
        db.execute("""CREATE TEMP TABLE E31 AS SELECT * REPLACE (
            CASE WHEN 记录号='E31-0910004' THEN '智能应用开发' ELSE 名称 END AS 名称,
            CASE WHEN 记录号='E31-0910004' THEN '能独立设计、开发并优化智能应用，处理复杂场景下的性能与可靠性问题'
                 ELSE 观察依据 END AS 观察依据) FROM main.E31""")
    db.execute("CREATE TEMP TABLE v2_asof AS SELECT cast(? AS DATE) AS d",[out["date"]])
    db.execute("""CREATE TEMP VIEW v2_roster AS
        SELECT e.记录号 AS 员工,e.显示名 AS 姓名,e.首入集团日,e.参加工作日,
          a.记录号 AS 任职,a.职务,a.职级,a.起日 AS 现岗起日,
          j.名称 AS 岗位,j.岗位族,j.记录号 AS 岗位号,j.核心任务,
          d.记录号 AS 部门号,d.名称 AS 部门,u.记录号 AS 单位号,u.名称 AS 单位,
          e.首入集团日>(SELECT d - INTERVAL 3 YEAR FROM v2_asof) AS 新人
        FROM E11 e JOIN E21 a ON e.记录号=a.员工 JOIN O21 z ON z.记录号=a.岗位额度
        JOIN O12 j ON z.岗位=j.记录号 JOIN O11 d ON z.部门=d.记录号
        JOIN O11 u ON u.记录号=d.上级
        WHERE a.关系='主岗' AND e.在册状态='在册' AND (a.起日 IS NULL OR a.起日<=(SELECT d FROM v2_asof))
          AND (a.止日 IS NULL OR a.止日>=(SELECT d FROM v2_asof))""")
    if annual:
        db.execute("""CREATE TEMP VIEW v2_appointments AS
            SELECT * REPLACE (if(职级='部门级' AND 任职 IN (SELECT 任职 FROM O29),'部门管理',职级) AS 职级)
            FROM v2_roster""")
    roster="v2_appointments" if annual else "v2_roster"
    skills=annual and 'E37' in tables
    if skills:
        v2_rotation_view(db)
    if identity:
        db.execute(f"CREATE TEMP TABLE v2_scope AS SELECT * FROM {roster} WHERE 员工=?", [identity])
        who = v2_records(db, "SELECT * FROM v2_scope")
        if len(who) != 1:
            raise ValueError("Employee outside snapshot")
        local = v2_book_person(db,who[0]) if book else None
        out["profile"] = local if local is not None else v2_person(db, who[0], planned, as_of=out["date"])
        if annual and local is None:
            if revision in V2_GRADED_REVISIONS:
                context = v2_employee_context(db, who[0], out['date'])
                if context:
                    out['profile']['employeeContext'] = context
                    # Show registered education from the fictional cohort. Do not alter verification states.
                    basics = out['profile']['sections'][0]
                    education = v2_table('教育经历','入学月 结束月 学校 专业 学历 学位',
                                         context['education'],'E12 · 教育经历登记')
                    basics['tables'] = [education if t['title']=='教育经历' else t for t in basics['tables']]
            report = v2_demo_measurement(file, revision, identity, traits=True)
            if report:
                out["profile"]["sections"][3]["tables"].append(report)
            factors = v2_demo_factors(file, revision, identity)
            if factors:
                out["profile"]["sections"][3]["tables"].append(factors)
            focus=db.execute("""SELECT s.职务,s.岗位,s.职级,p.专业方向,coalesce(w.事项,y.方向) FROM v2_scope s
                JOIN O29 p ON p.任职=s.任职 JOIN O14 y ON y.责任部门=s.部门号 AND y.年度=2026
                LEFT JOIN O19 w ON w.记录号=p.专项 AND w.部门=s.部门号 AND w.年度=y.年度""").fetchall()
            if focus:
                if focus[0][0] in ('总监','副总监'):
                    out['profile']['subtitle']=who[0]['单位']+' / '+who[0]['部门']+' / '+focus[0][0]
                info=out["profile"]["sections"][0]
                info["detail"]="专业方向为"+focus[0][3]+"。"+info["detail"]
                info["tables"].insert(0,v2_table('岗位与专业方向','职务 岗位 职级 专业方向 2026年重点工作',
                    focus,'当前主岗和年度工作分工。'))
                if skills:
                    v2_skill_history(db,out['profile'])
            if out["profile"].get("employeeContext"):
                v2_leader_employee(db,file,out["profile"],identity,out["date"],revision)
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
        if annual:
            titles={eid:(grade,title) for eid,grade,title in db.execute(
                "SELECT 员工,职级,职务 FROM v2_appointments WHERE 单位号<>'O11-0000002'").fetchall()}
            # Retain historical declarations in profiles. Only show relevant declarations for reassigned staff.
            if revision in (V2_DIRECTORY_SHA[:32], *V2_GRADED_REVISIONS):
                matched=dict(db.execute("""SELECT v.员工,string_agg(DISTINCT k.名称,'、' ORDER BY k.名称)
                    FROM v2_roster v JOIN E32 x ON x.员工=v.员工
                    JOIN O22 r ON r.岗位=v.岗位号 AND r.能力=x.能力
                    JOIN E31 k ON k.记录号=x.能力
                    WHERE v.单位号='O11-0000035' GROUP BY v.员工""").fetchall())
                # Select a shared illustration without sending photo bytes or raw personnel fields.
                portraits=dict(db.execute("""SELECT v.员工,CASE e.性别 WHEN '男' THEN 'male' WHEN '女' THEN 'female' END
                    FROM v2_roster v JOIN E11 e ON v.员工=e.记录号
                    WHERE v.单位号 IN ('O11-0000020','O11-0000035','O11-0000051','O11-0000057')
                      AND e.性别 IN ('男','女')""").fetchall())
                for member in out["directory"]:
                    if member["id"] in matched:
                        member["jobSkills"]=matched[member["id"]]
                    if member["id"] in portraits:
                        member["defaultPortrait"]=portraits[member["id"]]
            specialties=v2_specialties(db)
            registered=v2_registered_skills(db) if skills else {}
            for row in out["directory"]:
                if row["id"] in titles:
                    row["grade"],row["position"]=titles[row["id"]]
                if row["id"] in specialties:
                    row.update(specialties[row["id"]])
                    row.update(registered.get(row['id'],{}))
        out["catalog"] = db.execute("""SELECT j.岗位族,j.名称,a.名称,r.要求,r.最低履职,
          r.准入,j.核心任务,j.验收条件 FROM O22 r JOIN O12 j ON j.记录号=r.岗位
          JOIN E31 a ON a.记录号=r.能力 ORDER BY r.记录号""").fetchall()
        if book:
            records={e:dict(number=f"HB-{n:04d}",grade=g if g not in ("未登记","—") else None,
                            review=flag,photo=pic,education=edu,history=exp)
                     for e,n,g,flag,pic,edu,exp in db.execute("""SELECT b.员工,b.原表行,s.职级,b.同名待核,p.员工 is not null,
                         len(string_split(b.教育经历,chr(10))),len(string_split(b.工作经历,chr(10))) FROM R01 b
                         JOIN v2_roster s ON s.员工=b.员工 LEFT JOIN R02 p ON p.员工=b.员工""").fetchall()}
            for row in out["directory"]:
                if row["id"] in records:
                    row.update(record=records[row["id"]],job="",family="")
            order={'单位正职':0,'总监':0,'部门正职':0,'副总监':1,'部门副职':1,'专业负责人':2}
            out["directory"].sort(key=lambda row:("record" not in row,row["path"],
                order.get(row.get("position"),3) if "record" not in row else 3,row["id"]))
    db.execute(f"CREATE TEMP TABLE v2_scope AS SELECT * FROM {roster} WHERE "+where, args)
    local_peers = book and annual and skills and 'O30' in tables and len(scope_path)<2
    if local_peers:
        peers=v2_direct_comparison(db,scope_path,structure[scope_path[0]] if scope_path else units)
    if book and (not scope_path or units[scope_path[0]]["id"]=="O11-0000002"):
        out["profile"]=v2_book_organization(db,scope_path,name,unit,units,structure)
        if local_peers:
            out["profile"]["peers"]=peers
        return out
    if len(scope_path)<2:
        labels=structure[scope_path[0]] if scope_path else units
        out["profile"]=v2_branches(db,scope_path,labels,monthly,name,unit,"单位" if scope_path else "集团")
    else:
        out["profile"]=v2_org(db,name,unit,"部门",monthly,planned,exchange,annual)
    if local_peers:
        out["profile"]["peers"]=peers
    branches=labels if len(scope_path)<2 else []
    v2_board_facts(db,out["profile"],scope_path,branches,"O27" in tables)
    v2_attendance_day(db,out["profile"],tables,revision)
    if len(scope_path)==2:
        v2_review_facts(db,out["profile"],tables)
    if annual:
        db.execute("""CREATE TEMP VIEW v2_absent AS SELECT DISTINCT 员工 FROM E65 CROSS JOIN v2_asof
            WHERE 类型='产假' AND 起日<=d AND (止日 IS NULL OR 止日>=d)""")
        v2_annual(db,out['profile'],scope_path,branches,'O30' in tables)
        if skills and db.execute('SELECT 1 FROM v2_scope s JOIN O29 p ON p.任职=s.任职 LIMIT 1').fetchone():
            v2_staff_skills(db,out['profile'])
            if 'O30' in tables:
                v2_staffing(db,out['profile'])
                if len(scope_path)==2 and {'E32','E61','O22','E31','O41'}<=set(tables):
                    v2_knowledge(db,out['profile'])
                    if revision in V2_GRADED_REVISIONS and unit=='飞创公司' and name=='智能产品部':
                        v2_department_evidence(db,out['profile'])
    elif "O28" in tables:
        v2_priorities(db,out['profile'],scope_path,branches)
    return out


def v2_attendance_day(db, profile, tables, revision=None):
    """A missing day cannot be reconstructed from staffing or a monthly leave balance."""
    day = db.execute("select d from v2_asof").fetchone()[0]
    record = dict(date=day.isoformat(), present=None, leave=None, travel=None)
    profile['insights']['run']['day'] = record
    if not {'E64','E61','E63'} <= set(tables):
        return
    total, logged, present, leave, travel = db.execute("""
        WITH clock AS (
          SELECT e.员工, bool_or(a.类型='现场' AND a.首次到岗 IS NOT NULL) arrived,
                 bool_or(a.类型='休假') on_leave
          FROM E64 a JOIN E61 e ON e.记录号=a.出勤 JOIN v2_scope s ON s.员工=e.员工
          WHERE a.日期=? GROUP BY e.员工
        ), trip AS (
          SELECT DISTINCT t.员工 FROM E63 t JOIN v2_scope s USING(员工)
          WHERE t.结果<>'取消' AND ? BETWEEN t.起日 AND t.止日
        )
        SELECT count(*),count(c.员工),countif(arrived),countif(on_leave),count(t.员工)
        FROM v2_scope s LEFT JOIN clock c USING(员工) LEFT JOIN trip t USING(员工)
        """,[day,day]).fetchone()
    if total and logged == total:
        record.update(present=present, leave=leave, travel=travel)
    elif (total and not logged and revision in V2_GRADED_REVISIONS and day.isoformat()=='2026-12-28'
          and 'E65' in tables and not db.execute("SELECT 1 FROM E64 WHERE 日期=? LIMIT 1",[day]).fetchone()):
        # December demo snapshot only. Use a stable department roster so that
        # department, company and group always aggregate the same attendance.
        onsite, away, trips = db.execute("""
          WITH base AS (
            SELECT r.员工, r.部门号,
              EXISTS (SELECT 1 FROM E65 l WHERE l.员工=r.员工 AND l.起日<=? AND (l.止日 IS NULL OR l.止日>=?)) AS absent,
              EXISTS (SELECT 1 FROM E63 t WHERE t.员工=r.员工 AND t.结果<>'取消' AND ? BETWEEN t.起日 AND t.止日) AS away
            FROM v2_roster r
          ), numbered AS (
            SELECT *,row_number() OVER (PARTITION BY 部门号,absent,away ORDER BY 员工) AS seq FROM base
          ), snapshot AS (
            SELECT 员工, CASE WHEN absent THEN '休假' WHEN away OR seq%15=0 THEN '出差'
              WHEN seq%30=29 THEN '休假' ELSE '现场' END AS state FROM numbered
          )
          SELECT countif(state='现场'),countif(state='休假'),countif(state='出差')
          FROM snapshot JOIN v2_scope USING(员工)
        """,[day,day,day]).fetchone()
        if onsite+away+trips==total:
            record.update(present=onsite,leave=away,travel=trips,demo=True)
    elif travel:
        record.update(travel=travel)


def v2_department_evidence(db, profile):
    """Aggregate only the selected department. No raw employee keys leave this query."""
    s = profile['insights']
    month = s['review']['months'][-1][0]
    def rows(sql):
        return db.execute(sql).fetchall()
    def one(sql):
        return rows(sql)[0]
    db.execute("""CREATE TEMP VIEW dp_staff AS
        SELECT v.*,year(age(d,v.参加工作日)) yrs,v.首入集团日>d-interval '3 years' recent,
               f.用工形式
        FROM v2_scope v JOIN E11 f ON f.记录号=v.员工 CROSS JOIN v2_asof
        WHERE v.职级<>'部门管理'""")
    db.execute("""CREATE TEMP VIEW dp_required AS
        SELECT DISTINCT r.能力,r.要求,r.岗位 FROM O22 r
        WHERE r.岗位 IN (SELECT 岗位号 FROM v2_scope)""")
    db.execute("""CREATE TEMP VIEW dp_claims AS SELECT a.员工,a.岗位号,a.职级,c.能力,n.名称,c.自评
        FROM dp_staff a JOIN E32 c USING(员工) JOIN E31 n ON n.记录号=c.能力 CROSS JOIN v2_asof
        WHERE c.申报日<=d QUALIFY row_number() OVER(PARTITION BY a.员工,c.能力 ORDER BY c.申报日 DESC,c.记录号 DESC)=1""")
    info = dict(
        experience=one("""SELECT countif(yrs<3),countif(yrs BETWEEN 3 AND 4),countif(yrs BETWEEN 5 AND 9),
            countif(yrs>=10),countif(recent AND yrs>=5),countif(职级='初级' AND yrs>=10),
            countif(职级='初级' AND yrs>=10 AND 岗位='智能应用岗'),
            countif(员工 IN (SELECT 员工 FROM E14)),countif(员工 IN (SELECT 员工 FROM E22 WHERE 变动='轮岗' AND 生效日<=d)),
            countif(员工 IN (SELECT 员工 FROM E22 WHERE 变动='调动' AND 生效日<=d))
            FROM dp_staff CROSS JOIN v2_asof"""),
        education=rows("""WITH edu AS (SELECT e.员工,学历,专业 FROM E12 e JOIN dp_staff USING(员工)
            CROSS JOIN v2_asof WHERE 结束月<=strftime(d,'%Y-%m')
            QUALIFY row_number() OVER(PARTITION BY e.员工 ORDER BY 结束月 DESC,e.记录号 DESC)=1)
            SELECT 学历,专业,count(*) FROM edu GROUP BY ALL ORDER BY 3 DESC,2,1"""),
        fit=rows("""SELECT 岗位,count(*),countif(员工 IN (SELECT 员工 FROM E14 WHERE E14.岗位族=a.岗位族)),
            countif(员工 IN (SELECT 员工 FROM E14)) FROM dp_staff a GROUP BY 1 ORDER BY 2 DESC,1"""),
        employment=rows("""SELECT 用工形式,count(*) FROM E11 JOIN v2_scope ON E11.记录号=v2_scope.员工 GROUP BY 1 ORDER BY 1"""),
        required=rows("""SELECT n.名称,string_agg(DISTINCT r.要求,'、' ORDER BY r.要求),count(DISTINCT c.员工)
            FROM dp_required r JOIN E31 n ON n.记录号=r.能力 LEFT JOIN dp_claims c ON c.能力=r.能力
            GROUP BY r.能力,n.名称 ORDER BY 3,1"""),
        ext=rows("""SELECT 名称,count(*),countif(自评 IN ('熟练','精通')) FROM dp_claims
            WHERE 能力 NOT IN (SELECT 能力 FROM dp_required WHERE 能力 IS NOT NULL)
            GROUP BY 能力,名称 ORDER BY 3 DESC,2 DESC,1"""),
        extraPeople=one("""SELECT count(DISTINCT 员工) FROM dp_claims WHERE 自评 IN ('熟练','精通')
            AND 能力 NOT IN (SELECT 能力 FROM dp_required WHERE 能力 IS NOT NULL)""")[0],
        concentration=rows("""WITH t AS (SELECT c.员工,count(*) k FROM dp_claims c JOIN dp_required r
            ON r.岗位=c.岗位号 AND r.能力=c.能力 WHERE r.要求='必需' AND c.自评 IN ('熟练','精通') GROUP BY 1)
            SELECT k,count(*) FROM t GROUP BY 1 ORDER BY 1"""))
    db.execute("""CREATE TEMP TABLE dp_hours AS
        SELECT m.员工,m.月份 mon,o.名称 job,CASE WHEN a.职级='部门级' THEN '管理人员'
              WHEN a.职级 IN ('初级','中级') THEN a.职级 ELSE '高级及以上' END grade,
              m.应出勤小时-m.休假小时 net,m.核实工作小时 h,m.休假小时 offh,
              100*h/nullif(net,0) rate, m.记录号 entry
        FROM E61 m JOIN O41 p ON p.记录号=m.标准 AND m.月份=p.月份
        JOIN E21 a ON a.员工=m.员工 AND a.关系='主岗'
            AND last_day(cast(m.月份||'-01' AS DATE)) BETWEEN a.起日 AND coalesce(a.止日,DATE '9999-12-31')
        JOIN O21 k ON a.岗位额度=k.记录号 JOIN O12 o ON o.记录号=k.岗位
        WHERE k.部门 IN (SELECT 部门号 FROM v2_scope) AND m.月份<=? AND p.确认='已核' AND m.状态='已核'""",[month])
    db.execute("CREATE TEMP VIEW dp_now AS SELECT * FROM dp_hours WHERE mon=(SELECT max(mon) FROM dp_hours)")
    # Department-only aggregates. Intersections must be computed before grouping,
    # never inferred by adding the counts of external and internal histories.
    info['staff'] = dict(
        tenure=rows("""SELECT 岗位,countif(recent AND yrs>=5),countif(recent AND yrs<3),
            countif(recent AND yrs BETWEEN 3 AND 4),countif(NOT recent),countif(recent AND yrs>=10)
            FROM dp_staff GROUP BY 1 ORDER BY 1"""),
        matrix=rows("""SELECT 岗位,CASE WHEN yrs<3 THEN 0 WHEN yrs<5 THEN 1 WHEN yrs<10 THEN 2 ELSE 3 END,
            countif(职级='初级'),countif(职级='中级'),countif(职级 NOT IN ('初级','中级'))
            FROM dp_staff WHERE yrs>=0 GROUP BY 1,2 ORDER BY 1,2"""),
        schools=rows("""WITH edu AS (SELECT 岗位,学历,专业 FROM E12 e JOIN dp_staff USING(员工)
            CROSS JOIN v2_asof WHERE 结束月<=strftime(d,'%Y-%m')
            QUALIFY row_number() OVER(PARTITION BY e.员工 ORDER BY 结束月 DESC,e.记录号 DESC)=1)
            SELECT 岗位,学历,CASE WHEN 专业 IN ('计算机科学','计算机科学与技术') THEN '计算机类'
                 ELSE coalesce(专业,'专业未登记') END,count(*) FROM edu GROUP BY ALL ORDER BY 4 DESC,3,1"""),
        paths=one("""WITH x AS (SELECT 员工,
            员工 IN (SELECT 员工 FROM E14 WHERE 开始日<=d) ext,
            员工 IN (SELECT 员工 FROM E14 WHERE 开始日<=d AND 核验='已核') verified,
            员工 IN (SELECT 员工 FROM E22 WHERE 变动='轮岗' AND 生效日<=d) rotated
            FROM dp_staff CROSS JOIN v2_asof)
            SELECT countif(ext AND NOT rotated),countif(ext AND rotated),
                countif(NOT ext AND rotated),countif(NOT ext AND NOT rotated),countif(verified) FROM x"""),
        access=rows("""WITH eligible AS (
            SELECT a.岗位,n.名称,r.要求,a.员工,max(coalesce(u.到期日,DATE '9999-12-31')) FILTER(WHERE u.记录号 IS NOT NULL) expiry
            FROM dp_staff a JOIN O22 r ON a.岗位号=r.岗位 JOIN E31 n ON n.记录号=r.能力
            CROSS JOIN v2_asof t LEFT JOIN E36 u ON u.员工=a.员工 AND u.能力=r.能力 AND u.范围=a.部门号
              AND u.权限='经办' AND u.状态='生效' AND u.生效日<=t.d AND (u.到期日 IS NULL OR u.到期日>=t.d)
            WHERE r.准入='须授权' GROUP BY ALL)
            SELECT 岗位,名称,要求,count(expiry),list(date_diff('day',d,expiry)) FILTER(WHERE expiry IS NOT NULL)
            FROM eligible CROSS JOIN v2_asof GROUP BY 1,2,3 ORDER BY 1,2"""),
        arrivals=rows("""SELECT 岗位,cast(首入集团日 AS VARCHAR),count(*) FROM v2_scope CROSS JOIN v2_asof
            WHERE 首入集团日 BETWEEN date_trunc('month',d) AND d GROUP BY 1,2 ORDER BY 2,1"""),
        exits=rows("""SELECT j.名称,count(DISTINCT e.记录号) FROM E11 e JOIN E21 a ON e.记录号=a.员工
            JOIN O21 z ON a.岗位额度=z.记录号 JOIN O12 j ON j.记录号=z.岗位 CROSS JOIN v2_asof
            WHERE z.部门 IN (SELECT 部门号 FROM v2_scope) AND a.关系='主岗'
            AND e.离开日 BETWEEN d-INTERVAL 89 DAY AND d
            AND e.离开日 BETWEEN a.起日 AND coalesce(a.止日,e.离开日) GROUP BY 1 ORDER BY 1"""),
        forms=rows("""SELECT s.岗位,e.用工形式,count(*) FROM v2_scope s JOIN E11 e ON e.记录号=s.员工
            GROUP BY 1,2 ORDER BY 1,2"""))
    info['rank']=[n for _,pos,size in reversed(s['run']['positions'][-2:]) for n in (pos,size)]
    info['load']=rows("""SELECT n.job,n.grade,list(w.rate ORDER BY t.mon DESC)
        FROM dp_now n CROSS JOIN (SELECT DISTINCT mon FROM dp_hours) t LEFT JOIN dp_hours w ON n.员工=w.员工 AND t.mon=w.mon GROUP BY n.员工,n.job,n.grade ORDER BY 1,2,n.员工""")
    info['periods']=[r[0] for r in rows('SELECT DISTINCT mon FROM dp_hours ORDER BY 1 DESC')]
    info['time']=rows("""SELECT w.mon,w.job, w.grade='管理人员',a.类型,sum(a.占用小时)
        FROM dp_hours w JOIN E62 a ON a.出勤=w.entry GROUP BY ALL ORDER BY 1 DESC,2,3,4""")
    info['leave']=rows('SELECT job,sum(offh),sum(net+offh) FROM dp_now GROUP BY 1 ORDER BY 1')
    info['jobRates']=rows('SELECT job,100*sum(h)/sum(net) FROM dp_now GROUP BY 1 HAVING sum(net)>0 ORDER BY 1')
    info['tripMax']=one("""SELECT coalesce(max(n),0) FROM (SELECT t.员工,count(*) n
        FROM E63 t JOIN dp_now w USING(员工) WHERE t.结果<>'取消'
        AND t.起日<=last_day(cast(mon||'-01' AS DATE)) AND t.止日>=cast(mon||'-01' AS DATE) GROUP BY 1)""")[0]
    s['department']=info


def v2_review_facts(db,profile,tables):
    """No employee identifiers or individual ratings leave the scoped query."""
    details = profile['insights']['review'] = {}
    rows=db.execute("""
        SELECT s.岗位, countif(出生年月>strftime(d-INTERVAL 35 YEAR,'%Y-%m')),
          countif(出生年月>strftime(d-INTERVAL 45 YEAR,'%Y-%m') AND 出生年月<=strftime(d-INTERVAL 35 YEAR,'%Y-%m')),
          countif(出生年月<=strftime(d-INTERVAL 45 YEAR,'%Y-%m')),
          countif(出生年月>strftime(d-INTERVAL 35 YEAR,'%Y-%m') AND 参加工作日<=d-INTERVAL 5 YEAR),
          countif(新人),countif(新人 AND 参加工作日<=d-INTERVAL 5 YEAR),
          countif(新人 AND 参加工作日>d-INTERVAL 3 YEAR),countif(参加工作日<=d-INTERVAL 5 YEAR)
        FROM v2_scope s JOIN (SELECT 记录号,出生年月 FROM E11) e ON e.记录号=s.员工 CROSS JOIN v2_asof
        GROUP BY 1 ORDER BY 1""").fetchall()
    details['ages']=rows
    if {'E23','E33','O22','E32'}<=set(tables):
        details['skills']=db.execute("""
          WITH rated AS (
            SELECT s.员工,s.岗位,r.能力,s.职级,e.自评,
              CASE WHEN s.职级 IN ('初级','助理级') THEN 0 WHEN s.职级='中级' THEN 1 ELSE 2 END band
            FROM v2_scope s JOIN O22 r ON r.岗位=s.岗位号 AND r.要求='必需'
            LEFT JOIN E32 e ON e.能力=r.能力 AND e.员工=s.员工 AND e.申报日<=(SELECT d FROM v2_asof)
            WHERE s.职级 NOT IN ('部门级','部门管理')
            QUALIFY row_number() OVER(PARTITION BY s.员工,r.能力 ORDER BY e.申报日 DESC,e.记录号 DESC)=1
          ), gaps AS (
            SELECT *,自评='了解' OR (band>0 AND 自评='熟悉') AS pending FROM rated
          ), people AS (
            SELECT 员工,countif(pending) n,countif(自评 IS NULL) missing FROM gaps GROUP BY 1
          )
          SELECT count(*),countif(n>0),countif(n>1),countif(missing>0),
            (SELECT count(*) FROM gaps g WHERE pending AND EXISTS (
              SELECT 1 FROM E23 t WHERE g.员工=t.员工 AND g.能力=t.目标能力 AND t.开始日<=(SELECT d FROM v2_asof))),
            (SELECT count(*) FROM gaps g WHERE pending AND EXISTS (
              SELECT 1 FROM E33 t WHERE g.员工=t.员工 AND g.能力=t.能力 AND t.评定日<=(SELECT d FROM v2_asof)))
          FROM people""").fetchone()
    if not {'E61','O41'}<=set(tables):
        return
    db.execute("""CREATE TEMP VIEW review_hours AS
        SELECT e.记录号 id,e.月份 m,e.员工 emp,e.应出勤小时-e.休假小时 available,
          e.核实工作小时 used,e.批准加班小时 ot,j.名称 job,p.部门 dep
        FROM E61 e JOIN O41 r ON r.记录号=e.标准
        JOIN E21 a ON a.员工=e.员工 AND a.关系='主岗'
        JOIN O21 p ON p.记录号=a.岗位额度 JOIN O12 j ON j.记录号=p.岗位
        WHERE p.部门 IN (SELECT 部门号 FROM v2_scope) AND e.状态='已核' AND r.确认='已核'
        AND e.月份<strftime((SELECT d FROM v2_asof),'%Y-%m')
        AND a.起日<=last_day((e.月份||'-01')::DATE) AND (a.止日 IS NULL OR a.止日>=last_day((e.月份||'-01')::DATE))
        AND e.应出勤小时>0""")
    details['months']=db.execute("""SELECT m,count(*),sum(available)::DOUBLE,sum(used)::DOUBLE,sum(ot)::DOUBLE,
          countif(used*100>110*available AND available>0) FROM review_hours GROUP BY 1 ORDER BY m DESC LIMIT 6""").fetchall()[::-1]
    if not details['months']:
        return
    latest=details['months'][-1][0]
    details['pressure']=db.execute("""WITH streak AS (
        SELECT emp FROM review_hours WHERE m>=strftime((?||'-01')::DATE-INTERVAL 2 MONTH,'%Y-%m')
        AND available>0 AND used*100>110*available GROUP BY emp HAVING count(DISTINCT m)=3
        ) SELECT job,count(streak.emp) FROM review_hours h LEFT JOIN streak USING(emp) WHERE m=? GROUP BY 1 ORDER BY 2 DESC,1""",
        [latest,latest]).fetchall()
    if not {'E62','O43'}<=set(tables):
        return
    details['allocation']=db.execute("""WITH actual AS (
        SELECT a.类型 category,sum(a.占用小时) used FROM E62 a JOIN review_hours h ON h.id=a.出勤 WHERE m=? GROUP BY 1
        ), plan AS (SELECT 工作分类 category,sum(计划小时) planned FROM O43
        WHERE 部门 IN (SELECT 部门号 FROM v2_scope) AND 月份=? AND 版本='月初版' GROUP BY 1)
        SELECT category,coalesce(used,0)::DOUBLE,planned::DOUBLE FROM actual FULL JOIN plan USING(category)
        WHERE used>0 OR planned>0 ORDER BY 2 DESC,1""",[latest,latest]).fetchall()
    if {'O31','O19'}<=set(tables):
        details['project']=db.execute("""SELECT t.名称,sum(x.占用小时)::DOUBLE FROM review_hours h
          JOIN E62 x ON x.出勤=h.id JOIN O31 t ON x.任务=t.记录号 AND t.责任部门=h.dep
          WHERE h.m=? AND x.类型='研发' AND EXISTS (SELECT 1 FROM O19 y WHERE y.部门=h.dep AND y.年度=2027
          AND y.关联职责=t.关联职责 AND y.事项='代码知识工程' AND y.年度目标 LIKE '%产品线%')
          GROUP BY t.记录号,t.名称 ORDER BY 2 DESC,1 LIMIT 1""",[latest]).fetchone()


def v2_knowledge(db, profile):
    """Return role aggregates in the already authorized single-department scope."""
    team = profile['insights']['team'].get('staffing', {})
    if not team.get('posts'):
        return
    evidence = {p['label']: p for p in team['posts']}
    for name, experts in db.execute("""
        SELECT 岗位, countif(职级='专家级') FROM v2_scope GROUP BY 岗位""").fetchall():
        evidence[name].update(experts=experts, register=[])
    # Count all professional staff, including those missing a registration.
    for name, *row in db.execute("""
        WITH current_skill AS (
           SELECT e.员工,e.能力,e.自评 FROM E32 e JOIN v2_scope s ON e.员工=s.员工
           WHERE e.申报日<=(SELECT d FROM v2_asof)
           QUALIFY row_number() OVER(PARTITION BY e.员工,e.能力 ORDER BY e.申报日 DESC,e.记录号 DESC)=1
        )
        SELECT s.岗位,k.名称,
          CASE WHEN s.职级 IN ('助理级','初级') THEN 0 WHEN s.职级='中级' THEN 1 ELSE 2 END,
          count(*),countif(e.自评='了解'),countif(e.自评='熟悉'),countif(e.自评='熟练'),countif(e.自评='精通')
        FROM v2_scope s JOIN O22 r ON r.岗位=s.岗位号 AND r.要求='必需'
        JOIN E31 k ON k.记录号=r.能力
        LEFT JOIN current_skill e ON e.员工=s.员工 AND e.能力=r.能力
        WHERE s.职级 NOT IN ('部门管理','部门级')
        GROUP BY 1,2,3 ORDER BY 1,2,3""").fetchall():
        evidence[name]['register'].append(row)
    # Compare roles over one completed month, using the appointment at that month end.
    for name, month, n, high, rate, rest, scheduled in db.execute("""
        WITH last_period AS (
          SELECT max(m) AS m FROM review_hours
        ), attendance AS (
          SELECT j.名称 AS 岗位,e.月份,e.核实工作小时 AS used,e.应出勤小时 AS due,
                 e.休假小时 AS rest,e.应出勤小时-e.休假小时 AS available
          FROM E61 e JOIN last_period p ON e.月份=p.m
          JOIN O41 b ON b.记录号=e.标准 AND b.确认='已核' AND e.状态='已核'
          JOIN E21 a ON a.员工=e.员工 AND a.关系='主岗'
          JOIN O21 z ON z.记录号=a.岗位额度 JOIN O12 j ON j.记录号=z.岗位
          WHERE z.部门 IN (SELECT 部门号 FROM v2_scope) AND e.应出勤小时>0
            AND a.起日<=last_day((e.月份||'-01')::DATE)
            AND (a.止日 IS NULL OR a.止日>=last_day((e.月份||'-01')::DATE))
        )
        SELECT 岗位,月份,countif(available>0),countif(available>0 AND used*100>110*available),
          round(100*sum(used) FILTER(WHERE available>0)/nullif(sum(available) FILTER(WHERE available>0),0),1),
          sum(rest),sum(due) FROM attendance GROUP BY 1,2""").fetchall():
        if name in evidence:
            evidence[name].update(month=month,hours=[n,high,rate],absence=[float(rest),float(scheduled)])


def v2_rotation_view(db):
    """Include open rotations and completed rotations followed by a return to the original post."""
    db.execute("""CREATE TEMP VIEW v2_rotations AS
        SELECT a.员工, u.记录号 原岗, x.记录号 轮岗, y.记录号 返岗, x.起日, x.止日
        FROM E22 a LEFT JOIN E22 b ON b.员工=a.员工 AND b.原任职=a.新任职 AND b.变动='返岗'
        JOIN E21 u ON u.记录号=a.原任职 AND u.员工=a.员工
        JOIN E21 x ON x.记录号=a.新任职 AND x.员工=a.员工
        LEFT JOIN E21 y ON y.记录号=b.新任职 AND y.员工=a.员工
        WHERE a.变动='轮岗' AND x.起日=a.生效日 AND x.起日=u.止日+1 AND x.起日<=(SELECT d FROM v2_asof) AND x.岗位额度<>u.岗位额度
          AND ((x.止日 IS NULL AND b.记录号 IS NULL) OR (y.起日=b.生效日 AND y.起日=x.止日+1
               AND y.起日<=(SELECT d FROM v2_asof) AND u.岗位额度=y.岗位额度))""")


def v2_registered_skills(db):
    return {eid:dict(rotated=moved,currentSkills=skills) for eid,moved,skills in db.execute("""
        SELECT s.员工,s.员工 IN (SELECT 员工 FROM v2_rotations),
               string_agg(DISTINCT k.名称,'、' ORDER BY k.名称)
        FROM v2_appointments s JOIN O29 p ON p.任职=s.任职
        JOIN E32 a ON a.员工=s.员工 JOIN E31 k ON k.记录号=a.能力
        JOIN E37 h ON h.申报=a.记录号 AND h.任职=s.任职 GROUP BY s.员工""").fetchall()}


def v2_rotations(db):
    rows=db.execute("""WITH used AS (
        SELECT a.员工,h.任职,string_agg(DISTINCT k.名称,'、' ORDER BY k.名称) 名称
        FROM v2_scope s JOIN E32 a ON a.员工=s.员工 JOIN E37 h ON h.申报=a.记录号
        JOIN E31 k ON k.记录号=a.能力 WHERE h.任职 IS NOT NULL GROUP BY 1,2)
        SELECT s.员工,s.姓名,s.部门,r.起日||' 至 '||coalesce(r.止日::VARCHAR,'今'),
          d.名称||' · '||j.名称,v.名称,e.名称||' · '||k.名称,w.名称,z.名称,s.岗位
        FROM v2_scope s JOIN v2_rotations r ON s.员工=r.员工
        JOIN E21 b ON b.记录号=r.原岗 JOIN O21 p ON p.记录号=b.岗位额度
        JOIN O11 d ON d.记录号=p.部门 JOIN O12 j ON j.记录号=p.岗位
        JOIN E21 c ON c.记录号=r.轮岗 JOIN O21 q ON q.记录号=c.岗位额度
        JOIN O11 e ON e.记录号=q.部门 JOIN O12 k ON k.记录号=q.岗位
        LEFT JOIN used v ON v.任职=r.原岗 AND v.员工=r.员工
        LEFT JOIN used w ON w.任职=r.轮岗 AND w.员工=r.员工
        LEFT JOIN used z ON z.任职=r.返岗 AND z.员工=r.员工
        ORDER BY s.部门号,s.员工,r.起日""").fetchall()
    return v2_table("轮岗经历","员工 现部门 轮岗日期 原岗位 轮岗前技能 轮岗岗位 轮岗后技能 返岗后技能 现岗位",rows,
        f"按现部门统计，{len({r[0] for r in rows})} 人有轮岗记录。至今表示仍在轮入岗位。",True)


def v2_skill_history(db,profile):
    basic,experience,skills=profile['sections'][:3]
    claims=db.execute("""SELECT k.类别,k.领域,k.名称,x.自评,x.使用月数,x.最近使用月,x.应用场景,x.申报日
        FROM v2_scope s JOIN E32 x ON x.员工=s.员工 JOIN E31 k ON k.记录号=x.能力
        ORDER BY CASE k.类别 WHEN '专项技能' THEN 0 WHEN '专业' THEN 1 ELSE 2 END,k.类别,k.名称""").fetchall()
    history=db.execute("""WITH facts AS (
        SELECT CASE WHEN h.任职=s.任职 THEN '现岗' WHEN h.任职 IS NULL THEN '入职前'
          WHEN h.任职=r.原岗 THEN '轮岗前' WHEN h.任职=r.轮岗 THEN '轮岗期间'
          WHEN h.任职=r.返岗 THEN '返岗后' ELSE '历任岗位' END 阶段,
          coalesce(d.名称||' · '||j.名称,b.行业||' · '||b.岗位族,'在校实践 · '||u.专业) 经历,
          k.名称,h.当时自评,if(h.起月=h.止月,h.起月,h.起月||' 至 '||h.止月) 使用月份,h.实践说明,h.起月,k.类别
        FROM v2_scope s JOIN E32 x ON x.员工=s.员工 JOIN E31 k ON k.记录号=x.能力
        JOIN E37 h ON h.申报=x.记录号
        LEFT JOIN E12 u ON u.记录号=h.教育 AND u.员工=s.员工
        LEFT JOIN E14 b ON b.记录号=h.外履 AND b.员工=s.员工
        LEFT JOIN E21 p ON p.记录号=h.任职 AND p.员工=s.员工
        LEFT JOIN O21 z ON z.记录号=p.岗位额度 LEFT JOIN O11 d ON d.记录号=z.部门
        LEFT JOIN O12 j ON j.记录号=z.岗位
        LEFT JOIN v2_rotations r ON r.员工=s.员工 AND h.任职 IN (r.原岗,r.轮岗,r.返岗))
        SELECT 阶段,经历,名称,当时自评,使用月份,实践说明 FROM facts
        ORDER BY CASE 阶段 WHEN '入职前' THEN 1 WHEN '轮岗前' THEN 2 WHEN '轮岗期间' THEN 3
        WHEN '返岗后' THEN 4 ELSE 5 END,类别<>'专项技能',起月,名称""").fetchall()
    prior=db.execute("""SELECT e.行业,e.岗位族,e.职责,e.开始日,e.结束日,e.核验
        FROM E14 e JOIN v2_scope s ON e.员工=s.员工 ORDER BY e.开始日""").fetchall()
    if prior:
        basic['tables'].append(v2_table("入职前工作经历","行业 岗位族 职责 开始 结束 核验",prior,"E14 集团外履历"))
    stages=V2Groups(list)
    for row in history:
        stages[row[0]].append(row[2])
    if '轮岗前' in stages:
        rotation=v2_rotations(db)
        experience['tables'].append(rotation)
        if '轮岗期间' not in stages:
            row=rotation['rows'][0]['values']
            experience['detail']=f"从{row[3]}轮入{row[5]}。"+experience['detail']
        kept=sorted(set(stages['轮岗期间']) & set(stages['返岗后']))
        if kept:
            experience['detail']+='轮岗期间使用的'+'、'.join(kept)+'，返岗后仍有使用记录。'
    claims_table=v2_table("本人申报","类别 领域 技能 自评 使用月数 最近使用 应用场景 申报日",claims,
        "一人一项技能保留一次登记。月数按各阶段使用月份去重。")
    timeline=v2_table("技能来源","阶段 对应经历 技能 当时自评 使用月份 实践说明",history,
        "入职前按集团外履历或在校实践登记。各阶段为个人申报，独立履职与授权另查。")
    skills['tables']=[claims_table,timeline]+[t for t in skills['tables'] if t['title']!='本人申报']
    skills['detail']=(f"登记涵盖 {len({r[0] for r in claims})} 类，现岗使用 {len(set(stages['现岗']))} 项，"
                      f"入职前使用 {len(set(stages['入职前']))} 项。同一技能可跨阶段使用。"+skills['detail'])


def v2_staff_skills(db,profile):
    rows=db.execute("""SELECT k.名称,count(DISTINCT s.员工),
        count(DISTINCT s.员工) FILTER (x.自评='精通'),count(DISTINCT s.员工) FILTER (x.自评='熟练'),
        count(DISTINCT s.员工) FILTER (x.自评='熟悉'),count(DISTINCT s.员工) FILTER (x.自评='了解')
        FROM v2_scope s JOIN E32 x ON s.员工=x.员工 JOIN E31 k ON k.记录号=x.能力
        JOIN E37 h ON h.申报=x.记录号 AND h.任职=s.任职
        WHERE k.名称 IN ('C++','Java','Python','TypeScript','JavaScript','Go','SQL','Shell')
        GROUP BY k.名称 ORDER BY 2 DESC,1""").fetchall()
    staff=profile['sections'][1]
    team=profile['insights']['team']
    if not profile['insights'].get('children'):
        moving=db.execute("""SELECT d.名称,count(DISTINCT s.员工) FROM v2_scope s
            JOIN v2_rotations r ON r.轮岗=s.任职
            JOIN E21 a ON a.记录号=r.原岗 JOIN O21 p ON p.记录号=a.岗位额度
            JOIN O11 d ON d.记录号=p.部门 GROUP BY 1 ORDER BY 2 DESC,1""").fetchall()
        team['rotations']=[dict(origin=name,count=n) for name,n in moving]
    if rows:
        staff['tables'].append(v2_table('现岗技术使用','语言或脚本 使用人数 精通 熟练 熟悉 了解',rows,
            '按现岗经历和技术去重，同一人可使用多项。等级来自个人申报，使用人数不等于可调配人数。'))
    rotation=v2_rotations(db)
    if rotation['rows']:
        staff['tables'].append(rotation)


def v2_specialties(db):
    return {eid:dict(grade=grade,position=title,specialty=area,initiative=item)
            for eid,grade,title,area,item in db.execute("""SELECT v.员工, v.职级, v.职务, p.专业方向, w.事项
            FROM v2_appointments v JOIN O29 p ON p.任职=v.任职
            LEFT JOIN O19 w ON w.记录号=p.专项 AND w.部门=v.部门号 AND w.年度=2026""").fetchall()}


V2_PRO_GRADES = ['专家级','资深级','执行级','高级','中级','初级','助理级']


def v2_staffing(db,profile):
    """Count the occupied post once, including leave. Vacancy and management plans use different denominators."""
    team=profile['insights']['team']
    structure,staff=profile['sections'][:2]
    plans=db.execute("""SELECT s.部门号,s.部门,p.正职计划,p.副职计划,p.高级参考,p.中级参考,p.初级参考,
        count(*) n, countif(s.职务 IN ('部门正职','总监')),countif(s.职务 IN ('部门副职','副总监')),
        countif(a.员工 IS NOT NULL),countif(s.职级='部门管理' AND a.员工 IS NULL)
        FROM v2_scope s JOIN O30 p ON p.部门=s.部门号 AND p.基准日=(SELECT d FROM v2_asof)
        LEFT JOIN v2_absent a ON a.员工=s.员工 GROUP BY ALL ORDER BY 1""").fetchall()
    by_dept={}
    for key,label,heads,planned,high,mid,low,n,chief,deputies,leave,active in plans:
        cap=2+(max(0,n-30)+14)//15
        by_dept[key]=dict(label=label,heads=chief,expected=heads,limit=max(0,cap-heads),managerCap=cap,step=15,
            planned=planned,deputies=deputies,count=n,leave=leave,onDuty=n-leave,activeManagers=active,
            reference=[high,mid,low],grades=[0]*len(V2_PRO_GRADES),activeGrades=[0]*len(V2_PRO_GRADES))
    for key,grade,n,active in db.execute("""SELECT s.部门号,s.职级,count(*),countif(a.员工 IS NULL)
            FROM v2_scope s LEFT JOIN v2_absent a ON a.员工=s.员工
            WHERE s.职级<>'部门管理' GROUP BY 1,2""").fetchall():
        row=by_dept[key]
        i=V2_PRO_GRADES.index(grade)
        row['grades'][i]=n
        row['activeGrades'][i]=active
    rows=list(by_dept.values())
    if not rows or sum(r['count'] for r in rows)!=profile['count']:
        raise ValueError('Incomplete staffing plan')
    total={k:sum(r[k] for r in rows) for k in
           ('heads','expected','limit','managerCap','planned','deputies','count','leave','onDuty','activeManagers')}
    for k in ('grades','activeGrades'):
        total[k]=[sum(v) for v in zip(*(r[k] for r in rows))]
    total.update(label=profile['title'],departments=rows if len(rows)>1 else [],
                 reference=rows[0]['reference'] if len(rows)==1 else None,step=rows[0]['step'])
    for r in [*rows,total]:
        for grades,bands in [('grades','bands'),('activeGrades','activeBands')]:
            g=r[grades]
            r[bands]=[sum(g[:4]),g[4],sum(g[5:])]
        if (sum(r['bands'])+r['heads']+r['deputies']!=r['count'] or
                sum(r['activeBands'])+r['activeManagers']!=r['onDuty']):
            raise ValueError('Professional and management totals disagree')
    if team.get('capacity') and team['capacity']['available']!=total['onDuty']:
        raise ValueError('Availability differs across roles')
    # Only aggregate the current drill scope. No employee names or IDs leave the query.
    if len(rows)==1 and profile['insights']['facts'].get('roles'):
        posts=db.execute("""SELECT s.岗位,countif(a.员工 IS NULL),
             countif(s.职级 IN ('助理级','初级')),countif(s.职级='中级'),
             countif(s.职级 IN ('高级','执行级','资深级','专家级')),
             countif(s.新人 AND s.职级<>'部门管理'),max(s.核心任务)
             FROM v2_scope s LEFT JOIN v2_absent a ON a.员工=s.员工
             GROUP BY 1 ORDER BY 1""").fetchall()
        total['posts']=[dict(label=p[0],on=p[1],levels=list(p[2:5]),recent=p[5],task=p[6] or '') for p in posts]
    team['staffing']=total
    children=profile['insights'].get('children',[])
    active={r['label']:r['onDuty'] for r in rows}
    for child in children:
        child['onDuty']=active[child['label']]
    summary=f"在册 {total['count']} 人，实际在岗 {total['onDuty']} 人"
    staff['heading']=profile['headline']=summary
    staff['metrics']=[['核定编制',profile['insights']['facts']['slots']],['在册',total['count']],['实际在岗',total['onDuty']]]
    profile['metrics']=staff['metrics']+profile['metrics'][1:]
    structure['tables'].append(v2_table('管理职数','部门 在册 实际在岗 正职计划 正职实配 副职上限 副职计划 副职实配 缺副职',
        [(r['label'],r['count'],r['onDuty'],r['expected'],r['heads'],r['limit'],r['planned'],r['deputies'],
          max(0,r['planned']-r['deputies'])) for r in rows],
        '按 O30 正副职计划与 E21 实配核对。管理人员上限为前 30 人 2 名，其后每 15 人加 1 名，扣除正职计划为副职上限，计划与实配比较，职数差额不计入岗位缺编。'))
    staff['tables'].append(v2_table('专业人员分层','部门 统计口径 专业人数 高级及以上 中级 初级及以下',
        [(r['label'],scope,sum(r[key]),*(f"{n} 人（{v2_rate(n,sum(r[key]))}）" for n in r[key]))
         for r in rows for key,scope in [('bands','在册'),('activeBands','实际在岗')]],
        '剔除正副职。高级及以上含专家级、资深级、执行级、高级。初级及以下含初级、助理级。在岗另扣统计日仍在休产假的人员。'))


def v2_current_posts(db,team,staffing,structure):
    """Keep the plan, funded posts, appointments and temporary availability distinct."""
    posts=db.execute("""WITH appointments AS (
        SELECT a.岗位额度 seat,count(*) n,countif(v.首入集团日>=date_trunc('month',d)) added,
           countif(v.员工 IN (SELECT 员工 FROM v2_absent)) away
        FROM v2_scope v JOIN E21 a ON a.记录号=v.任职 CROSS JOIN v2_asof GROUP BY a.岗位额度)
        SELECT j.名称,p.规划人数,coalesce(h.现核定-h.原核定,0),z.核定人数,a.n,a.added,a.away,a.n-a.away,y.规划人数
        FROM O21 z JOIN appointments a ON a.seat=z.记录号 JOIN O12 j ON z.岗位=j.记录号
        JOIN O18 p ON p.部门=z.部门 AND p.岗位=z.岗位 AND p.年度=2026
        JOIN O18 y ON y.部门=z.部门 AND y.岗位=z.岗位 AND y.年度=2027
        LEFT JOIN O20 h ON h.额度=z.记录号 AND h.生效日<=(SELECT d FROM v2_asof) ORDER BY z.岗位""").fetchall()
    total=['合计',*(sum(col) for col in list(zip(*posts))[1:])]
    _,original,added,slots,n,hires,away,available,future=total
    if slots!=team['slots'] or n!=sum(team['levels']) or n!=team['last']+hires:
        raise ValueError('Funded posts or staffing movement mismatch')
    leads=db.execute("""SELECT s.员工,s.姓名,s.职务,s.岗位,x.专业方向,count(r.下属任职)
       FROM v2_scope s JOIN O29 x ON x.任职=s.任职 LEFT JOIN O17 r ON r.上级任职=s.任职 AND r.止日 IS NULL
       WHERE s.职务 IN ('总监','副总监') GROUP BY 1,2,3,4,5 ORDER BY s.职务='总监' DESC""").fetchall()
    team['management']=[dict(title=r[2],job=r[3],count=1,area=r[4],reports=r[5]) for r in leads]
    team['capacity']=dict(original=original,increase=added,hires=hires,leave=away,available=available,
        roles=[dict(label=r[0],slots=r[3],count=r[4],hires=r[5],leave=r[6],available=r[7]) for r in posts])
    structure['tables'].insert(1,v2_table('管理分工','员工 职务 规划岗位 主要职责 直接汇报人数',leads,
        '总监、副总监各占产品经理序列一个名额。按有效主岗统计，每人只计一次。',True))
    staffing['tables'][0]=v2_table('岗位配置','岗位 2026原规划 12月增编 核编 在册 12月入职 产假 实际在岗 2027规划',
        [*posts,total],'按统计日有效主岗占编。产假保留编制，不计入实际在岗。')
    staffing['tables'].insert(1,v2_table('本月入职','员工 岗位 职级 入职日 专业方向',
        db.execute("""SELECT s.员工,s.姓名,s.岗位,s.职级,s.首入集团日,p.专业方向 FROM v2_scope s
        JOIN O29 p ON p.任职=s.任职 CROSS JOIN v2_asof WHERE s.首入集团日 BETWEEN date_trunc('month',d) AND d
        ORDER BY s.首入集团日,s.员工""").fetchall(),'入职按首次加入集团日期统计。',True))
    summary=f"11 月末 {team['last']} 人，12 月增编 {added} 人、入职 {hires} 人。核编 {slots} 人，在册 {n} 人。"
    staffing.update(heading=f"在册 {n} 人，实际在岗 {available} 人",
        detail=summary+f"其中 {away} 人休产假，仍占编，实际在岗 {available} 人。"+staffing['detail'],
        metrics=[['核定编制',slots],['在册',n],['实际在岗',available]])
    structure['detail']+=summary
    for table in staffing['tables']:
        if table['title']=='年度规划':
            table['columns'][3]='较原规划增量'
            table['source']=f"行动方案第 58 页。2027 年规划 {future} 人，比调整后的编制多 {future-slots} 人。"
    return summary


def v2_annual(db,profile,path,branches,extended=False):
    """Use funded posts for structure, active appointments for the grade distribution."""
    directions=db.execute("""SELECT d.记录号,d.名称,p.方向,n.方向
        FROM O14 p JOIN O11 d ON d.记录号=p.责任部门
        JOIN O14 n ON n.责任部门=p.责任部门 AND n.年度=2027
        WHERE p.年度=2026 AND d.记录号 IN (SELECT 部门号 FROM v2_scope) ORDER BY 1""").fetchall()
    if not directions:
        return
    company=len(path)==1
    paths={r["id"]:path+[r["index"]] for r in branches}
    annual=[dict(label=label,path=paths[key] if company else path,current=now,next=later)
            for key,label,now,later in directions]
    insights=profile['insights']
    team,work=insights['team'],insights['work']
    work['annual']=annual
    work['initiatives']=[]
    structure,staffing,capability,_=profile['sections']
    structure['tables'].insert(1,v2_table('年度重点工作','部门 2026年重点工作 2027年重点工作',
        [r[1:] for r in directions],'按部门和年度列示建设目标。'))
    if not company:
        work.update(direction=annual[0]['current'],period='2026年')
        projects=db.execute("""SELECT a.建设方向,a.事项,a.年度目标,b.年度目标,a.类别
            FROM O19 a JOIN O19 b ON a.部门=b.部门 AND a.事项=b.事项 AND b.年度=2027
            WHERE a.年度=2026 AND a.部门 IN (SELECT 部门号 FROM v2_scope) ORDER BY a.排序""").fetchall()
        if projects:
            work['initiatives']=[dict(group=g,label=item,current=now,next=later,kind=category)
                                 for g,item,now,later,category in projects]
            structure['tables'].insert(2,v2_table('建设与应用','建设方向 事项 2026年目标 2027年目标',
                [r[:4] for r in projects],'年度行动方案与工作落实方案。算力总规模包含当年新增部分。'))
            structure.update(heading='算力、模型、智能平台底座和数据建设',
                             detail='四类岗位共同承担八项基础建设和五项应用，分年度核对工作目标。')
            reviews=next(t for t in staffing['tables'] if t['title']=='接续盘点')
            pending=[r['values'][0] for r in reviews['rows'] if r['values'][-2]=='授权评审']
            if pending:
                staffing['detail']+='、'.join(pending)+'须完成授权评审，接续准备不增加在册人数。'
            staffing['basis']='2026 年 12 月 28 日 · 在册与授权'
    staffing['tables']=[t for t in staffing['tables'] if t['title']!='岗位接续']
    grades=['部门管理',*V2_PRO_GRADES] if extended else ['部门管理','专家','高级','中级','初级']
    levels=[0]*len(grades)
    ladder={}
    members=[]
    for key,label,eid,name,job,grade,title,area,task in db.execute("""SELECT
            if(?,s.部门号,s.岗位号),if(?,s.部门,s.岗位),s.员工,s.姓名,s.岗位,s.职级,s.职务,p.专业方向,w.事项
            FROM v2_scope s JOIN O29 p ON p.任职=s.任职
            LEFT JOIN O19 w ON w.记录号=p.专项 AND w.年度=2026 AND w.部门=s.部门号
            ORDER BY 1,s.职务 IN ('部门正职','总监') DESC,s.职务 IN ('副总监','部门副职') DESC,3""",[company,company]).fetchall():
        row=ladder.setdefault(key,dict(label=label,count=0,levels=[0]*len(grades)))
        if company:
            row['path']=paths[key]
        rank=grades.index(grade)
        row['levels'][rank]+=1
        levels[rank]+=1
        row['count']+=1
        if not company:
            members.append((eid,name,title,job,grade,area)+((task,) if work['initiatives'] else ()))
    if sum(levels)!=profile['count']:
        raise ValueError('Incomplete job distribution')
    dimension='部门' if company else '岗位'
    staffing['tables'].insert(1,v2_table(dimension+'职级分布',dimension+' 在册 '+' '.join(grades),
        [(r['label'],r['count'],*r['levels']) for r in ladder.values()]+[('合计',profile['count'],*levels)],
        '按有效主岗统计。部门管理人员单列，职级与加入集团的年限分开。'))
    if members:
        staffing['tables'].insert(2,v2_table('专业分工','员工 职务 岗位 职级 专业方向'+(' 2026年重点工作' if work['initiatives'] else ''),
            members,'按当前岗位查看专业方向，点击员工姓名核对技能和履职依据。',True))
    # Older clients consume five buckets. Keep exact grades in the table and staffing payload.
    if extended:
        def buckets(g):
            return [g[0],g[1],sum(g[2:5]),g[5],g[6]+g[7]]
        levels=buckets(levels)
        for r in ladder.values():
            r['levels']=buckets(r['levels'])
    team.update(levels=levels,ladder=list(ladder.values()))
    heading=f"{profile['count']} 人在册，高级及以上 {levels[1]+levels[2]} 人"
    detail=(f"{len(annual)} 个部门，{levels[0]} 名部门管理人员、{levels[3]} 名中级人员、{levels[4]} 名初级及以下人员。"
            if company else f"2026 年重点为{annual[0]['current']}。2027 年重点为{annual[0]['next']}。")
    if work['initiatives']:
        detail=v2_current_posts(db,team,staffing,structure)+detail
        heading=staffing['heading']
    profile.update(headline=heading,detail=detail,focus=0)
    if company:
        staffing.update(heading=heading,detail=detail)
    capability.update(heading=structure['heading'] if work['initiatives'] else heading,detail=detail)
    capability['tables']=[t for t in capability['tables'] if t['title'] not in
        ('同期任务与候选人','经办要求','本月交付','下月交付','重点工作','履职与交付')]
    if company:
        capability['tables'].insert(0,v2_table('独立履职','部门 在册 有独立履职记录',
            [(r['label'],r['count'],r['facts']['verified']) for r in insights['children']],
            '按有效主岗核对已通过验收的独立履职记录。'))


def v2_priorities(db,profile,path,branches):
    """Keep a department's direction separate from its individual delivery dates."""
    milestones=db.execute("""SELECT d.记录号,d.名称,p.方向,p.阶段目标,t.名称,t.承诺日
        FROM O14 p JOIN O31 t ON p.任务=t.记录号 AND p.责任部门=t.责任部门 AND p.关联职责=t.关联职责
        JOIN O13 h ON p.关联职责=h.记录号 AND p.责任部门=h.组织 JOIN O11 d ON d.记录号=p.责任部门
        WHERE p.责任部门 IN (SELECT 部门号 FROM v2_scope) AND p.规划期='2026年'
          AND DATE '2026-11-30' BETWEEN p.起日 AND p.止日 AND t.实际完成日 IS NULL
          AND t.状态='计划' AND t.承诺日 BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
        ORDER BY t.承诺日,d.记录号,t.记录号""").fetchall()
    if not milestones:return
    work=profile['insights']['work']
    tables=profile['sections'][2]['tables']
    if len(path)==1:
        targets={d['id']:path+[d['index']] for d in branches}
        agenda={}
        for key,dept,direction,goal,task,due in milestones:
            item=agenda.setdefault((key,direction),dict(label=dept,direction=direction,
                                  path=targets[key],due=due,count=0))
            item['count']+=1
        work['priorities']=list(agenda.values())
        tables.append(v2_table('部门重点工作','责任部门 重点工作 阶段目标 计划交付 承诺日',
            [row[1:] for row in milestones],'O14、O31 按部门和职责核对，按承诺日排序'))
    else:
        tables.append(v2_table('重点工作计划','重点工作 阶段目标 计划交付 承诺日',
            [row[2:] for row in milestones],'O14、O31 计划事项，完成后按成果核验'))
    transfers=db.execute("""SELECT p.名称,t.名称,t.承诺日,q.名称,u.名称,u.承诺日,h.交接条件
        FROM O28 h JOIN O31 t ON t.记录号=h.前置任务 JOIN O31 u ON u.记录号=h.接收任务
        JOIN O11 p ON p.记录号=t.责任部门 JOIN O11 q ON q.记录号=u.责任部门
        WHERE (p.记录号 IN (SELECT 部门号 FROM v2_scope) OR q.记录号 IN (SELECT 部门号 FROM v2_scope))
          AND t.状态='计划' AND u.状态='计划' AND t.实际完成日 IS NULL AND u.实际完成日 IS NULL
        ORDER BY t.承诺日,u.承诺日,h.记录号""").fetchall()
    if transfers:
        work['handoffs']=[dict(sender=a,receiver=b,due=due,requiredBy=end,condition=note)
            for a,_,due,b,_,end,note in transfers]
        tables.append(v2_table('交接条件','交付部门 前置事项 交付日 接收部门 后续事项 承诺日 交接材料',
            transfers,'O28 交接计划，日期为交付承诺，实际结果以验收记录为准'))


def v2_records(db, sql, args=()):
    cur=db.execute(sql,args)
    fields=[c[0] for c in cur.description]
    return [dict(zip(fields,r)) for r in cur.fetchall()]


def v2_hours(db, org):
    cohort = ("WHERE s.部门 IN (SELECT 部门号 FROM v2_scope)" if org else
              "WHERE m.员工 IN (SELECT 员工 FROM v2_scope)")
    series = db.execute(f"""SELECT m.月份,sum(m.核实工作小时),sum(m.应出勤小时-m.休假小时),
               sum(m.批准加班小时),count(*)
        FROM E61 m JOIN O41 s ON m.标准=s.记录号
        {cohort} AND s.月份=m.月份 AND m.状态='已核' AND s.确认='已核' GROUP BY 1 ORDER BY 1""").fetchall()
    if not series:
        return v2_section("工时投入" if org else "工作投入", "本期暂无核实工时",
                          "待核对出勤与班制。" if org else "本期无完整出勤周期。", [], [])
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


def v2_recent_team(db, count, outside, independent, vacant):
    # Retain today's department boundary but resolve primary assignments at each period end.
    last, year = db.execute("""WITH dates AS (
        SELECT DATE '2026-10-31' AS d UNION ALL SELECT DATE '2025-11-30'
      ), totals AS (
        SELECT d,count(DISTINCT p.员工) n FROM dates
        LEFT JOIN (SELECT a.员工,a.起日,a.止日 FROM E21 a
          JOIN O21 s ON s.记录号=a.岗位额度
          WHERE a.关系='主岗' AND s.部门 IN (SELECT 部门号 FROM v2_scope)) p
          ON p.起日<=d AND (p.止日 IS NULL OR p.止日>=d) GROUP BY d)
      SELECT max(n) FILTER (d=DATE '2026-10-31'),min(n) FILTER (d=DATE '2025-11-30') FROM totals""").fetchone()
    jobs = db.execute("""SELECT j.序列,count(*) n FROM v2_scope v JOIN O12 j
        ON v.岗位号=j.记录号 GROUP BY 1 ORDER BY n DESC,1""").fetchall()
    ages = db.execute("""SELECT countif(出生年月>(SELECT strftime(d - INTERVAL 35 YEAR,'%Y-%m') FROM v2_asof)),countif(出生年月 BETWEEN (SELECT strftime(d - INTERVAL 45 YEAR + INTERVAL 1 MONTH,'%Y-%m') FROM v2_asof) AND (SELECT strftime(d - INTERVAL 35 YEAR,'%Y-%m') FROM v2_asof)),
          countif(出生年月<=(SELECT strftime(d - INTERVAL 45 YEAR,'%Y-%m') FROM v2_asof)) FROM E11 WHERE 记录号 IN (SELECT 员工 FROM v2_scope)""").fetchone()
    return dict(last=last or None, year=year or None, series=jobs, independent=independent,
                outside=outside, younger=ages[0], ages=ages, vacant=vacant,
                ageUnknown=count-sum(ages))


def v2_recent_work(db, requirements, gap, peak, monthly):
    # The work deadline, the staffing window and the acceptance date answer different questions.
    this_month=db.execute("""SELECT t.名称,d.名称,t.承诺日,t.实际完成日,
          CASE WHEN t.实际完成日<=t.承诺日 AND bool_and(e.结果='通过' AND e.验收日<=t.承诺日)
            THEN '按期验收'
            WHEN t.实际完成日<=t.承诺日 AND bool_and(coalesce(e.结果 IN ('通过','有条件通过') AND e.验收日<=t.承诺日,false))
              AND bool_or(e.结果='有条件通过') THEN '有条件通过'
            ELSE '未按期验收' END state
        FROM O31 t JOIN O11 d ON t.责任部门=d.记录号 LEFT JOIN E51 e ON e.任务=t.记录号
        WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope) AND t.状态<>'取消'
         AND t.承诺日 BETWEEN DATE '2026-11-01' AND DATE '2026-11-30'
        GROUP BY t.记录号,t.名称,d.名称,t.承诺日,t.实际完成日 ORDER BY state DESC,t.名称""").fetchall()
    due=len(this_month)
    met=sum(r[-1]=="按期验收" for r in this_month)
    upcoming_rows = db.execute("""SELECT t.名称,t.开始日,t.承诺日,d.名称 FROM O31 t
        JOIN O11 d ON d.记录号=t.责任部门
        WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope) AND t.状态<>'取消'
          AND t.实际完成日 IS NULL AND t.承诺日 BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
        ORDER BY t.承诺日,t.记录号""").fetchall()
    upcoming=len(upcoming_rows)
    next_due=upcoming_rows[0][2] if upcoming_rows else None
    focus=[r for r in requirements if peak and r["起日"]<=peak<=r["止日"]]
    strategy=[]
    if monthly:
        strategy=db.execute("""SELECT DISTINCT p.方向,p.阶段目标,p.规划期
            FROM O14 p JOIN O31 t ON t.责任部门=p.责任部门 AND t.记录号=p.任务 AND t.关联职责=p.关联职责
            JOIN O13 h ON h.记录号=t.关联职责 AND h.组织=p.责任部门
            WHERE p.责任部门 IN (SELECT 部门号 FROM v2_scope) AND p.规划期 IN ('十五五','2026年')
            AND DATE '2026-11-30' BETWEEN p.起日 AND p.止日
            AND t.实际完成日 IS NULL AND t.状态<>'取消' AND t.承诺日=?""",[next_due]).fetchall()
    direction,goal,period=strategy[0] if len(strategy)==1 else (None,None,None)
    return this_month, dict(conditions=[r[0] for r in this_month if r[-1]=='有条件通过'],direction=direction,goal=goal,period=period,due=due,met=met,upcoming=upcoming,nextDue=next_due,items=upcoming_rows,
                gap=gap,overlap=peak,required=sum(r["最少人数"] for r in focus),
                until=min((r["止日"] for r in focus),default=None),
                specialty=list(dict.fromkeys(r["专长"] for r in focus)))


def v2_recent_run(db, level):
    # Aggregate across a standard cohort first. A sum of department ratios overweights small teams.
    monthly = db.execute("""SELECT m.月份,sum(m.核实工作小时),sum(m.应出勤小时-m.休假小时),
          sum(m.休假小时),sum(m.批准加班小时),count(DISTINCT m.员工),count(*)
        FROM E61 m JOIN O41 s ON s.记录号=m.标准
        WHERE s.部门 IN (SELECT 部门号 FROM v2_scope) AND s.月份=m.月份
          AND s.确认='已核' AND m.状态='已核' AND m.月份 BETWEEN '2025-11' AND '2026-11'
        GROUP BY 1 ORDER BY 1""").fetchall()
    months={r[0]:r for r in monthly}
    def pct(m):
        a=months.get(m)
        if a and a[2] and a[2]>0:
            return 100*float(a[1])/float(a[2])
        return None
    now=pct('2026-11')
    def delta(m):
        b=pct(m)
        return None if b is None or now is None else round(now-b,2)
    def value(m,i):
        return months[m][i] if m in months else None
    trend=[]
    for m in range(6,12):
        key=f"2026-{m:02d}"
        val=pct(key)
        trend.append((key,None if val is None else round(val,2)))
    # Use the approved department for each period, independent of shift pattern.
    end=trend[-1][0]
    start=end[:4]+'-01'
    valid=[r for r in monthly if start<=r[0]<=end and r[2]>0]
    year=round(100*float(sum(r[1] for r in valid))/float(sum(r[2] for r in valid)),2) if valid else None
    group_year=db.execute("""SELECT round(100*sum(m.核实工作小时)/nullif(sum(m.应出勤小时-m.休假小时),0),2)
      FROM E61 m JOIN O41 p ON p.记录号=m.标准 AND m.月份=p.月份
      WHERE p.确认='已核' AND m.状态='已核' AND p.月份 BETWEEN ? AND ?""",[start,end]).fetchone()[0]
    rank,peers,positions=None,0,[]
    if level!='集团':
        positions=db.execute("""WITH units AS (SELECT 记录号 AS 部门号,上级 AS 单位号 FROM O11),
          rates AS (SELECT p.月份 mon,CASE WHEN ?='部门' THEN p.部门 ELSE u.单位号 END org,
              100*sum(m.核实工作小时)/nullif(sum(m.应出勤小时-m.休假小时),0) rt
            FROM E61 m JOIN O41 p ON p.记录号=m.标准 AND m.月份=p.月份
            LEFT JOIN units u ON u.部门号=p.部门
            WHERE m.状态='已核' AND p.确认='已核' AND p.月份 BETWEEN ? AND ?
            GROUP BY 1,2 HAVING sum(m.应出勤小时-m.休假小时)>0 AND org IS NOT NULL),
          leaders AS (SELECT mon,org,rank() OVER(PARTITION BY mon ORDER BY rt DESC) pos,
              count(*) OVER(PARTITION BY mon) n FROM rates)
          SELECT mon,pos,n FROM leaders WHERE org IN
            (SELECT CASE WHEN ?='部门' THEN 部门号 ELSE 单位号 END FROM v2_scope)
          ORDER BY mon""",[level,start,end,level]).fetchall()
        if positions and positions[-1][0]==end and now is not None:
            rank,peers=positions[-1][1:]
    trips, last_trips=db.execute("""SELECT countif(起日<=DATE '2026-11-30' AND 止日>=DATE '2026-11-01'),
         countif(起日<=DATE '2026-10-31' AND 止日>=DATE '2026-10-01')
         FROM E63 WHERE 结果<>'取消' AND 员工 IN (SELECT 员工 FROM v2_scope)""").fetchone()
    follow=[] if level!="部门" else db.execute("""SELECT m.员工,v.姓名,sum(m.批准加班小时) h,
        sum(m.批准加班小时) FILTER(m.月份='2026-11')
        FROM E61 m JOIN v2_scope v USING(员工) JOIN O41 s ON m.标准=s.记录号
        WHERE m.月份 BETWEEN '2026-09' AND '2026-11' AND m.状态='已核' AND s.确认='已核'
        GROUP BY m.员工,v.姓名 HAVING count(DISTINCT m.月份)=3 AND h>0
        ORDER BY h DESC,1 LIMIT 3""").fetchall()
    return dict(level=level,trend=trend,change=delta('2026-10'),yearChange=delta('2025-11'),
                rank=rank,peers=peers,positions=positions,yearAverage=year,groupYear=group_year,yearMonths=len(valid),leave=value('2026-11',3),lastLeave=value('2026-10',3),
                travel=trips,lastTravel=last_trips,hours=value('2026-11',1),net=value('2026-11',2),
                extra=value('2026-11',4),follow=follow)


def v2_board_facts(db, profile, path, labels, supplemental):
    """Aggregate once per primary position. Keep workforce, deadline and scheduling denominators separate."""
    insights = profile["insights"]
    roles = v2_records(db, """WITH validated AS (
        SELECT DISTINCT a.员工 FROM E35 k JOIN E24 x ON x.记录号=k.分工
        JOIN E21 a ON a.记录号=x.任职 JOIN E51 f ON f.记录号=k.成果 AND f.任务=x.任务
        WHERE k.结论='独立完成' AND k.介入 IN ('无','例行复核') AND f.结果='通过'
          AND x.角色 IN ('主办','牵头')
      ), hours AS (
        SELECT m.员工, count(DISTINCT m.月份) FILTER(WHERE
          100*m.核实工作小时>110*(m.应出勤小时-m.休假小时))=3 sustained,
          bool_or(m.月份='2026-11' AND 100*m.核实工作小时>110*(m.应出勤小时-m.休假小时)) high
        FROM E61 m JOIN O41 s ON s.记录号=m.标准 AND s.月份=m.月份
        WHERE m.月份 BETWEEN '2026-09' AND '2026-11' AND s.确认='已核' AND m.状态='已核'
          AND m.应出勤小时>m.休假小时 GROUP BY 1
      ), trips AS (
        SELECT 员工,countif(起日<='2026-11-30' AND 止日>='2026-11-01') times_n,
               countif(起日<='2026-10-31' AND 止日>='2026-10-01') before_n
        FROM E63 WHERE 结果<>'取消' GROUP BY 1
      ), members AS (
        SELECT v.员工,a.岗位额度,v.新人,e.性别,e.出生年月,k.员工 IS NOT NULL checked,
               h.high,h.sustained,t.times_n,t.before_n FROM v2_scope v JOIN E21 a ON v.任职=a.记录号
        JOIN E11 e ON v.员工=e.记录号 LEFT JOIN validated k ON k.员工=v.员工
        LEFT JOIN hours h ON h.员工=v.员工 LEFT JOIN trips t ON t.员工=v.员工
      )
      SELECT z.部门 dept,d.上级 parent,j.记录号 job,j.名称 AS label,z.核定人数 AS slots,z.冻结人数 frozen,
        z.是否关键='是' critical,count(m.员工) AS n,count(*) FILTER(WHERE m.出生年月>(SELECT strftime(d - INTERVAL 35 YEAR,'%Y-%m') FROM v2_asof)) young,
        count(*) FILTER(WHERE m.出生年月 BETWEEN (SELECT strftime(d - INTERVAL 45 YEAR + INTERVAL 1 MONTH,'%Y-%m') FROM v2_asof) AND (SELECT strftime(d - INTERVAL 35 YEAR,'%Y-%m') FROM v2_asof)) middle_n,
        count(*) FILTER(WHERE m.出生年月<=(SELECT strftime(d - INTERVAL 45 YEAR,'%Y-%m') FROM v2_asof)) senior,count(*) FILTER(WHERE m.性别='男') men,count(*) FILTER(WHERE m.性别='女') women,
        count(*) FILTER(WHERE m.新人) fresh,count(*) FILTER(WHERE m.checked) verified,count(*) FILTER(WHERE m.high) high,
        count(*) FILTER(WHERE m.sustained) sustained,count(*) FILTER(WHERE m.times_n>=3) frequent,
        coalesce(sum(m.times_n),0) travel,coalesce(sum(m.before_n),0) previous
      FROM O21 z JOIN O11 d ON z.部门=d.记录号 JOIN O12 j ON j.记录号=z.岗位
      LEFT JOIN members m ON m.岗位额度=z.记录号 WHERE z.部门 IN (SELECT 部门号 FROM v2_scope)
      AND z.起日<=(SELECT d FROM v2_asof) AND (z.止日 IS NULL OR z.止日>=(SELECT d FROM v2_asof))
      GROUP BY z.记录号,z.部门,d.上级,j.记录号,j.名称,z.核定人数,z.冻结人数,z.是否关键
      ORDER BY z.部门,z.记录号""")
    members = {}
    if supplemental:
        members = {dept:(total,n) for dept,total,n in db.execute("""SELECT 部门,统计人数,党员人数 FROM O27
            WHERE 部门 IN (SELECT 部门号 FROM v2_scope)
            QUALIFY row_number() OVER(PARTITION BY 部门 ORDER BY 月份 DESC)=1""").fetchall()}
    # A missed acceptance is historical. A future overlap is a warning even if this month is on time.
    tasks = v2_records(db, """WITH nominated AS (
          SELECT DISTINCT r.任务 task_id,a.员工 eid,r.起日 starts,r.止日 ends
          FROM O33 a JOIN O32 r ON r.记录号=a.需求 JOIN O31 t ON t.记录号=r.任务
          WHERE a.调度='拟派' AND t.状态<>'取消' AND t.实际完成日 IS NULL
            AND r.止日>='2026-12-01' AND r.起日<='2026-12-31'
        ), conflict AS (
          SELECT DISTINCT a.task_id FROM nominated a JOIN nominated b
          ON a.task_id<>b.task_id AND a.eid=b.eid AND a.starts<=b.ends AND a.ends>=b.starts
        )
        SELECT t.责任部门 dept,t.名称 AS label,t.承诺日 AS deadline,c.task_id IS NOT NULL AS clash,
          t.承诺日<='2026-11-30' AS past, coalesce(t.实际完成日<=t.承诺日 AND
          bool_and(coalesce(e.结果='通过' AND e.验收日<=t.承诺日,false)),false) AS ok
        FROM O31 t LEFT JOIN E51 e ON e.任务=t.记录号 LEFT JOIN conflict c ON c.task_id=t.记录号
        WHERE t.责任部门 IN (SELECT 部门号 FROM v2_scope) AND t.状态<>'取消'
          AND (t.承诺日 BETWEEN '2026-11-01' AND '2026-11-30' OR
               (t.承诺日 BETWEEN '2026-12-01' AND '2026-12-31' AND t.实际完成日 IS NULL))
        GROUP BY t.记录号,t.责任部门,t.名称,t.承诺日,t.实际完成日,c.task_id
        ORDER BY t.承诺日,t.记录号""")
    for role in roles:
        balance=role['slots']-role['frozen']-role['n']
        role.update(short=max(balance,0),over=max(-balance,0))
    def summarize(rows, count, leaf=False):
        departments = {r['dept'] for r in rows}
        def total(key):
            return sum(r[key] for r in rows)
        if total('n')!=count:
            raise ValueError('Active position total does not match primary assignments')
        present=[members[d] for d in departments if d in members]
        party=None
        if len(present)==len(departments) and all(n==sum(r['n'] for r in rows if r['dept']==d)
              and 0<=p<=n for d,(n,p) in members.items() if d in departments):
            party=sum(p for _,p in present)
        current=[t for t in tasks if t['dept'] in departments]
        late=[t for t in current if t['past'] and not t['ok']]
        upcoming=[t for t in current if not t['past']]
        clashes=[t for t in upcoming if t['clash']]
        def first(items):
            return [items[0]['label'],items[0]['deadline']] if items else None
        result={key:total(key) for key in ('slots','frozen','short','over','fresh','verified',
                'high','sustained','travel','previous','frequent','women','men')}
        result.update(jobs=len({r['job'] for r in rows}),critical=sum(r['short'] for r in rows if r['critical']),
            ages=[total('young'),total('middle_n'),total('senior')],party=party,
            conflicts=len(clashes),late=first(late),next=first(upcoming),conflict=first(clashes),
            near=sum(t['deadline'].day<=7 for t in upcoming))
        if leaf:
            result['roles']=[{k:v for k,v in r.items() if k not in ('dept','parent','job','men','women')}
                             for r in rows]
        return result

    facts=summarize(roles,profile['count'],len(path)==2)
    for row in insights.get('children',[]):
        code=labels[row['path'][-1]]['id']
        child=summarize([r for r in roles if r['dept' if path else 'parent']==code],row['count'])
        row['facts']=child
    facts['groupRate']=db.execute("""SELECT round(100*sum(m.核实工作小时)/nullif(sum(m.应出勤小时-m.休假小时),0),2)
        FROM E61 m JOIN O41 s ON s.记录号=m.标准 AND s.月份=m.月份
        WHERE s.确认='已核' AND m.状态='已核' AND m.月份='2026-11'""").fetchone()[0]
    insights['facts']=facts
    if len(path)==2:
        if facts['sustained']!=insights['run']['sustained'] or facts['verified']!=insights['team']['independent']:
            raise ValueError('Department evidence mismatch')
        view=[(r['label'],r['n'],r['young'],r['middle_n'],r['senior'],r['fresh']) for r in facts['roles']]
        profile['sections'][1]['tables'].append(v2_table('年龄与梯队','岗位 在册 35岁以下 35至44岁 45岁及以上 近三年新入职',
            view,'E11 出生年月及首入集团日，E21 有效主岗'))
        profile['sections'][3]['tables'].append(v2_table('岗位负荷','岗位 在册 高负荷 持续三月 出差次数 频繁出差人数',
            [(r['label'],r['n'],r['high'],r['sustained'],r['travel'],r['frequent']) for r in facts['roles']],
            'E61 投入率超过 110%，E63 当月出差至少 3 次'))
    else:
        rows=insights['children']
        tier='部门' if path else '单位'
        profile['sections'][0]['tables'].append(v2_table('岗位核对',tier+' 岗位种类 核定 冻结 在册 岗位缺编 岗位超编',
            [(r['label'],a['jobs'],a['slots'],a['frozen'],r['count'],a['short'],a['over']) for r in rows for a in [r['facts']]],
            'O21 核定扣冻结后逐岗核对 E21，超缺不抵消'))
        profile['sections'][1]['tables'].append(v2_table('年龄与梯队',tier+' 在册 35岁以下 35至44岁 45岁及以上 近三年新入职',
            [(r['label'],r['count'],*r['facts']['ages'],r['facts']['fresh']) for r in rows],
            'E11 出生年月，E21 有效主岗'))
        section=profile['sections'][2]
        section['heading']=f"{facts['verified']:,} 人有独立履职记录"
        section['detail']=f"按同一任务的分工、独立完成记录和成果验收核对。{facts['conflicts']} 项下月任务拟派人选存在时间重叠。" if facts['conflicts'] else "按同一任务的分工、独立完成记录和成果验收核对。"
        section['tables'].insert(0,v2_table('履职与交付',tier+' 在册 独立履职人数 按期验收 未按期 下月交付 排期重叠',
            [(r['label'],r['count'],r['facts']['verified'],r['met'],r['due']-r['met'],r['upcoming'],r['facts']['conflicts']) for r in rows],
            'E24、E35、E51 按人去重。O32、O33 核对同人重叠拟派'))
        profile['sections'][3]['tables'].append(v2_table('负荷与出差',tier+' 本月高负荷 持续三月 本月出差 上月出差 频繁出差人数',
            [(r['label'],a['high'],a['sustained'],a['travel'],a['previous'],a['frequent']) for r in rows for a in [r['facts']]],
            '高负荷为投入率超过 110%，频繁出差为本月不少于 3 次'))
    for r in [*insights.get('children',[]),{'count':profile['count'],'facts':facts}]:
        a=r['facts']
        if a['party'] is not None and (r['count']<8 or min(a['party'],r['count']-a['party'])<3):
            a['party']=None


def v2_branches(db, path, labels, monthly, name, unit, level):
    """Aggregate from stable department keys, never a list of named staff."""
    # Only an approved movement ledger contains departures that are absent from today's directory.
    movement = """SELECT 部门,期初,期末,上年同期,入职,离职,调入-调出 AS 调整
        FROM O15 QUALIFY row_number() OVER(PARTITION BY 部门 ORDER BY 月份 DESC)=1""" if monthly else """
        SELECT z.部门,
            countif(a.起日<='2026-10-31' AND (a.止日 IS NULL OR a.止日>='2026-10-31')),
            countif(a.起日<=(SELECT d FROM v2_asof) AND (a.止日 IS NULL OR a.止日>=(SELECT d FROM v2_asof))),
            countif(a.起日<='2025-11-30' AND (a.止日 IS NULL OR a.止日>='2025-11-30')),
            NULL::INTEGER,NULL::INTEGER,0
        FROM E21 a JOIN O21 z ON a.岗位额度=z.记录号 WHERE a.关系='主岗' GROUP BY 1"""
    codes={node['id']:(pos,node['label'],node['count']) for pos,node in enumerate(labels)}
    entries=db.execute(f"""WITH links AS (
          SELECT DISTINCT 部门号 AS dept, CASE WHEN ? THEN 单位号 ELSE 部门号 END AS node FROM v2_scope
        ), moves(dept,before_n,after_n,year_n,hires,exits,adjust) AS ({movement}),
        staff AS (
          SELECT node,sum(before_n),sum(after_n),sum(year_n),sum(hires),sum(exits),sum(adjust)
          FROM links JOIN moves USING(dept) GROUP BY node
        ), tasks AS (
          SELECT node,t.记录号,t.承诺日,t.实际完成日,
            bool_and(e.结果='通过' AND e.验收日<=t.承诺日) verified
          FROM links JOIN O31 t ON t.责任部门=dept LEFT JOIN E51 e ON e.任务=t.记录号
          WHERE t.状态<>'取消' AND t.承诺日 BETWEEN DATE '2026-11-01' AND DATE '2026-12-31'
          GROUP BY node,t.记录号,t.承诺日,t.实际完成日
        ), delivery AS (
          SELECT node,countif(承诺日<='2026-11-30') due,
            countif(承诺日<='2026-11-30' AND 实际完成日<=承诺日 AND verified) met,
            countif(承诺日>'2026-11-30' AND 实际完成日 IS NULL) upcoming
          FROM tasks GROUP BY node
        ), effort AS (
          SELECT node,m.月份 month_id,100*sum(m.核实工作小时)/nullif(sum(m.应出勤小时-m.休假小时),0) rate
          FROM links JOIN O41 o ON o.部门=dept JOIN E61 m ON m.标准=o.记录号 AND m.月份=o.月份
          WHERE o.确认='已核' AND m.状态='已核' AND m.月份 IN ('2026-11','2026-10','2025-11')
          GROUP BY node,month_id
        ), rates AS (
          SELECT node,max(rate) FILTER(month_id='2026-11') now_r,max(rate) FILTER(month_id='2026-10') then_r,
            max(rate) FILTER(month_id='2025-11') year_r FROM effort GROUP BY node
        )
        SELECT staff.*,coalesce(due,0),coalesce(met,0),coalesce(upcoming,0),
               round(now_r,2),round(now_r-then_r,2),round(now_r-year_r,2)
        FROM staff LEFT JOIN delivery USING(node) LEFT JOIN rates USING(node) ORDER BY node""",[not path]).fetchall()
    children=[]
    prior_total=0
    for code,before,count,year,hires,exits,shift,due,met,upcoming,rate,delta,yoy in entries:
        if year is not None:
            prior_total+=year
        index,label,current=codes[code]
        if current!=count or (monthly and before+hires-exits+shift!=count):
            raise ValueError("Movement snapshot mismatch")
        children.append(dict(label=label,path=path+[index],count=count,change=count-before,year=None if year is None else count-year,
            hires=hires,exits=exits,transfers=shift,due=due,met=met,upcoming=upcoming,rate=rate,delta=delta,yoy=yoy))
    if len(children)!=len(labels):
        raise ValueError("Incomplete unit coverage")
    def total(key):
        return sum(row[key] for row in children)
    count=total("count")
    n=total("change")
    count_text=f"净增 {n} 人" if n>0 else f"净减 {-n} 人" if n<0 else "在册人数持平"
    tier="部门" if path else "单位"
    flow=(f"本月入职 {total('hires')} 人，离职 {total('exits')} 人。"
          if monthly else "未提供单独的入离职流水。")
    if path and monthly:
        flow+=f"跨单位净调入 {total('transfers'):+d} 人。"
    below=[r for r in children if r['due']>r['met']]
    increases=[r for r in children if (r["delta"] or 0)>.05]
    hours=v2_recent_run(db,level)
    current_rate=hours['trend'][-1][1]
    hours['follow']=[]
    peak=max((r for r in children if r['rate'] is not None),key=lambda r:r['rate'],default=None)
    due,met,upcoming=total('due'),total('met'),total('upcoming')
    sections=[
        v2_section("组织结构",f"{len(children)} 个直属{tier}，{count:,} 人在册",
            f"本月{count_text}。{flow}",[v2_table("组织规模",tier+" 月末在册 环比人数 同比人数",
              [(r["label"],r["count"],r["change"],r["year"]) for r in children],"月末有效主岗，同一层级汇总")],[]),
        v2_section("人员配置",f"本月{count_text}",flow,
            [v2_table("人员流动",tier+" 上月在册 入职 离职 净调入 净变化 本月在册",
                [(r["label"],r["count"]-r["change"],r["hires"],r["exits"],r["transfers"],r["change"],r["count"]) for r in children],
                "O15 人员流动月报" if monthly else "E21 月末主岗")],[]),
        v2_section("组织能力",f"{met} 项按期验收，{due-met} 项未按期验收",
            f"未按期验收涉及 {len(below)} 个{tier}。下月计划交付 {upcoming} 项。",
            [v2_table("重点工作",tier+" 本月到期 按期验收 未按期 按期率 下月交付",
                [(r["label"],r["due"],r["met"],r["due"]-r["met"],v2_rate(r["met"],r["due"]),r["upcoming"])
                 for r in sorted(children,key=lambda x:x["met"]-x["due"])],"O31 按任务去重，全部对应成果在承诺日内通过验收")],[]),
        v2_section("工时投入",f"{len(increases)} 个{tier}投入率较上月上升",
            f"{peak['label']}投入率最高，为 {peak['rate']:.1f}%。" if peak else "缺少可比工时。",
            [v2_table("工时对比",tier+" 投入率 环比（百分点） 同比（百分点）",
                [(r["label"],None if r["rate"] is None else f"{r['rate']:.1f}%",r["delta"],r["yoy"]) for r in children],
              "E61 核实工时除以扣除休假的应出勤小时")],[])]
    team=dict(last=count-n,year=prior_total,hires=total("hires") if monthly else None,
              exits=total("exits") if monthly else None,transfers=total("transfers"))
    work=dict(due=due,met=met,upcoming=upcoming)
    return dict(title=name,subtitle=unit or ("集团所属单位" if path else "集团汇总"),
        count=count,sections=sections,focus=2,headline=sections[2]["heading"],detail=sections[2]["detail"],
        insights=dict(team=team,work=work,run=hours,children=children),
        metrics=[["月末在册",f"{count:,} 人"],["净变化",f"{n:+d} 人"],["按期验收",f"{met}/{due} 项"],
                 ["工时投入率",f"{current_rate:.1f}%" if current_rate is not None else "待核"]])


def v2_planned_sections(db,count,fresh,checked,outside,work):
    """Use the department's plan, not a title match. Never treat a review as headcount."""
    def fetch(query):
        return db.execute(query).fetchall()
    assignments=fetch("""SELECT h.记录号,h.职责,j.名称,b.分工,b.交付责任
        FROM O13 h JOIN O16 b ON b.职责=h.记录号
        JOIN O21 a ON a.记录号=b.额度 AND a.部门=h.组织 JOIN O12 j ON j.记录号=a.岗位
        WHERE h.组织 IN (SELECT 部门号 FROM v2_scope) AND b.生效日<=(SELECT d FROM v2_asof)
        AND (b.止日 IS NULL OR b.止日>=(SELECT d FROM v2_asof)) ORDER BY b.记录号""")
    mapping=V2Groups(dict)
    for key,_,post,part,_ in assignments:
        mapping[key][part]=post
    tasks=fetch("""SELECT 类别,事项,年度目标,关联职责,部门分工 FROM O19
        WHERE 部门 IN (SELECT 部门号 FROM v2_scope) AND 年度=2026 ORDER BY 记录号""")
    apps=[(item,goal,*(mapping[key].get(k,'待核') for k in ('主责','配合','复核')))
          for kind,item,goal,key,_ in tasks if kind=='应用']
    bases=[(item,goal,scope) for kind,item,goal,_,scope in tasks if kind=='基础']
    positions=fetch("""WITH occupied AS (
          SELECT 岗位号,count(*) n,countif(新人) new_count,
          countif(新人 AND 参加工作日<首入集团日) experienced_count FROM v2_scope GROUP BY 1),
        targets AS (SELECT 岗位,max(规划人数) FILTER(WHERE 年度=2026) current_target,
          max(规划人数) FILTER(WHERE 年度=2027) next_target,max(规划人数) FILTER(WHERE 年度=2028) future_target
          FROM O18 WHERE 部门 IN (SELECT 部门号 FROM v2_scope) GROUP BY 1)
        SELECT j.名称,j.核心任务,j.交付物,t.current_target,coalesce(o.n,0),
          coalesce(o.new_count,0),coalesce(o.experienced_count,0),t.next_target,t.future_target
        FROM targets t JOIN O12 j ON j.记录号=t.岗位 LEFT JOIN occupied o ON o.岗位号=t.岗位
        ORDER BY t.岗位""")
    duties=[]
    for job,task,result,*_ in positions:
        primary=sum(row[2]==job for row in apps)
        assist=sum(job in row[3:] for row in apps)
        duties.append((job,task,result,primary,assist))
    first=max(duties,key=lambda r:r[3]+r[4])
    reviewer=max(duties,key=lambda r:sum(a[4]==r[0] for a in apps))
    reviews_by_role=sum(a[4]==reviewer[0] for a in apps)
    reporting=fetch("""SELECT s.员工,s.姓名,s.岗位,s.职务,l.姓名,l.职务,l.员工
        FROM O17 r JOIN v2_scope s ON s.任职=r.下属任职 JOIN v2_scope l ON l.任职=r.上级任职
        WHERE r.类型='行政' AND r.起日<=(SELECT d FROM v2_asof) AND (r.止日 IS NULL OR r.止日>=(SELECT d FROM v2_asof))
        ORDER BY l.员工,s.员工""")
    spans=V2Groups(list)
    leaders={}
    for employee,name,_,_,lead,role,key in reporting:
        spans[key].append((employee,name))
        leaders[key]=(role,lead)
    coverage=[(*leaders[key],len(team),'、'.join(name for _,name in team)) for key,team in spans.items()]
    roots=set(spans)-{r[0] for r in reporting}
    heading=f"{first[0]}参与 {first[3]+first[4]} 项应用"
    detail=(f"其中主责 {first[3]} 项，配合或复核 {first[4]} 项。"
            f"{reviewer[0]}承担 {reviews_by_role} 项复核，建议错开联调与验收高峰。")
    structure=v2_section("组织结构",heading,detail,[
        v2_table("岗位职责","岗位 主要职责 交付物 主责应用 其他参与",duties,"按年度行动方案核对岗位职责，数量按应用去重。"),
        v2_table("应用分工","年度应用 2026年目标 主责岗位 配合岗位 复核岗位",apps,"公司年度目标与部门分工，按应用逐项核对。"),
        v2_table("基础建设","建设事项 公司年度目标 部门分工",bases,"按年度落实方案核对八项基础建设和本部门分工。"),
        v2_table("权责明细","部门职责 岗位 分工 交付责任",[r[1:] for r in assignments],"按部门职责查岗位分工，项目关系不改变行政归属。"),
        v2_table("管理跨度","管理职责 负责人 直接汇报人数 直接汇报人",coverage,"只计直接行政汇报，未重复计入下一级人员。"),
        v2_table("直属关系","员工 岗位 职务 直属上级 上级职务",[r[:-1] for r in reporting],"点击姓名查看员工履历。",True)
    ],[["岗位类别",len(positions)],["年度应用",len(apps)],["基础建设",len(bases)]])
    readiness=fetch("""SELECT c.员工,c.姓名,p.关键职责,m.姓名,p.应备人数,p.接手时限,
        p.准备状态,b.安排,b.计划日,p.复核依据
        FROM O25 p JOIN O24 b ON b.记录号=p.接续安排 AND p.额度=b.额度
        JOIN v2_scope m ON m.任职=p.主办任职 JOIN v2_scope c ON c.员工=b.接续人
        WHERE p.盘点日<=DATE '2026-11-30' AND c.员工<>m.员工 ORDER BY p.记录号""")
    reviews=[(r[0],r[1],r[2],r[3],r[5],r[6],r[7],r[8]) for r in readiness]
    staff=[(j,plan,n,n-plan,new,experienced) for j,_,_,plan,n,new,experienced,_,_ in positions]
    years=[(j,now,nxt,nxt-now,later) for j,_,_,now,_,_,_,nxt,later in positions]
    target=sum(r[1] for r in staff)
    next_year=sum(r[2] for r in years)
    ready=sum(r[6]=='可接手' for r in readiness)
    unfilled=sum(max(0,r[1]-r[2]) for r in staff)
    headline=(f"{count} 人已达年度规划" if not unfilled and target==count else f"年度目标 {target} 人，在册 {count} 人")
    detail=f"{fresh} 名集团新人中，{outside} 人有更早的工作记录，其中 {checked} 人的履历已核实。"
    if work['gap'] and work.get('owner'):
        headline+=f"，同期联调仍缺 {work['gap']} 名经办人"
        start,finish=work["overlap"],work["until"]
        period=f"{start.month} 月 {start.day} 日至 "+(f"{finish.month} 月 " if finish.month!=start.month else "")+f"{finish.day} 日"
        detail=f"{period}，{work['conflicts']} 项联调都拟派{work['owner']}。"
        review=next((r for r in readiness if r[1]==work.get('backup') and r[7]=='授权评审'),None)
        if review:
            day=review[8]
            detail+=f"{review[1]}的{review[7]}在 {day.month} 月 {day.day} 日，建议另派已授权人员或错峰。"
    members=fetch("""SELECT 员工,姓名,岗位,职级,strftime(首入集团日,'%Y-%m'),CASE WHEN 新人 THEN '是' ELSE '否' END,
        CASE WHEN EXISTS (SELECT 1 FROM E14 e WHERE e.员工=s.员工 AND e.核验='已核') THEN '已核实'
        WHEN 参加工作日<首入集团日 THEN '待核实' ELSE '无更早记录' END FROM v2_scope s ORDER BY 岗位号,员工""")
    composition=fetch("""WITH edu AS (
        SELECT 员工,学历 FROM E12 WHERE 核验='已核' AND 结果='毕业' AND 结束月<=(SELECT strftime(d,'%Y-%m') FROM v2_asof)
        QUALIFY row_number() OVER(PARTITION BY 员工 ORDER BY CASE 学历 WHEN '博士研究生' THEN 1
        WHEN '硕士研究生' THEN 2 WHEN '本科' THEN 3 WHEN '大专' THEN 4 ELSE 5 END,结束月 DESC)=1),
        base AS (SELECT s.*,coalesce(学历,'待核') degree,
          floor(date_diff('month',try_cast(e.出生年月||'-01' AS DATE),(SELECT d FROM v2_asof))/12) age_years
          FROM v2_scope s JOIN E11 e ON e.记录号=s.员工 LEFT JOIN edu ON edu.员工=s.员工),
        facts AS (SELECT '年龄' AS part,CASE WHEN age_years<35 THEN '35 岁以下' WHEN age_years<45 THEN '35 至 44 岁'
          WHEN age_years>=45 THEN '45 岁及以上' ELSE '待核' END AS label,新人 FROM base
          UNION ALL SELECT '学历',degree,新人 FROM base UNION ALL SELECT '职级',职级,新人 FROM base)
        SELECT part,label,count(*),countif(新人),countif(NOT 新人) FROM facts GROUP BY 1,2 ORDER BY 1,3 DESC,2""")
    growth=sorted(years,key=lambda r:-r[3])
    staffing=v2_section("人员配置",headline,detail,[
        v2_table("岗位配置","岗位 年度规划 在册 差额 集团新人 其中有入职前经历",staff,
            f"差额为在册减规划。{fresh} 名集团新人中，{outside} 人有更早的工作记录，其中 {checked} 人已核实外部履历。"),
        v2_table("接续盘点","员工 拟接职责 现主办 接手时限 准备情况 安排 计划日",reviews,
            f"已盘点 {len(readiness)} 项关键职责，{ready} 项已有可接手人选。授权评审不增加在册人数，也不代表已获授权。",True),
        v2_table("接手依据","员工 拟接职责 准备情况 盘点依据",[(r[0],r[1],r[2],r[6],r[9]) for r in readiness],
            f"已盘点 {len(readiness)} 项关键职责，其中 {ready} 项已有可接手人选。",True),
        v2_table("年度规划","岗位 2026年 2027年 目标增量 2028年",years,
            f"行动方案第 58 页。2027 年目标 {next_year} 人，增长主要在{growth[0][0]}和{growth[1][0]}。目标增量不等于招聘人数。"),
        v2_table("人员构成","口径 分类 在册 集团新人 其他员工",composition,
            "按最高已核毕业学历统计，缺记录列为待核。年龄、学历、职级分别统计。"),
        v2_table("在册人员","员工 现岗位 职级 加入集团 集团新人 入集团前经历",members,
            f"{fresh} 名集团新人中 {outside} 人有更早工作记录，{checked} 人的外部履历已核实。",True)
    ],[["年度规划",target],["在册",count],["集团新人",fresh]])
    if len(roots)==1:
        root=next(iter(roots))
        branches=[(leaders[k][0],len(spans[k])) for k,_ in spans[root] if k in leaders]
        structure["hierarchy"]=dict(label=leaders[root][0],span=len(spans[root]),branches=branches,
                                    direct=len(spans[root])-len(branches))
    structure["basis"]="2026 年度方案 · 岗位分工与汇报关系"
    staffing["basis"]="2026 年 11 月末 · 人员、授权与排期"
    staffing["outlook"]=dict(current=target,next=next_year,roles=[(r[0],r[1],r[2]) for r in years])
    return structure,staffing


def v2_service_sections(db, count, fresh, positions, previous, people, annual=False):
    """Use active responsibilities for the org chart and active assignments for staffing."""
    duties=db.execute("""SELECT j.名称,h.职责,b.分工,j.核心任务,j.交付物
        FROM O13 h JOIN O16 b ON h.记录号=b.职责 JOIN O21 a ON b.额度=a.记录号 AND a.部门=h.组织
        JOIN O12 j ON j.记录号=a.岗位 WHERE h.组织 IN (SELECT 部门号 FROM v2_scope)
          AND DATE '2026-11-30' BETWEEN b.生效日 AND coalesce(b.止日,DATE '9999-12-31')
          AND DATE '2026-11-30' BETWEEN h.生效日 AND coalesce(h.止日,DATE '9999-12-31')
          AND DATE '2026-11-30' BETWEEN a.起日 AND coalesce(a.止日,DATE '9999-12-31')
        ORDER BY a.记录号,h.记录号""").fetchall()
    extra="" if annual else "s.交接材料,"
    links=db.execute(f"""SELECT p.名称,q.名称,s.业务范围,{extra}s.独立验证 FROM O26 s
        JOIN O11 p ON p.记录号=s.送测部门 JOIN O11 q ON q.记录号=s.测试部门
        WHERE s.生效日<=DATE '2026-11-30' AND (p.记录号 IN (SELECT 部门号 FROM v2_scope)
             OR q.记录号 IN (SELECT 部门号 FROM v2_scope)) ORDER BY s.记录号""").fetchall()
    reporting=db.execute("""SELECT s.员工,s.姓名,s.岗位,s.职务,l.姓名,l.职务,l.员工,l.岗位
        FROM O17 r JOIN v2_scope s ON s.任职=r.下属任职 JOIN v2_scope l ON l.任职=r.上级任职
        WHERE r.类型='行政' AND r.起日<=(SELECT d FROM v2_asof) AND (r.止日 IS NULL OR r.止日>=(SELECT d FROM v2_asof))
        ORDER BY l.职务='部门正职' DESC,l.员工,s.员工""").fetchall()
    spans=V2Groups(list)
    leads={}
    for eid,person,_,_,lead,role,key,job in reporting:
        spans[key].append((eid,person))
        leads[key]=(role,lead,job)
    roots=set(spans)-{r[0] for r in reporting}
    members=db.execute("""WITH declared AS (
           SELECT c.员工,string_agg(k.名称,'、' ORDER BY c.记录号) AS 登记技能
           FROM E32 c JOIN E31 k ON k.记录号=c.能力 JOIN v2_scope v ON v.员工=c.员工 GROUP BY c.员工)
        SELECT v.员工,v.姓名,v.岗位,v.职级,if(v.新人,'是','否'),d.登记技能 FROM v2_scope v
        LEFT JOIN declared d ON d.员工=v.员工 ORDER BY v.岗位号,v.员工""").fetchall()
    validated={r[0]:r[-1] for r in people}
    seats={p[2]:p for p in positions}
    jobs=list(dict.fromkeys(p[0] for p in duties))
    configs=[]
    for job in jobs:
        p=seats[job]
        assigned=[m for m in members if m[2]==job]
        configs.append((job,p[3]-p[4],p[5],p[6],sum(m[4]=='是' for m in assigned),
                        sum(m[0] in validated for m in assigned)))
    topics=len({d[1] for d in duties})
    desc='按岗位分配任务，直接汇报关系按行政任职核对。'
    if links and annual:
        desc=(f"独立验证{'、'.join(s[2] for s in links)}。" if len(links)>1
              else f"由{links[0][1]}独立验证{links[0][-1]}。")
    elif links:
        desc=(f"独立承接{'、'.join(s[0] for s in links)}的测试。各部门交付版本基线和自测结果。" if len(links)>1
              else f"由{links[0][1]}独立验证{links[0][4]}。送测时须提供{links[0][3]}。")
    tables=[v2_table("职责与岗位","岗位 部门职责 分工 核心工作 交付物",duties,"O13、O16、O21 岗位分工，按有效期核对")]
    if links:
        fields="送测部门 独立测试部门 服务系统 "+("" if annual else "交接材料 ")+"独立验证内容"
        tables.append(v2_table("送测与验收",fields,links,
                               "O26 系统测试分工。业务协作不改变行政归属。"))
    tables.extend([
        v2_table("管理跨度","管理职责 负责人 岗位 直接汇报人数 直接汇报人",
                 [(*leads[k],len(v),'、'.join(n for _,n in v)) for k,v in spans.items()],"O17 只计直接行政汇报"),
        v2_table("直属关系","员工 岗位 职务 直属上级 上级职务",[r[:6] for r in reporting],"O17、E21 当期有效任职",True)])
    org=v2_section("组织结构",f"{len(jobs)} 类岗位承担 {topics} 项职责",desc,tables,
                   [["岗位类别",len(jobs)],["部门职责",topics],["直属关系",len(reporting)]])
    if len(roots)==1:
        root=next(iter(roots))
        branches=[(leads[e][2]+' · '+n,len(spans[e])) for e,n in spans[root] if e in leads]
        org["hierarchy"]=dict(label=leads[root][2],span=len(spans[root]),branches=branches,
                              direct=len(spans[root])-len(branches))
    org["basis"]="部门职责与行政汇报"
    gaps=sum(max(0,p[-1]) for p in positions)
    gap=f"可补 {gaps} 人" if gaps else "现有岗位均已配齐"
    excess=sum(max(0,-p[-1]) for p in positions)
    if excess:
        gap=f'分岗缺 {gaps} 人、超 {excess} 人'
    note=f"其中 {fresh} 人近三年首次加入集团，{len(people)} 人有独立完成并通过验收的记录。"
    scarce=[r[0] for r in configs if r[2]>1 and r[-1]<2]
    if scarce:note+='、'.join(scarce)+'的独立履职记录不足两人，建议核查接续条件。'
    staff=v2_section("人员配置",f"在册 {count} 人，{gap}",note,[
        v2_table("岗位配置","岗位 可用名额 在册 差额 集团新人 有独立记录",configs,
                 "O21 核定扣除冻结。E21 在册按人去重。独立记录须有本人主办或牵头且验收通过的证据。"),
        v2_table("在册人员","员工 岗位 职级 集团新人 登记技能 独立验证",
                 [(*m,validated.get(m[0],'待核实')) for m in members],
                 "E32 本人登记，E24、E35、E51 交叉验证。点击姓名查看两次任务与实际贡献。",True)
    ]+[t for t in previous["tables"] if t["title"]!="岗位与编制" and t["rows"]],
        [["在册人数",count],["集团新人",fresh],["可补名额",gaps]])
    staff["basis"]="岗位编制与员工技能"
    return org,staff


def v2_org(db,name,unit,level,monthly,planned=False,exchange=False,annual=False):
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
        [v2_table("专业分布","岗位族 在册人数 集团新人",groups,"E11、E21、O12、O21 有效主岗"),
         v2_table("组织归属","单位 部门 在册人数 集团新人 岗位族数",org_rows,"O11 组织层级与当前主岗")],
        [["主岗人数",count],["集团新人",fresh],["岗位族",len(groups)]],[[f,n] for f,n,_ in groups[:6]])
    duties=db.execute("""SELECT d.名称,a.岗位族,a.职责,a.性质 FROM O13 a JOIN O11 d ON d.记录号=a.组织
       WHERE a.组织 IN (SELECT 部门号 FROM v2_scope) AND a.生效日<=(SELECT d FROM v2_asof)
       AND (a.止日 IS NULL OR a.止日>=(SELECT d FROM v2_asof)) ORDER BY a.记录号""").fetchall()
    structure["tables"].append(v2_table("组织职责","部门 岗位族 职责 性质",duties,"O13 在有效期内的职责"))
    if unit:
        survey=db.execute("""SELECT 轮次,主题,受邀,有效,正向,发布日 FROM E72
          WHERE 组织 IN (SELECT 部门号 FROM v2_scope) AND 有效>=8 AND 发布日<=DATE '2026-11-30'
          ORDER BY 发布日 DESC,记录号""").fetchall()
        if survey:
            structure["tables"].append(v2_table("部门匿名反馈","轮次 主题 受邀 有效 正向 发布日",survey,
                                               "E72 仅显示有效回答至少 8 份的群体汇总，无法回溯个人"))
    positions=db.execute("""WITH occupied AS (
         SELECT 岗位额度,count(*) n FROM E21 WHERE 关系='主岗' AND 起日<=(SELECT d FROM v2_asof)
           AND (止日 IS NULL OR 止日>=(SELECT d FROM v2_asof)) GROUP BY 1)
       SELECT u.名称,d.名称,j.名称,a.核定人数,a.冻结人数,coalesce(o.n,0),a.核定人数-a.冻结人数-coalesce(o.n,0) gap
       FROM O21 a JOIN O11 d ON a.部门=d.记录号 JOIN O11 u ON u.记录号=d.上级
       JOIN O12 j ON j.记录号=a.岗位 LEFT JOIN occupied o ON o.岗位额度=a.记录号
       WHERE a.部门 IN (SELECT 部门号 FROM v2_scope) AND a.起日<=(SELECT d FROM v2_asof)
        AND (a.止日 IS NULL OR a.止日>=(SELECT d FROM v2_asof)) ORDER BY gap DESC,1,2,3""").fetchall()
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
    detail+="补充计划按实际到岗确认。"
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
    this_month,work=v2_recent_work(db,requirements,gap,peak,monthly and not annual)
    if monthly:
        previous=db.execute("SELECT 期初,上年同期 FROM O15 WHERE 部门 IN (SELECT 部门号 FROM v2_scope) ORDER BY 月份 DESC LIMIT 1").fetchone()
    if main and unit:
        work.update(conflicts=len(conflicting),owner=main["姓名"],backup=alt["姓名"] if alt else None,checks=alt["missing"] if alt else [])
    has_responsibilities=exchange and db.execute("""SELECT EXISTS(SELECT 1 FROM O16 b JOIN O21 a ON a.记录号=b.额度
                                  WHERE a.部门 IN (SELECT 部门号 FROM v2_scope))""").fetchone()[0]
    if planned and db.execute("SELECT count(*) FROM O18 WHERE 年度=2026 AND 部门 IN (SELECT 部门号 FROM v2_scope)").fetchone()[0]:
        structure,staffing=v2_planned_sections(db,count,fresh,checked,outside,work)
    elif has_responsibilities:
        structure,staffing=v2_service_sections(db,count,fresh,positions,staffing,people,annual)
    if work["items"]:
        capability["tables"].append(v2_table("下月交付","任务 启动日 承诺日 责任部门",work["items"],"O31 未完成且未取消的下一月承诺"))
    skill_map=V2Groups(set)
    for employee,_,_,_,skills in people:
        for label in skills.split('、'):
            skill_map[label].add(employee)
    work["coverage"]=sorted(((name,len(ids)) for name,ids in skill_map.items()),
                            key=lambda k:(k[0] not in work["specialty"],-k[1],k[0]))
    if work["coverage"]:
        capability["tables"].append(v2_table("能力分布","已验证能力 独立履职人数",work["coverage"],"按履职人和能力去重"))
    if has_responsibilities:
        declared=V2Groups(set)
        for employee,label in db.execute("""SELECT s.员工,k.名称 FROM E32 a
                JOIN v2_scope s ON s.员工=a.员工 JOIN E31 k ON a.能力=k.记录号""").fetchall():
            declared[label].add(employee)
        compare=[(skill,len(declared[skill]),len(skill_map[skill]),len(declared[skill]-skill_map[skill]))
                 for skill in set(declared)|set(skill_map)]
        compare.sort(key=lambda r:(-r[3],-r[1],r[0]))
        capability["tables"].append(v2_table("技能核对","技能 登记人数 有独立记录 已登记待核实",compare,
            "E32 对照 E24、E35、E51。按人和技能去重。待核实表示还缺这项技能的独立履职证据。"))
    insights=dict(team=v2_recent_team(db,count,outside,len(people),vacant),
                  work=work,
                  run=v2_recent_run(db,level))
    if monthly:
        insights["team"].update(last=previous[0],year=previous[1])
        if annual:
            created=db.execute("""SELECT 生效日 FROM O11 WHERE 记录号 IN (SELECT 部门号 FROM v2_scope)
                AND 生效日>=(SELECT date_trunc('year',d) FROM v2_asof)""").fetchone()
            if created:
                insights["team"].update(year=None,formed=created[0].isoformat())
                insights["run"]["yearChange"]=None
    insights["team"].update(slots=slots,frozen=frozen,families=len(groups),
        openings=[(d,job,n) for _,d,job,_,_,_,n in gaps])
    if this_month:
        capability["tables"].append(v2_table("本月交付","任务 责任部门 承诺日 完成日 验收",this_month,"O31、E51 按任务核对承诺及全部验收记录"))
    sustained=db.execute("""SELECT v.员工,v.姓名,v.部门,
        max(rate) FILTER(WHERE 月份='2026-09'),max(rate) FILTER(WHERE 月份='2026-10'),
        max(rate) FILTER(WHERE 月份='2026-11')
      FROM v2_scope v JOIN (SELECT m.员工,m.月份,
        100*m.核实工作小时/nullif(m.应出勤小时-m.休假小时,0) rate
        FROM E61 m JOIN O41 s ON s.记录号=m.标准 WHERE m.状态='已核' AND s.确认='已核' AND m.应出勤小时>m.休假小时
        AND m.月份 BETWEEN '2026-09' AND '2026-11') a USING(员工)
      WHERE rate>110 GROUP BY 1,2,3 HAVING count(DISTINCT 月份)=3 ORDER BY 6 DESC,1""").fetchall()
    insights["run"]["sustained"]=len(sustained)
    if sustained:
        workload["tables"].append(v2_table("持续高负荷","员工 部门 9月投入率 10月投入率 11月投入率",
           [(e,n,d,*(f"{x:.1f}%" for x in rates)) for e,n,d,*rates in sustained],
           "连续三个月投入率超过 110%，供排班参考",True))
    if insights["run"]["follow"]:
        workload["tables"].append(v2_table("近期加班","员工 近三月合计 本月小时",
                  insights["run"]["follow"],"E61 连续三个月已核，按批准加班小时排序，最多列三名",True))
    return dict(title=name,insights=insights,subtitle=unit or ("集团所属单位" if name!="大连商品交易所集团" else "集团汇总"),
        count=count,newcomers=fresh,headline=head,detail=finding,
        sections=[structure,staffing,capability,workload],focus=2,
        metrics=[["主岗人数",f"{count:,}"],["集团新人",str(fresh)],["独立履职人数",str(len(people))],
                 ["通过验收",f"{passed}/{all_results}"]])

def v2_book_image(mime, photo):
    import base64
    if photo is None:
        return None
    if mime not in ("image/jpeg", "image/png") or len(photo)>2*1024*1024:
        raise ValueError("Unsupported portrait")
    return "data:"+mime+";base64,"+base64.b64encode(photo).decode("ascii")


def v2_book_photos(db, body):
    ids=body.get("ids")
    if (set(body)!={"op","ids"} or not isinstance(ids,list) or not 1<=len(ids)<=12
            or any(not isinstance(key,str) or len(key)!=11 for key in ids)
            or len(set(ids))!=len(ids)):
        raise ValueError("Invalid roster page")
    rows=db.execute("""SELECT r.员工,p.媒体类型,p.照片 FROM R01 r
           LEFT JOIN R02 p ON p.员工=r.员工 WHERE r.员工 IN (SELECT unnest(?))""",[ids]).fetchall()
    if len(rows)!=len(ids):
        raise ValueError("Outside the local roster")
    return {key:v2_book_image(mime,data) for key,mime,data in rows if data is not None}


def v2_book_person(db, who):
    """Keep original lines. A job history and a grade cannot establish personal evaluations."""
    row=db.execute("""SELECT b.原表行,b.基本信息,b.教育经历,b.工作经历,b.绩效,b.同名待核,p.媒体类型,p.照片
        FROM R01 b LEFT JOIN R02 p ON p.员工=b.员工 WHERE b.员工=?""",[who["员工"]]).fetchone()
    if row is None:
        return None
    number,basic,edu,history,perf,review,mime,image=row
    code=f"HB-{number:04d}"
    grade=who["职级"] if who["职级"] not in ("未登记","—") else None
    def lines(text):
        return [(str(i),s) for i,s in enumerate((text or '').splitlines(),1) if s.strip() and s.strip()!='—']
    education,work=lines(edu),lines(history)
    ratings=[]
    for line in (perf or '').splitlines():
        year,_,value=line.partition(" ")
        ratings.append((year,"" if value.strip() in ("","—") else value.strip()))
    facts=dict(number=code,grade=grade,basic=basic or "",education=edu or "",history=history or "",
               performance=perf or "",review=review,picture=v2_book_image(mime,image))
    ref="编号 "+code
    note="同名待核，按独立编号保留。" if review else ""
    basic_section=v2_section("基本信息",who["部门"]+(" · "+grade if grade else ""),
        note,[
            v2_table("任职信息","编号 所属部门 职级 同名核对",[(code,who["部门"],grade,"待核" if review else "")],ref),
            v2_table("基本资料","序号 内容",lines(basic),ref+" · 基本信息"),
            v2_table("教育经历","序号 经历",education,ref+" · 教育经历")],
        [["编号",code],["职级",grade],["教育经历",len(education) if education else None]])
    timeline=v2_section("关键历练",f"{len(work)} 段工作经历" if work else "未提供工作经历",
        "",
        [v2_table("工作经历","序号 日期与工作经历",work,ref+" · 工作经历")],[["经历条数",len(work) or None]])
    def missing(title,source):
        return v2_section(title,"暂无"+title+"记录","需有"+source+"才能判断。",[],[])
    achievement=v2_section("成就信息","年度绩效" if any(v for _,v in ratings) else "未登记绩效结果",
        "",[v2_table("绩效记录","年度 登记结果",ratings,ref+" · 绩效")],[])
    parts=[basic_section,timeline,missing("能力素质","技能申报、专业评审或履职验证记录"),
           missing("性格特点","经核实的行为记录"),achievement,missing("工作投入","出勤与工时记录"),
           missing("敬业度","已授权的回访资料")]
    return dict(title=who["姓名"],subtitle=who["单位"]+" / "+who["部门"],headline=basic_section["heading"],
        detail=note,metrics=[["编号",code],["职级",grade]],sections=parts,focus=0,bookRecord=facts)


def v2_direct_comparison(db, path, labels):
    """Project each source at its own grain before joining by direct organization."""
    key = '部门号' if path else '单位号'
    result = [{'label':node['label'], 'path':path+[i], 'count':node['count']}
              for i,node in enumerate(labels)]
    nodes = {node['id']:row for node,row in zip(labels,result)}
    db.execute(f"CREATE TEMP VIEW peer_members AS SELECT *, {key} AS peer FROM v2_scope")
    db.execute("CREATE TEMP VIEW peer_units AS SELECT DISTINCT peer,部门号 AS dept FROM peer_members")

    # Feitai changed departments in December. November effort and deliveries still
    # belong to the same company, but cannot be assigned to its new departments.
    db.execute("CREATE TEMP VIEW peer_history AS " + (
        "SELECT peer,dept FROM peer_units" if path else
        "SELECT 上级 AS peer,记录号 AS dept FROM O11 WHERE 上级 IN (SELECT peer FROM peer_units)"))

    def attach(sql):
        for rec in v2_records(db,sql):
            node=nodes[rec.pop('peer')]
            if node.keys() & rec.keys():
                raise ValueError('Duplicate comparison metric')
            node.update(rec)

    attach("""SELECT peer,count(distinct 部门号) AS groups_n,
        countif(新人) FILTER (WHERE 首入集团日 IS NOT NULL) AS fresh,
        countif(e.出生年月>(SELECT strftime(d - INTERVAL 35 YEAR,'%Y-%m') FROM v2_asof)) AS young,
        countif(e.出生年月<=(SELECT strftime(d - INTERVAL 45 YEAR,'%Y-%m') FROM v2_asof)) AS older,
        countif(职级 IN ('初级','助理级')) AS junior,countif(职级='中级') AS middle_n,
        countif(职级 IN ('专家级','资深级','执行级','高级','资深')) AS senior,
        countif(a.员工 IS NULL) AS present_n
        FROM peer_members s JOIN (SELECT 记录号,出生年月 FROM E11) e ON s.员工=e.记录号 LEFT JOIN (SELECT DISTINCT 员工 FROM E65
          WHERE 类型='产假' AND 起日<=(SELECT d FROM v2_asof) AND (止日 IS NULL OR 止日>=(SELECT d FROM v2_asof))) a USING(员工)
        GROUP BY peer""")
    attach("""SELECT peer,sum(z.核定人数-z.冻结人数) AS slots
        FROM peer_units b JOIN O21 z ON z.部门=b.dept
        WHERE z.起日<=(SELECT d FROM v2_asof) AND (z.止日 IS NULL OR z.止日>=(SELECT d FROM v2_asof))
        GROUP BY peer""")
    attach("""WITH latest AS (SELECT * FROM O15 WHERE 月份<='2026-12'
          QUALIFY row_number() OVER(PARTITION BY 部门 ORDER BY 月份 DESC)=1)
        SELECT peer,max(月份) AS move_month,sum(期初) AS before_n,sum(期末) AS after_n,
          sum(入职) AS hires,sum(离职) AS exits,sum(调入-调出) AS transfers,
          CASE WHEN count(上年同期)=count(*) THEN sum(上年同期) END AS prior_year
        FROM peer_units LEFT JOIN latest ON dept=部门 GROUP BY peer
        HAVING count(期末)=count(*) AND min(月份)=max(月份)""")
    attach("""WITH claims AS (
        SELECT peer,s.员工,r.能力,s.职级,e.自评 FROM peer_members s
        JOIN O22 r ON r.岗位=s.岗位号 AND r.要求='必需'
        LEFT JOIN E32 e ON e.能力=r.能力 AND e.员工=s.员工 AND e.申报日<=(SELECT d FROM v2_asof)
        WHERE s.职级 NOT IN ('部门级','部门管理')
        QUALIFY row_number() OVER(PARTITION BY s.员工,r.能力 ORDER BY e.申报日 DESC,e.记录号 DESC)=1
      ), people AS (
        SELECT peer,员工,bool_or(自评 IS NULL) incomplete,
          bool_or(自评='了解' OR (职级 NOT IN ('初级','助理级') AND 自评='熟悉')) below_n
        FROM claims GROUP BY peer,员工)
      SELECT peer,count(*) AS assessed,countif(below_n) AS gap,countif(incomplete) AS unregistered
      FROM people GROUP BY peer""")
    # Hours follow the department responsible for the confirmed month, not a later transfer.
    attach("""WITH hours AS (
        SELECT peer,m.员工,m.月份,m.核实工作小时 used_h,m.应出勤小时-m.休假小时 capacity
        FROM peer_history b JOIN O41 o ON o.部门=b.dept JOIN E61 m ON m.标准=o.记录号 AND m.月份=o.月份
        WHERE o.确认='已核' AND m.状态='已核' AND m.月份 IN ('2025-11','2026-09','2026-10','2026-11')
      ), amounts AS (
        SELECT peer,月份,sum(used_h) actual_h,sum(capacity) capacity_h FROM hours GROUP BY 1,2
      ), people AS (
        SELECT peer,员工,count(distinct 月份) FILTER (WHERE 月份>='2026-09' AND capacity>0 AND 100*used_h>110*capacity) AS pressure,
          bool_or(月份='2026-11' AND capacity>0 AND 100*used_h>110*capacity) high_n
        FROM hours GROUP BY 1,2 HAVING bool_or(月份='2026-11' AND capacity>0)
      ), loads AS (
        SELECT peer,count(*) covered,countif(high_n) high_n,countif(pressure=3) sustained FROM people GROUP BY 1
      )
      SELECT a.peer,covered,high_n,sustained,cast(a.actual_h AS DOUBLE) AS hours_n,cast(a.capacity_h AS DOUBLE) available,
        b.actual_h::DOUBLE AS last_hours,b.capacity_h::DOUBLE AS last_capacity,
        c.actual_h::DOUBLE AS year_hours,c.capacity_h::DOUBLE AS year_capacity,
        100*b.actual_h/nullif(b.capacity_h,0) AS last_rate,100*c.actual_h/nullif(c.capacity_h,0) AS prior_rate
      FROM amounts a JOIN loads USING(peer)
      LEFT JOIN amounts b ON b.peer=a.peer AND b.月份='2026-10'
      LEFT JOIN amounts c ON c.peer=a.peer AND c.月份='2025-11'
      WHERE a.月份='2026-11' AND a.capacity_h>0""")
    attach("""SELECT peer,countif(trips>=3) frequent FROM (
        SELECT peer,s.员工,count(t.记录号) trips FROM peer_history b JOIN O41 o ON o.部门=b.dept
        JOIN E61 s ON s.标准=o.记录号 AND s.月份=o.月份 LEFT JOIN E63 t
        ON s.员工=t.员工 AND t.结果<>'取消' AND t.起日<='2026-11-30' AND t.止日>='2026-11-01'
        WHERE o.确认='已核' AND s.状态='已核' AND s.月份='2026-11'
        GROUP BY 1,2) GROUP BY peer""")
    attach("""WITH work AS (
        SELECT peer,t.记录号,t.名称,t.类型,t.承诺日,t.实际完成日,
          bool_and(coalesce(e.结果 IN ('通过','有条件通过') AND e.验收日<=t.承诺日,false))
          AND bool_or(e.结果='有条件通过') AND t.实际完成日<=t.承诺日 AS conditional_ok,
          bool_and(coalesce(e.结果='通过' AND e.验收日<=t.承诺日,false)) accepted
        FROM peer_history b JOIN O31 t ON b.dept=t.责任部门 LEFT JOIN E51 e ON e.任务=t.记录号
        WHERE t.状态<>'取消' AND t.承诺日 BETWEEN '2026-11-01' AND '2026-12-31'
        GROUP BY peer,t.记录号,t.名称,t.类型,t.承诺日,t.实际完成日)
      SELECT peer,countif(承诺日<='2026-11-30') AS due,
        countif(承诺日<='2026-11-30' AND 实际完成日<=承诺日 AND accepted) AS met,
        countif(承诺日<='2026-11-30' AND conditional_ok) AS conditional,
        list(名称 ORDER BY 承诺日,记录号) FILTER(WHERE 承诺日<='2026-11-30' AND conditional_ok) AS conditions,
        list(名称 ORDER BY 承诺日,记录号) FILTER(WHERE 承诺日<='2026-11-30' AND NOT coalesce(实际完成日<=承诺日 AND (accepted OR conditional_ok),false)) AS outstanding,
        first(名称 ORDER BY 承诺日,记录号) FILTER(WHERE 承诺日>'2026-11-30' AND 实际完成日 IS NULL) AS next_item,
        countif(承诺日>'2026-11-30' AND 实际完成日 IS NULL) AS upcoming,
        countif(承诺日<='2026-11-30' AND 类型 IN ('项目','专项')) AS projects
      FROM work GROUP BY peer""")
    if path:
        attach("""SELECT peer,max(方向) FILTER(WHERE 年度=2026) AS priority,
                 max(方向) FILTER(WHERE 年度=2027) AS outlook
            FROM peer_units JOIN O14 ON 责任部门=dept GROUP BY 1""")
        attach("""SELECT peer,中级参考 AS target_mid,正职计划+副职计划 AS manager_plan
            FROM peer_units JOIN O30 ON 部门=dept WHERE 基准日=(SELECT d FROM v2_asof)""")
    attach("""SELECT peer,countif(职务 IN ('部门正职','总监','部门副职','副总监')) AS managers
              FROM peer_members GROUP BY peer""")
    for row in result:
        if 'before_n' in row and (row.pop('after_n')!=row['count'] or
                row['before_n']+row['hires']-row['exits']+row['transfers']!=row['count']):
            raise ValueError('Comparison headcount mismatch')
        # The imported head office book has only an employee roster. Its placeholders
        # must not be interpreted as an approved quota, on-duty count or zero trips.
        if 'slots' not in row:
            for name in ('managers','present_n','frequent','junior','middle_n','senior','fresh'):
                row.pop(name,None)
    return result


def v2_book_organization(db, path, name, unit, units, tree):
    """The current book has no prior snapshots, staffing targets or time records."""
    level="集团" if not path else "本部" if len(path)==1 else "分组"
    stats=db.execute("""SELECT a.部门号,count(*),count(p.员工),
             count(b.教育经历),count(b.工作经历),count(*) FILTER (WHERE b.同名待核),
             countif(b.员工 is not null and a.职级 not in ('未登记','—'))
             FROM v2_scope a LEFT JOIN R01 b ON a.员工=b.员工 LEFT JOIN R02 p ON a.员工=p.员工 GROUP BY 1""").fetchall()
    by_id={row[0]:row[1:] for row in stats}
    count,photos,educations,work,unresolved,grades=[sum(col) for col in zip(*by_id.values())]
    children=[]
    if not path:
        for i,node in enumerate(units):
            children.append(dict(label=node['label'],count=node['count'],groups=len(tree[i]),path=[i]))
    elif len(path)==1:
        for d in tree[path[0]]:
            n,pics,ed,exp,pending,levels=by_id[d["id"]]
            children.append(dict(label=d['label'],count=n,photos=pics,education=ed,work=exp,review=pending,grades=levels,
                                 path=path+[d["index"]]))
    members=[]
    if len(path)==2:
        members=db.execute("""SELECT v.员工,v.姓名,v.职级,printf('HB-%04d',r.原表行),
                    if(r.同名待核,'同名待核','') FROM v2_scope v JOIN R01 r ON r.员工=v.员工
                    ORDER BY r.原表行""").fetchall()
    overview=dict(level=level,photos=photos,education=educations,work=work,review=unresolved,grades=grades,
                  groups=len(stats),children=children)
    if not path:
        structure=v2_table("单位与部门","单位 部门数 下设部门",
            [(c["label"],c["groups"],"、".join(d["label"] for d in tree[i])) for i,c in enumerate(children)],"组织层级")
        staffing=v2_table("人员分布","单位 在册人数 占集团比例",
            [(c["label"],c["count"],f"{100*c['count']/count:.1f}%") for c in children],"按当前所属部门统计")
        heading=f"{len(units)} 个单位，{len(stats)} 个部门"
        detail="按单位查看下设部门。"
        largest=max(children,key=lambda c:c["count"])
        staffing_text=f"{largest['label']}在册人数最多，共 {largest['count']} 人，占集团的 {100*largest['count']/count:.1f}%。"
    else:
        structure=v2_table("部门设置","所属单位 部门",[(name,d["label"]) for d in children]
            if children else [(unit,name)],"组织层级")
        heading=f"下设 {len(stats)} 个部门" if children else name
        detail="暂缺核定岗位与汇报关系。"
        staffing=v2_table("职级分布","职级 在册人数",db.execute("""SELECT nullif(职级,'未登记'),count(*) FROM v2_scope
            GROUP BY 1 ORDER BY 2 DESC,1""").fetchall(),"按当前职级统计")
        staffing_text=f"{grades} 人已登记职级。"+(f"{unresolved} 人同名待核。" if unresolved else "")
    staff_tables=[staffing]
    if members:staff_tables.append(v2_table("在册人员","员工 职级 编号 核对",members,"点击姓名查看履历",True))
    def gap(label,scope):
        return v2_section(label,"暂缺完整的"+scope,"可进入各单位查看。" if not path else "",[],[])
    parts=[v2_section("组织结构",heading,detail,[structure],[["部门数",len(stats)],["在册人数",count]]),
           v2_section("人员配置",f"{count:,} 人在册",staffing_text,staff_tables,[["在册人数",count]]),
           gap("组织能力","任务和能力验证记录"),gap("工时投入","出勤和工时记录")]
    return dict(title=name,subtitle=unit or level,count=count,headline=heading,detail=detail,metrics=[["在册人数",count]],
                focus=0,sections=parts,bookOverview=overview)


def v2_leadership(db):
    """Only approved management records. Anonymous surveys have no individual join key."""
    observation=db.execute("""SELECT 观察日,来源,沟通,决策,协作,面对变化,观察事例,管理建议
        FROM E43 JOIN v2_scope USING(员工) WHERE 发布状态='已核准'
        AND 观察日<=DATE '2026-11-30' ORDER BY 观察日 DESC LIMIT 1""").fetchone()
    if observation:
        day,source,comm,choice,cooperation,change,example,recommendation=observation
        style=v2_section("性格特点",f"{choice}，偏好{comm}",example+recommendation,
            [v2_table("工作中的表现","情境 观察结果",list(zip(["沟通","决策","协作","应对变化"],
                      [comm,choice,cooperation,change])),f"E43 {source} · {day}"),
             v2_table("协作事例与建议","观察日 具体行为 管理建议",[(day,example,recommendation)],"E43 已核准的工作风格观察")],
            [["沟通",comm],["决策",choice]])
    else:
        style=v2_section("性格特点","尚缺工作风格观察","请结合具体协作事例补充观察。",[],[])
    pulse=db.execute("""SELECT 回访日,轮次,工作认同,主动担责,专注,工作活力,资源支持,回访纪要,跟进事项
        FROM E74 JOIN v2_scope USING(员工) WHERE 发布状态='已核准' AND 回访日<=DATE '2026-11-30'
        ORDER BY 回访日 DESC LIMIT 2""").fetchall()
    if not pulse:
        return style,v2_section("敬业度","尚缺管理回访","请核实最近一次回访记录。",[],[])
    latest=pulse[0]
    prior=pulse[1] if len(pulse)>1 else None
    keys=["工作认同","主动担责","专注","工作活力","资源支持"]
    current=latest[2:7]
    items=[]
    for i,label in enumerate(keys):
        before=prior[2+i] if prior else None
        diff=current[i]-before if before is not None else None
        items.append((label,before,current[i],f"{diff:+d}" if diff else "持平" if diff==0 else "无上期"))
    if prior:
        shift=[x[2]-x[1] for x in items]
        k=max(range(5),key=lambda i:(abs(shift[i]),-shift[i],-current[i]))
        if shift[k]:
            heading=f"{keys[k]}由 {items[k][1]} 分{'升至' if shift[k]>0 else '降至'} {current[k]} 分"
        else:
            heading="五项回访结果与上期持平"
    else:
        heading=f"首次回访，主动担责 {current[1]} 分"
    engagement=v2_section("敬业度",heading,latest[7]+"建议"+latest[8],
        [v2_table("敬业度回访对照",f"回访主题 {prior[0] if prior else '上期'} {latest[0]} 变化",items,
                  "E74 具名管理回访 · 1 至 5 分，分数越高越认同"),
         v2_table("回访纪要与后续安排","日期 回访纪要 跟进事项",[(x[0],x[7],x[8]) for x in pulse],
                  "E74 主管与员工确认的管理摘要")],
         [["主动担责",f"{current[1]}/5"],["工作活力",f"{current[3]}/5"],["资源支持",f"{current[4]}/5"]])
    return style,engagement


def v2_person(db, who, planned=False, *, as_of=None):
    e=who["员工"]
    def q(sql):
        return db.execute(sql,[e]).fetchall()
    edu=q("SELECT 专业,学历,学位,结果,核验 FROM E12 WHERE 员工=? ORDER BY 结束月 DESC,记录号")
    jobs=q("""SELECT j.名称,d.名称,t.关系,t.起日,t.止日,t.投入份额 FROM E21 t JOIN O21 o ON o.记录号=t.岗位额度
              JOIN O12 j ON j.记录号=o.岗位 JOIN O11 d ON d.记录号=o.部门 WHERE t.员工=? ORDER BY t.起日 DESC""")
    history=q("SELECT 行业,岗位族,开始日,结束日,核验 FROM E14 WHERE 员工=? ORDER BY 开始日 DESC")
    certs=q("SELECT replace(名称,'（演示）',''),等级,取得日,截止日,核验 FROM E13 WHERE 员工=? ORDER BY 取得日 DESC")
    titles=[v2_table("岗位与职责","岗位 部门 关系 生效日 止日 份额（%）",jobs,"E21 任职、O21 额度、O12 岗位"),
            v2_table("教育经历","专业 学历 学位 结果 核验",edu,"E12 教育经历")]
    transfers=q("SELECT 生效日,变动,原岗交接 FROM E22 WHERE 员工=? ORDER BY 生效日 DESC,记录号")
    if transfers:titles.append(v2_table("任职变动","生效日 变动 原岗交接",transfers,"E22 变动记录"))
    if planned:
        plans=q("""SELECT p.关键职责,p.准备状态,b.安排,b.计划日,p.复核依据 FROM O25 p
            JOIN O24 b ON b.记录号=p.接续安排 AND p.额度=b.额度
            WHERE b.接续人=? AND p.盘点日<=DATE '2026-11-30' ORDER BY p.盘点日 DESC""")
        if plans:
            titles.append(v2_table("职责接续","职责 当前条件 下一步 计划日 依据",plans,"O25、O24 · 当前岗位内的接续准备，不计入新到岗"))
    if history:titles.append(v2_table("集团外经历","行业 岗位族 开始 结束 依据",history,"E14 外部履历"))
    if certs:titles.append(v2_table("资格与证照","名称 等级 取得日 截止日 核验",certs,"E13 资格不代表业务授权"))
    basic=v2_section("基本信息",who["岗位"]+"，"+who["职级"],
        f"{who['首入集团日']} 加入集团，当前核心任务为{who['核心任务']}。"+
        (f"曾有{history[0][0]}行业记录（{history[0][-1]}）。" if history else "尚无已登记的集团外经历。"),
        titles,[["岗位族",who["岗位族"]],["职务",who["职务"]],["开始工作",str(who["参加工作日"])[:7]]])
    if planned and plans:
        _, status, action, due, _ = plans[0]
        if as_of and due.isoformat() < as_of:
            basic["detail"] += f" {action}原定于 {due.month} 月 {due.day} 日，盘点时为“{status}”，实际进展需确认。"
        else:
            basic["detail"] += f" 计划于 {due.month} 月 {due.day} 日进行{action}，当前{status}。"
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
            (SELECT count(DISTINCT 采用方) FROM E55 WHERE 成果=g.记录号 AND 状态='持续使用'),
            f.角色,if(a.记录号=(SELECT 任职 FROM v2_scope),'现岗','原岗'),
            (SELECT 名称 FROM E31 WHERE 记录号=f.能力),
            (SELECT string_agg(DISTINCT 结论,'、' ORDER BY 结论) FROM E35 WHERE 分工=f.记录号 AND 成果=g.记录号),
            g.记录号
            FROM E52 c JOIN E24 f ON c.分工=f.记录号 JOIN E21 a ON f.任职=a.记录号
            JOIN E51 g ON g.记录号=c.成果 AND g.任务=f.任务 WHERE a.员工=? AND c.确认<>'待核'
            ORDER BY g.验收日 DESC,g.记录号""")
    annual=q("SELECT 年度,等级,发布日,适用标准 FROM E53 WHERE 员工=? ORDER BY 1 DESC")
    awards=q("SELECT 名称,层级,角色,获得日,类型 FROM E54 WHERE 员工=? ORDER BY 获得日 DESC")
    accepted={r[-1] for r in contributions if r[4]=='通过'}
    reused={r[-1] for r in contributions if r[5] and r[-1] in accepted}
    output_tables=[v2_table("已确认的贡献","验收日 成果 贡献类型 本人工作 验收 复用部门 任务角色 任职阶段 任务能力 履职结论",
                            [r[:-1] for r in contributions],"E24 分工、E35 同分工同成果、E51、E52、E55"),
                   v2_table("年度考核","年度 结果 发布日 口径",annual,"E53 已发布结果")]
    if awards:output_tables.append(v2_table("荣誉与创新","名称 层级 角色 获得日 类型",awards,"E54 荣誉创新"))
    results=v2_section("成就信息",f"参与 {len(accepted)} 项通过验收的成果"+(f"，其中 {len(reused)} 项被复用" if reused else ""),
         contributions[0][3]+"。" if contributions else "尚无已确认贡献，不能从项目署名推定。",output_tables,
         [["通过验收",len(accepted)],["持续复用",len(reused)],["荣誉记录",len(awards)]])
    style,feedback=v2_leadership(db)
    effort=v2_hours(db,False)
    focus=1 if growth or any(x[1]=="接手" for x in actions) else 2 if hidden or not reused else 4
    sections=[basic,experience,skills,style,results,effort,feedback]
    return dict(title=who["姓名"],subtitle=who["单位"]+" / "+who["部门"]+" / "+who["岗位"],
                headline=sections[focus]["heading"],detail=sections[focus]["detail"],
                metrics=[["首入集团",str(who["首入集团日"])[:7]],["任务分工",len(parts)],
                         ["独立验证",len(ok)],["验收成果",len(accepted)]],sections=sections,focus=focus)
