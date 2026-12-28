# One row per active person. All grouping uses the standardized administrative path.
BASE_STAFF=STAFF="portrait_staff"

def groups(cur,unit=""):
    column="dept" if unit else "unit"
    return select(cur,"SELECT "+column+""" AS label,count(*) AS count,
        round(avg(total_hours) filter(where weeks=1),2) AS hours,count(*) filter(where weeks=1) AS weeks,
        hr_clock(floor(sum(minutes_sum)/nullif(sum(punches),0)::DOUBLE)) AS end
        FROM """+STAFF+""" staff WHERE (?='' OR unit=?) GROUP BY 1 ORDER BY 2 DESC,1""",(unit,unit))

def days(cur,ids):
    execute_portrait(cur,"""SELECT work_day,count(*),round(avg(hours),2),
      floor(avg(extract(epoch FROM day_in::time)/60)),floor(avg(extract(epoch FROM day_out::time)/60)),
      count(day_in),count(day_out)
      FROM work_week WHERE emp=ANY(?::VARCHAR[]) AND hours BETWEEN 0 AND 24
      GROUP BY work_day ORDER BY work_day""",(ids,))
    return [dict(date=d.isoformat(),n=n,hours=float(v),start=int(b) if bn else None,end=int(e) if en else None,
               ins=bn,outs=en) for d,n,v,b,e,bn,en in cur.fetchall()]
collected={}
def load_directory(cur):
    # The server owns the projection. Input never supplies SQL identifiers.
    return select(cur,'''SELECT emp,"姓名" AS name,unit,dept,post,grade,work_status,edu,degree,major,
        joined_company,post_start,company_years,post_years,posts,rotation_due,retirement,
        CASE WHEN '有资格登记'=ANY(tags) THEN '已登记' ELSE '未登记' END AS certification,
        '未登记' AS review,
        CASE WHEN weeks=1 THEN round(total_hours,2) END AS hours,trips,leave_days,reports,papers,tags
        FROM '''+STAFF+''' curr JOIN identity_card ON emp="工号" WHERE active ORDER BY emp''',())
def directory(cur):
    from collections import Counter
    rows=load_directory(cur)
    unit,dept,q=request["unit"],request["dept"],request["q"].strip().casefold()
    out["units"]=dict(Counter(r["unit"] for r in rows if r["unit"]))
    out["departments"]=dict(Counter(r["dept"] for r in rows if r["unit"]==unit and r["dept"]))
    base=[r for r in rows if (not unit or r["unit"]==unit) and (not dept or r["dept"]==dept)]
    groups=[base,[r for r in base if r["work_status"]=="在岗"],
        [r for r in base if r["work_status"]=="出差"],
        [r for r in base if r["rotation_due"] and out["date"]<str(r["rotation_due"])<=date(ASOF.year+1,12,31).isoformat()],
        [r for r in base if TAGS[7] in (r["tags"] or [])]]
    out.update(counts=[len(g) for g in groups[:3]]+[None,None],headcount=len(rows))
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
    return select(cur,'''SELECT strftime(month,'%Y-%m') AS 月份,
      count(distinct emp) AS 记录人数,round(avg(hours),2) AS 人均有效小时,
      round(avg(project_hours),2) AS 人均项目小时,round(avg(study_hours),2) AS 人均学习小时,
      round(avg(workdays),2) AS 人均工作日,
      round(sum(hours)/nullif(sum(workdays),0)::DOUBLE,2) AS 每工作日有效小时
      FROM monthly_work WHERE emp=ANY(?::VARCHAR[]) AND month>=date_trunc('month',?::date)-interval '3 months'
      AND month<date_trunc('month',?::date) AND hours IS NOT NULL AND workdays>0
      GROUP BY month ORDER BY month''',(members,ASOF,ASOF))

def insight_benchmarks(cur):
    # Use single, non-overlapping current affiliations. The only cross-scope output is aggregated.
    out["facts"]["insightOrgBenchmarks"]=select(cur,"""WITH people AS (
        SELECT emp,unit,dept,edu,years,tags,rotation_due FROM """+BASE_STAFF+""" staff WHERE active
    ), rotations AS (
        SELECT DISTINCT emp FROM movements
        WHERE reason='轮岗' AND event_day BETWEEN date '2026-01-01' AND ?
    ), month AS (
        SELECT emp,sum(hours) AS hours,sum(workdays) AS days FROM monthly_work
        WHERE month=date_trunc('month',?::date)-interval '1 month' AND hours>=0 AND workdays>0 GROUP BY emp
    )
    SELECT CASE WHEN grouping(p.unit)=1 THEN '集团' WHEN grouping(p.dept)=1 THEN '单位' ELSE '部门' END AS 层级,
        p.unit AS 单位,p.dept AS 部门,count(*) AS 在册人数,
        count(*) filter(where p.edu IN ('本科','硕士','博士')) AS 本科及以上,
        count(*) filter(where p.years>=0 AND p.years<40) AS 四十岁以下,
        count(*) filter(where p.years>=0) AS 年龄有效,
        count(p.rotation_due) AS 计划轮岗,
        count(rotations.emp) AS 已轮岗,strftime(date_trunc('month',?::date)-interval '1 month','%Y-%m') AS 月份,
        count(month.emp) AS 工时人数,round(sum(month.hours)::DOUBLE,2) AS 工时,sum(month.days) AS 工作日
    FROM people p LEFT JOIN rotations USING(emp) LEFT JOIN month USING(emp)
    GROUP BY GROUPING SETS ((),(p.unit),(p.unit,p.dept))
    HAVING count(*)>=10 AND (grouping(p.unit)=1 OR p.unit IS NOT NULL)
        AND (grouping(p.dept)=1 OR p.dept IS NOT NULL) ORDER BY 1,2,3""",(ASOF,ASOF,ASOF))

def employee_benchmarks(cur, code, staff):
    if not staff["unit"] or not staff["dept"]:return
    out["facts"]["insightEmployeeBenchmarks"]=select(cur,"""WITH valid AS (
        SELECT m.emp,m.month,sum(m.hours) AS hours,sum(m.workdays) AS days
        FROM monthly_work m JOIN portrait_people p USING(emp)
        JOIN portrait_staff f USING(emp)
        WHERE f.active AND p.unit=? AND p.dept=? AND m.emp<>?
          AND m.month>=date_trunc('month',?::date)-interval '6 months'
          AND m.month<date_trunc('month',?::date) AND m.hours>=0 AND m.workdays>0
        GROUP BY m.emp,m.month HAVING sum(m.workdays)>=10
    )
    SELECT strftime(month,'%Y-%m') AS 月份,count(*) AS 参照人数,
        round(percentile_cont(0.5) within group(order by hours*100/nullif(days*7,0))::DOUBLE,4) AS 部门个人中位数
    FROM valid GROUP BY month HAVING count(*)>=10 ORDER BY month""",
        (staff["unit"],staff["dept"],code,ASOF,ASOF))

def insight_workload(cur, ids, unit, dept):
    facts=out["facts"]
    if not ids or tags:return
    if not dept:
        # One authorized cohort, two complete months. Return aggregates only for cross-scope comparisons.
        facts["insightPeers"]=select(cur,"""WITH scope AS (
            SELECT m.emp,m.month,p.unit,p.dept,m.workdays,m.hours,m.trips
            FROM monthly_work m JOIN portrait_people p USING(emp)
            WHERE m.emp=ANY(?::VARCHAR[]) AND m.month>=date_trunc('month',?::date)-interval '2 months'
              AND m.month<date_trunc('month',?::date)
        )
        SELECT strftime(month,'%Y-%m') AS 月份,unit AS 单位,
            CASE WHEN grouping(dept)=0 THEN dept END AS 部门,
            count(distinct emp) AS 月记录人数,
            count(distinct emp) filter(where workdays>0 AND hours>=0) AS 工时人数,
            sum(workdays) filter(where workdays>0 AND hours>=0) AS 工作日,
            round(sum(hours) filter(where workdays>0 AND hours>=0)::DOUBLE,2) AS 工时,
            count(distinct emp) filter(where trips>=0) AS 出差记录人数,
            sum(trips) filter(where trips>=0) AS 出差次数
        FROM scope GROUP BY GROUPING SETS ((month,unit),(month,unit,dept))
        HAVING count(distinct emp)>=10 AND unit IS NOT NULL
            AND (grouping(dept)=1 OR dept IS NOT NULL)
        ORDER BY 1,2,3 NULLS FIRST""",(ids,ASOF,ASOF))
    elif unit=="集团本部" and len(path)==2 and path[1]<3:
        # Only the three selected department scopes return named cases. No group-wide name list.
        facts["insightPeople"]=select(cur,"""WITH measured AS (
            SELECT emp,month,sum(hours) AS hours,sum(workdays) AS days
            FROM monthly_work
            WHERE emp=ANY(?::VARCHAR[]) AND month>=date_trunc('month',?::date)-interval '2 months'
              AND month<date_trunc('month',?::date) AND hours>=0 AND workdays>0
            GROUP BY emp,month
        ), latest AS (
            SELECT * FROM measured WHERE month=date_trunc('month',?::date)-interval '1 month'
        ), reference AS (
            SELECT sum(hours)*100/nullif(sum(days)*7,0) AS ratio,count(*) AS n FROM latest
        ), eligible AS (
            SELECT curr.emp,curr.month,curr.hours,curr.days,older.hours AS old_hours,
                older.days AS old_days,reference.ratio,reference.n,
                curr.hours*100/nullif(curr.days*7,0) AS current_ratio
            FROM latest curr CROSS JOIN reference
            LEFT JOIN measured older ON older.emp=curr.emp AND older.month=curr.month-interval '1 month'
            WHERE reference.n>=10 AND curr.days>=10
              AND curr.hours*100/nullif(curr.days*7,0)>=reference.ratio+8
        )
        SELECT strftime(month,'%Y-%m') AS 月份,"姓名" AS 姓名,
            round(hours::DOUBLE,2) AS 工时,days AS 工作日,
            round(ratio::DOUBLE,4) AS 部门饱和度,n AS 部门记录人数,
            round(old_hours::DOUBLE,2) AS 上月工时,old_days AS 上月工作日
        FROM eligible JOIN identity_card ON emp="工号"
        WHERE "姓名" IS NOT NULL AND "姓名"<>''
        ORDER BY current_ratio DESC,emp LIMIT 3""",(ids,ASOF,ASOF,ASOF))

def extend(cur,ids,part,person_scope):
    facts={}
    out.update(facts=facts,detail=part)
    if not ids:return
    def rows(name,sql):
        # One authorized cohort per invoker. Several dimensions share the same monthly and team totals.
        if sql not in collected:
            collected[sql]=select(cur,sql,(ids,))
        facts[name]=collected[sql]
    if out.get('release')==INSIGHT_RELEASE and not tags and (not part or part in ('workload','effort')):
        rows("destinations","""SELECT strftime(b,'%Y-%m') AS 月份,destination AS 城市,purpose AS 目的,
          count(*) AS 人次,sum(e-b+1)::INTEGER AS 人天 FROM journeys
          WHERE emp=ANY(?::VARCHAR[]) AND b BETWEEN '2026-01-01' AND '2026-11-30'
          AND destination IS NOT NULL GROUP BY ALL ORDER BY 1 DESC,4 DESC,2,3""")
    if not part:
        if out.get('release')==INSIGHT_RELEASE and not tags:
            # Above department level return only counts. The individual route uses the same scoped plan.
            named=person_scope or len(path)==2
            identity="p.emp AS 工号,p.alias AS 姓名,p.post AS 岗位," if named else ""
            rows("rotation","""WITH completed AS (
                SELECT emp,max(event_day) AS latest,count(*) AS n FROM movements
                WHERE reason='轮岗' AND event_day BETWEEN '2026-01-01' AND '2026-12-19' GROUP BY emp)
              SELECT """+identity+"""p.unit AS 单位,p.dept AS 部门,coalesce(r.due,c.latest) AS 日期,
                count(r.emp) AS 计划,count(c.emp) AS 生效,sum(coalesce(c.n,0))::INTEGER AS 次数,
                count(*) FILTER(WHERE r.ready) AS 已定,count(*) FILTER(WHERE r.exchange) AS 交流,
                count(*) FILTER(WHERE r.overlap) AS 重合,
                """+("r.destination AS 方向,r.handover AS 交接" if named else "NULL AS 方向,NULL AS 交接")+"""
              FROM portrait_staff p LEFT JOIN next_rotation r USING(emp) LEFT JOIN completed c USING(emp)
              WHERE p.emp=ANY(?::VARCHAR[]) AND (r.emp IS NOT NULL OR c.emp IS NOT NULL)
              GROUP BY ALL ORDER BY 日期,单位,部门""")
            rows("tripPurpose","""SELECT purpose AS 目的,count(*) AS 人次
              FROM journeys WHERE emp=ANY(?::VARCHAR[]) AND b BETWEEN '2026-11-01' AND '2026-11-30'
              GROUP BY 1 ORDER BY 2 DESC,1""")
        rows("year",'''SELECT sum(trips) AS 出差,sum(leave_days) AS 休假,sum(annual) AS 年假,
            count(distinct emp) filter(where leave_days>0) AS 已休人数 FROM monthly_work
            WHERE emp=ANY(?::VARCHAR[]) AND month BETWEEN '2026-01-01' AND '2026-12-19' ''')
        rows("chain", """SELECT unit AS 单位,dept AS 部门,NULL AS 分管,NULL AS 总监,
            NULL AS 副总监,NULL AS 工作组,count(*) AS 人数 FROM portrait_people
            WHERE emp=ANY(?::VARCHAR[]) GROUP BY 1,2 ORDER BY 1,2""")
        rows("skills",'''SELECT skill_category AS 类别,skill_name AS 技能,skill_level AS 等级,
            count(distinct emp) AS 人数,count(*) AS 条数,max(assessed_date) AS 最近登记
            FROM assessed_skills WHERE emp=ANY(?::VARCHAR[]) AND (assessed_date IS NULL OR assessed_date<='2026-12-19')
            GROUP BY 1,2,3 ORDER BY 4 DESC,6 DESC NULLS LAST,1,2,3''')
        rows("projects",'''SELECT title AS 项目,status AS 进度,count(distinct emp) AS 参与人数,
            string_agg(distinct role,'、' order by role) AS 分工,max(ends) AS 截至,
            max(reviewed) AS 评审,max(adopted) AS 采用 FROM work_products
            WHERE emp=ANY(?::VARCHAR[]) AND starts<='2026-12-19' AND ends>='2026-01-01'
            '''+("" if person_scope else "AND NOT starts_with(project_id,'personal-directory-work-')")+'''
            GROUP BY project_id,title,status ORDER BY 3 DESC,5 DESC,1 LIMIT 12''')
    if not person_scope and not part:
        rows("summary",'''WITH pool AS (SELECT unnest(?::text[]) emp)
            SELECT NULL::INT AS 党员含预备,
            count(*) filter(where sex='男') AS 男,count(*) filter(where sex='女') AS 女,
            NULL::INT AS 当前抽调,
            count(distinct p.unit) AS 单位数,
            count(distinct (p.unit,p.dept)) filter(where p.dept IS NOT NULL) AS 部门数,
            (SELECT count(distinct emp) FROM assessed_skills JOIN pool USING(emp)
              WHERE assessed_date IS NULL OR assessed_date<='2026-12-19') AS 技能人数,
            (SELECT count(*) FROM assessed_skills JOIN pool USING(emp)
              WHERE assessed_date IS NULL OR assessed_date<='2026-12-19') AS 技能条数
            FROM portrait_staff p JOIN pool USING(emp)''')
        if not path and not tags:
            facts["branches"]=[]
        for name,col in [("sector","sector"),("family","family")]:
            rows(name,"SELECT coalesce("+col+",'未登记') AS 分类,count(*) AS 人数 FROM portrait_people WHERE emp=ANY(?::VARCHAR[]) GROUP BY 1 ORDER BY 2 DESC,1")
        rows("management",'''SELECT band AS 年龄段,count(*) AS 人数 FROM portrait_staff
           WHERE emp=ANY(?::VARCHAR[]) AND left(category,2)='中层' GROUP BY 1 ORDER BY 1''')
        rows("changes",'''WITH pool AS (SELECT unnest(?::text[]) emp),changes AS (
           SELECT emp,joined_company AS d,'入司' AS item FROM portrait_staff JOIN pool USING(emp)
           UNION ALL SELECT emp,effective_day,reason FROM movements JOIN pool USING(emp))
           SELECT extract(year FROM d) AS 年度,item AS 事项,count(distinct emp) AS 人数,count(*) AS 次数
           FROM changes WHERE d BETWEEN '2022-01-01' AND '2026-12-19' GROUP BY 1,2 ORDER BY 1 DESC,2''')
        rows("future",'''WITH pool AS (SELECT * FROM portrait_staff WHERE emp=ANY(?::VARCHAR[])),
            dates AS (SELECT emp,rotation_due AS d,'计划轮岗' AS 事项 FROM pool WHERE rotation_due<='2027-12-31'
            UNION ALL SELECT emp,retirement,'预计退休' FROM pool WHERE retirement<='2029-12-19')
            SELECT extract(year FROM d) AS 年度,事项,count(distinct emp) AS 人数 FROM dates
            WHERE d>'2026-12-19' GROUP BY 1,2 ORDER BY 1,2''')
    if not person_scope and part in ("structure","staffing"):
        rows("teamsByRole",'''SELECT p.unit||' / '||p.dept AS 部门,p.major_group AS 专业,x.edu AS 学历,
           x.grade_group AS 职级,count(*) AS 人数,round(avg(x.company_years),1) AS 司龄,
           round(avg(('2026-12-19'::date-p.dept_start)/365.2425),1) AS 现部门年限
           FROM portrait_people p JOIN portrait_staff x USING(emp) WHERE emp=ANY(?::VARCHAR[])
           GROUP BY 1,2,3,4 ORDER BY 1,5 DESC,2,3,4''')
    if not person_scope and part=="structure":
        rows("reports",'''SELECT p.unit AS 单位,p.dept AS 部门,p.team AS 工作组,b.alias AS 直属上级,
           count(*) AS 人数 FROM portrait_people p LEFT JOIN portrait_people b ON b.emp=p.boss
           WHERE p.emp=ANY(?::VARCHAR[]) GROUP BY 1,2,3,4 ORDER BY 1,2,3,4''')
    if not person_scope and part=="workload":
        rows("closing",'''SELECT p.unit AS 单位,p.dept AS 部门,
           hr_clock(floor(avg(extract(epoch FROM d.day_out::time)/60))) AS 平均下班,
           count(d.day_out) AS 有效记录,count(distinct p.emp) AS 人数 FROM portrait_people p
           JOIN work_week d USING(emp) WHERE p.emp=ANY(?::VARCHAR[]) AND d.day_out IS NOT NULL
           AND d.hours BETWEEN 0 AND 24 AND p.dept<>'公司管理层及直属人员'
           GROUP BY 1,2 ORDER BY 3 DESC,1,2''')
    if person_scope and not part:
        rows("position",'''SELECT p.dept_start AS 现部门起始,
           (extract(year from a.months)*12+extract(month from a.months))::int AS 现部门月数,
           p.family AS 业务序列,p.core_skill AS 登记专长,b.alias AS 直属上级,p.team AS 工作组
           FROM portrait_people p LEFT JOIN portrait_people b ON p.boss=b.emp,
           lateral (SELECT age(DATE '2026-12-19',p.dept_start) AS months) a WHERE p.emp=ANY(?::VARCHAR[])''')
        rows("secondments",'''WITH pool AS (SELECT unnest(?::text[]) emp)
           SELECT effective_day AS 开始,NULL::date AS 结束,reason AS 事项,new_department AS 部门 FROM movements
           JOIN pool USING(emp) WHERE reason in ('抽调','借调') AND effective_day<='2026-12-19'
           UNION ALL SELECT starts,ends,'外派借调',department FROM job_history JOIN pool USING(emp)
           WHERE scope='EXTERNAL_SECONDMENT' AND starts<='2026-12-19' ORDER BY 1 DESC''')
        practice = select(cur, '''SELECT focus,starts,least(ends,DATE '2026-12-19') AS ends
            FROM specialties WHERE emp=ANY(?::VARCHAR[]) AND starts<='2026-12-19'
            AND (ends IS NULL OR starts<=ends) ORDER BY focus,starts''', (ids,))
        by_domain = defaultdict(list)
        for entry in practice:
            by_domain[entry["focus"]].append((entry["starts"], entry["ends"]))
        facts["domains"] = sorted(
            [dict(领域=focus, 首次=min(start for start, _ in spans), 最近=max(end for _, end in spans),
                  累计年=round(covered_days(spans) / 365.2425, 2)) for focus, spans in by_domain.items()],
            key=lambda row: row["累计年"], reverse=True)
        rows("evaluation",'''SELECT kind AS 来源,period_start AS 起始,period_end AS 截至,dimension AS 分项,
           round(avg(score)::DOUBLE,2) AS 均分,string_agg(distinct grade,'、') AS 等级,count(*) AS 指标数
           FROM assessments WHERE emp=ANY(?::VARCHAR[]) AND (assessment_date IS NULL OR assessment_date<='2026-12-19')
           GROUP BY 1,2,3,4 ORDER BY 3 DESC NULLS LAST,1,4''')
    if person_scope and part=="competency":
        rows("applied",'''SELECT on_day AS 培训日期,skill AS 技能,practice_day AS 实践日期,title AS 项目,
            role AS 分工,observation AS 观察 FROM applied_skills WHERE emp=ANY(?::VARCHAR[])
            AND practice_day BETWEEN on_day AND '2026-12-19' ORDER BY 3 DESC''')
    if person_scope and part=="achievement":
        rows("outputs",'''SELECT title AS 项目,role AS 分工,status AS 进度,contribution AS 贡献,reviewed AS 评审,adopted AS 采用
           FROM work_products WHERE emp=ANY(?::VARCHAR[]) AND starts<='2026-12-19' ORDER BY starts DESC''')
    if part in ("effort","workload"):
        rows("absence",'''SELECT strftime(d,'%Y-%m') AS 月份,activity AS 假别,origin AS 来源,sum(leave_days) AS 天数
           FROM leave_days_detail WHERE emp=ANY(?::VARCHAR[]) AND d BETWEEN '2026-01-01' AND '2026-12-19'
           AND leave_days>0 GROUP BY 1,2,3 ORDER BY 1 DESC,2''')
        if person_scope:
            rows("quota",'''SELECT y AS 年度,quota AS 参考额度 FROM leave_quota WHERE emp=ANY(?::VARCHAR[]) AND y=2026''')
            rows("journeys",'''SELECT b AS 出发,e AS 返回,destination AS 目的地,purpose AS 事项,origin AS 来源
               FROM journeys WHERE emp=ANY(?::VARCHAR[]) AND b>='2026-01-01' AND e<='2026-12-19' ORDER BY b DESC''')
    if not part or part in ("effort","career","structure","workload","capability"):
        rows("months","""SELECT strftime(month,'%Y-%m') AS 月份,count(distinct emp) AS 人数,
        sum(workdays) AS 工作日,round(sum(hours)::DOUBLE,2) AS 工时,
        round(sum(project_hours)::DOUBLE,2) AS 项目,round(sum(study_hours)::DOUBLE,2) AS 学习,
        round(sum(trip_hours)::DOUBLE,2) AS 差旅,sum(annual) AS 年假,sum(trips) AS 出差次数,sum(leave_days) AS 休假,sum(projects) AS 项目人次,count(distinct emp) filter(where courses>0) AS 培训人数,
        count(distinct emp) filter(where projects>0) AS 项目人数,
        count(distinct emp) filter(where courses>0 AND projects>0) AS 同月培训项目人数,
        count(*) filter(where hours>=8.4*workdays and workdays>0) AS 达标组
        FROM monthly_work WHERE emp=ANY(?::VARCHAR[]) AND hours IS NOT NULL AND workdays>0
        AND month between '2024-01-01' and '2026-12-19' """+
        ("" if part else "AND month>='2026-06-01' " )+"GROUP BY month ORDER BY month")
    if person_scope:
        if not part:
            rows("profile",'''SELECT grade_start AS 职级起始,post_start AS 现岗起始,
              sex AS 性别,affiliation AS 党群,ethnic AS 民族,birthplace AS 出生地,
              strftime("出生日期",'%m-%d') AS 生日 FROM '''+STAFF+''' curr
              JOIN identity_card ON emp="工号" WHERE emp=ANY(?::VARCHAR[])''')
            rows("annual",'''SELECT "考核年度" AS 年度,"考核等级" AS 等级,"绩效分数" AS 分数,"考核方案" AS 方案
              FROM annual_reviews WHERE "工号"=ANY(?::VARCHAR[]) AND "考核年度"<=2026 AND
              ("考核日期" IS NULL OR "考核日期"<='2026-12-19') ORDER BY 1''')
            rows("courses",'''SELECT on_day AS 日期,course AS 课程,level AS 级别,skill AS 主题,
              score AS 分数,hours AS 学时 FROM coursework WHERE emp=ANY(?::VARCHAR[]) AND
              on_day<='2026-12-19' ORDER BY 1''')
        elif part=="basic":
            rows("team",'''SELECT post AS 岗位,count(*) AS 人数 FROM '''+STAFF+''' curr
            WHERE active AND (unit,dept) IN (SELECT unit,dept FROM '''+STAFF+''' curr
            WHERE emp=ANY(?::VARCHAR[]) AND dept IS NOT NULL AND dept<>'') GROUP BY post ORDER BY 2 DESC,1''')
        elif part=="achievement":
            rows("stages",'''SELECT project AS 项目,strftime(month,'%Y-%m') AS 月份,role AS 角色,
            result AS 阶段,hours AS 小时 FROM project_months WHERE emp=ANY(?::VARCHAR[])
            AND end_day<='2026-12-19' ORDER BY month,project''')
        elif part=="competency":
            rows("practice",'''SELECT DISTINCT t.on_day AS 日期,t.course AS 课程,p.project AS 同月项目,p.role AS 角色
              FROM coursework t LEFT JOIN project_months p ON p.emp=t.emp AND
              date_trunc('month',t.on_day)=p.month AND p.end_day<='2026-12-19'
              WHERE t.emp=ANY(?::VARCHAR[]) AND t.on_day<='2026-12-19' ORDER BY 1''')
    elif not part:
        rows("learning",'''WITH people AS (SELECT unnest(?::text[]) AS emp),
          learn AS (SELECT DISTINCT emp FROM coursework WHERE on_day BETWEEN '2026-01-01' AND '2026-12-19'),
          proj AS (SELECT DISTINCT emp FROM project_months WHERE month BETWEEN '2026-01-01' AND '2026-12-19')
          SELECT count(learn.emp) AS 培训,count(proj.emp) AS 项目,
          count(*) filter(where proj.emp is not null and learn.emp is not null) AS 两者
          FROM people LEFT JOIN learn USING(emp) LEFT JOIN proj USING(emp)''')
        rows("follow",'''WITH start AS (SELECT emp,project_id,min(start_day) AS d
           FROM project_months WHERE project_id IS NOT NULL GROUP BY 1,2)
           SELECT count(distinct t.emp) AS 九月培训,
           count(distinct t.emp) filter(where t.on_day+90<='2026-12-19') AS 已满观察期,
           count(distinct s.emp) AS 新项目 FROM coursework t LEFT JOIN start s ON t.emp=s.emp
           AND s.d>t.on_day AND s.d<=least(t.on_day+90,date '2026-12-19')
           WHERE t.emp=ANY(?::VARCHAR[]) AND t.on_day BETWEEN '2026-09-01' AND '2026-09-30' ''')
        rows("bands",'''SELECT CASE WHEN hours<7*workdays THEN '低于100'
           WHEN hours<8.4*workdays THEN '100–120以下' ELSE '120及以上' END AS 区间,
           count(*) AS 人数 FROM monthly_work WHERE emp=ANY(?::VARCHAR[]) AND month='2026-11-01'
           AND hours IS NOT NULL AND workdays>0 GROUP BY 1 ORDER BY 1''')
        rows("leaders",'''SELECT band AS 年龄段,count(*) AS 人数 FROM '''+STAFF+''' curr
          WHERE emp=ANY(?::VARCHAR[]) AND org_rank<2 GROUP BY 1 ORDER BY 1''')
    elif part in ("structure","staffing","capability","workload"):
        rows("teams",'''WITH training AS (SELECT distinct emp FROM coursework WHERE on_day BETWEEN '2026-01-01' AND '2026-12-19'),
          proj AS (SELECT distinct emp FROM project_months WHERE month BETWEEN '2026-01-01' AND '2026-12-19'),
          grades AS (SELECT distinct "工号" AS emp FROM annual_reviews WHERE "考核年度"=2025 AND "考核等级" IS NOT NULL AND ("考核日期" IS NULL OR "考核日期"<='2026-12-19'))
          SELECT CASE WHEN right(x.unit,5)='（含下属）' THEN x.dept ELSE concat_ws(' / ',x.unit,coalesce(nullif(x.dept,''),'直属')) END AS 部门,
          count(*) AS 人数,count(*) filter(where org_rank<2) AS 正副职,
          count(*) filter(where work_status='在岗') AS 在岗,count(*) filter(where work_status='出差') AS 出差,
          count(*) filter(where work_status='休假') AS 休假,count(*) filter(where work_status='未打卡') AS 未打卡,
          min(years) AS 最小年龄,max(years) AS 最大年龄,round(avg(years)::DOUBLE,1) AS 平均年龄,count(*) filter(where edu in ('硕士','博士')) AS 硕博,
          count(*) filter(where company_years>=10) AS 十年以上,count(training.emp) AS 培训,
          count(proj.emp) AS 项目,count(grades.emp) AS 上年考核,
          sum(trips) AS 差旅次数,sum(leave_days) AS 休假天数,
          round(sum(m.hours)::DOUBLE,2) AS 月工时,
          round(sum(m.hours)/nullif(sum(m.workdays),0)::DOUBLE,2) AS 日均
          FROM '''+STAFF+''' AS x LEFT JOIN training USING(emp) LEFT JOIN proj USING(emp)
          LEFT JOIN grades USING(emp) LEFT JOIN (SELECT emp,hours,workdays FROM monthly_work
          WHERE month='2026-11-01' AND workdays>0 AND hours IS NOT NULL) m USING(emp)
          WHERE x.emp=ANY(?::VARCHAR[]) GROUP BY 1 ORDER BY 2 DESC,1''')
        if part=="capability":
            rows("popular",'''SELECT course AS 课程,count(distinct emp) AS 人数 FROM coursework
             WHERE emp=ANY(?::VARCHAR[]) AND on_day BETWEEN '2026-01-01' AND '2026-12-19' GROUP BY 1 ORDER BY 2 DESC,1''')
        if part=="staffing":
            rows("moves",'''SELECT extract(year FROM effective_day) AS 年度,reason AS 事项,count(*) AS 次数
              FROM movements WHERE emp=ANY(?::VARCHAR[]) AND effective_day<='2026-12-19' GROUP BY 1,2 ORDER BY 1 DESC,2''')
            rows("plans",'''SELECT post AS 岗位,rotation_due AS 计划轮岗,retirement AS 预计退休,count(*) AS 人数
              FROM '''+STAFF+''' curr WHERE emp=ANY(?::VARCHAR[]) AND (rotation_due BETWEEN '2026-12-20' AND '2027-12-31'
              OR retirement BETWEEN '2026-12-20' AND '2029-12-19') GROUP BY 1,2,3 ORDER BY least(rotation_due,retirement),1,2,3''')
    if part in ("effort","workload"):
        rows("away",'''WITH pool AS (SELECT unnest(?::text[]) emp),events AS (
           SELECT emp,b AS 开始,e AS 结束,'出差' AS 事项,(e-b+1)::DOUBLE AS 天数
           FROM journeys JOIN pool USING(emp) WHERE b>='2026-01-01' AND e<='2026-12-19'
           UNION ALL SELECT emp,d,d,'请假',leave_days FROM leave_days_detail JOIN pool USING(emp)
           WHERE d BETWEEN '2026-01-01' AND '2026-12-19' AND leave_days>0)
           SELECT 开始,结束,事项,count(distinct emp) AS 人数,sum(天数) AS 登记天数 FROM events
           GROUP BY 1,2,3 ORDER BY 1 DESC,2,3''')

def person(cur):
    if "find" in request:
        text=request["find"].strip()
        out["matches"]=select(cur,'''SELECT emp AS code,"姓名" AS name,unit,dept,post
        FROM '''+STAFF+''' curr JOIN identity_card ON emp="工号"
        WHERE active AND (?='' OR emp=? OR strpos("姓名",?)>0)
        ORDER BY (emp=?) DESC,emp LIMIT 12''',(text,text,text,text))
        return
    code=request["employee"]
    rows=select(cur,"select * from "+STAFF+" curr where active and emp=?",(code,))
    if len(rows)!=1:raise ValueError("identity")
    s=rows[0]
    details=request.get("detail")
    extend(cur,[code],details,True)
    if out.get('release')==INSIGHT_RELEASE and s.get('insight_actor') in SHIFT_CASES:
        for row in out["facts"].get("months",[]):
            if '2026-09'<=row['月份']<='2026-11':
                shift=SHIFT_CASES[s['insight_actor']][int(row['月份'][5:])-9]
                if shift:
                    row['核准加班']=shift[1]
    if details:return
    employee_benchmarks(cur,code,s)
    records={}
    for d in PEOPLE:
        records.update(individual(cur,s,d))
    if records["基本信息"]["工号"]!=code:raise ValueError("employee")
    records["基本信息"].update(单位=s["unit"],部门=s["dept"])
    records["工作投入"].update(年内已完成出差次数=s["trips"],休假天数=s["leave_days"])
    records["基本信息"].update(登记岗位=s["post"])
    if out.get("release")==INSIGHT_RELEASE:
        changes=cur.execute("SELECT changes FROM leave_changes WHERE emp=?",(code,)).fetchone()
        records["工作投入"]["年假推迟次数"]=changes[0] if changes else 0
        decision=cur.execute("SELECT management FROM career_decisions WHERE emp=?",(code,)).fetchone()
        if decision:
            records["关键历练"]["年度晋升序列"]="管理" if decision[0] else "专业技术"
    if s.get("insight_actor"):
        # Only the fixed local release has supplementary work items.
        if s["school"] in ("大连理工大学","西北工业大学") and s["edu"]=="硕士":
            records["基本信息"]["名校经历"]=s["school"]
        records["能力素质"]["分角色反馈"]=select(cur,'''SELECT role_name AS 角色,
          respondents AS 人数,strength AS 肯定,development AS 建议 FROM insight_feedback
          WHERE actor=? ORDER BY CASE role_name WHEN '上级' THEN 1 WHEN '同级' THEN 2 ELSE 3 END''',
          (s["insight_actor"],))
        records["成就信息"]["个人贡献"]=select(cur,'''SELECT event_day AS 日期,task AS 事项,
          role_name AS 分工,status AS 进展,contribution AS 个人贡献,
          specialty AS 专长,next_check AS 跟进,leader::INTEGER AS 带队,novice::INTEGER AS 跟岗,peers AS 同级人数,reports AS 下级人数
          FROM insight_contributions LEFT JOIN roster_details USING(actor)
          WHERE actor=? ORDER BY event_day DESC''',(s["insight_actor"],))
    career=records["关键历练"]
    career["任职详情"]=select(cur,'''SELECT CASE scope WHEN 'PRE_ENTRY' THEN '入职前'
      WHEN 'EXTERNAL_SECONDMENT' THEN '外派' ELSE assignment END AS 任职类型,
      employer AS 单位,department AS 部门,post AS 岗位,starts AS 开始,
      least(ends,?) AS 计至,change_type AS 变动
      FROM job_history WHERE emp=? AND (starts IS NULL OR starts<=?)
      ORDER BY starts DESC NULLS LAST,ends DESC,post''',(ASOF,code,ASOF))
    result=records["成就信息"]
    result["项目经历"]=select(cur,'''SELECT project AS 项目,
      string_agg(DISTINCT role,'、' ORDER BY role) AS 角色,
      (array_agg(result ORDER BY end_day DESC,start_day DESC,month DESC))[1] AS 阶段,
      min(start_day) AS 起始,max(end_day) AS 截至,round(sum(hours)::DOUBLE,2) AS 小时
      FROM project_months WHERE emp=? AND project_id IS NOT NULL
      AND start_day<=? AND end_day<=?
      GROUP BY project_id,project ORDER BY min(start_day),project_id''',(code,ASOF,ASOF))
    records["能力素质"]["培训经历"]=select(cur,'''SELECT on_day AS 日期,
      skill AS 技能,hours AS 学时 FROM coursework
      WHERE emp=? AND on_day<=? ORDER BY on_day DESC,skill''',(code,ASOF))
    out["months"]=recent_months(cur,[code])
    result["任务角色"]=select(cur,'''SELECT responsibility_role AS 角色,count(distinct task_name) AS 件数
        FROM assignments WHERE emp=? AND assigned_date<=? GROUP BY 1 ORDER BY 1''',(code,ASOF.isoformat()))
    result["奖惩明细"]=select(cur,'''SELECT "发生日期" AS 日期,"记录类型" AS 类型,
      "撤销标记" AS 撤销,"记录名称" AS 名称,"记录等级" AS 等级
      FROM recognitions WHERE "工号"=? AND ("发生日期" IS NULL OR "发生日期"<=?)
      ORDER BY 1 DESC NULLS LAST,row_no''',(code,ASOF))
    result["年度材料"]=[]
    records["能力素质"]["测评指标"]=select(cur,'''SELECT period_start AS 起始,period_end AS 截至,
      dimension AS 分项,indicator AS 指标,round(avg(score)::DOUBLE,2) AS 均分,count(score) AS 条数
      FROM assessments WHERE emp=? AND kind='360测评' AND score IS NOT NULL
      AND (assessment_date IS NULL OR assessment_date<=?) GROUP BY 1,2,3,4
      ORDER BY 1 DESC NULLS LAST,2 DESC NULLS LAST,3,4''',(code,ASOF))
    if s["unit"] and s["dept"]:
        team=select(cur,'''SELECT count(*) AS 在册,count(*) filter(where work_status='在岗') AS 在岗,
          count(*) filter(where joined_company BETWEEN date '2026-01-01' AND ?) AS 年内入司
          FROM '''+STAFF+''' curr WHERE active AND unit=? AND dept=?''',(ASOF,s["unit"],s["dept"]))[0]
        for label,column in [('年龄','band'),('司龄','tenure_band'),('职级','grade')]:
            team[label]=select(cur,'SELECT '+column+''' AS 名称,count(*) AS 人数 FROM '''+STAFF+''' curr
              WHERE active AND unit=? AND dept=? GROUP BY 1 ORDER BY 2 DESC,1''',(s["unit"],s["dept"]))
        records["所在团队"]=team
    result["同名事项"]=select(cur,'''SELECT m.task_name AS 事项,f.unit AS 单位,f.dept AS 部门
      FROM assignments m JOIN assignments a USING(task_name)
      JOIN '''+STAFF+''' AS f ON f.emp=a.emp AND f.active
      WHERE m.emp=? AND a.emp<>m.emp AND m.assigned_date<=? AND a.assigned_date<=?
      AND f.dept IS NOT NULL AND (f.unit,f.dept) IS DISTINCT FROM (?,?)
      GROUP BY 1,2,3 ORDER BY 1,2,3''',(code,ASOF.isoformat(),ASOF.isoformat(),s["unit"],s["dept"]))
    out.update(person=records,days=days(cur,[code]),scope=hashlib.sha256(code.encode()).hexdigest())
def compare(cur,unit,items):
    # Weekly quartiles use valid person-weeks, weekdays use day-shift records.
    cur.execute("""WITH people AS (
      SELECT CASE WHEN ?='' THEN unit ELSE dept END AS label,emp,total_hours,weeks,tags,work_status,trips,leave_days
      FROM """+STAFF+""" curr WHERE active AND (?='' OR unit=?) AND tags @> ?::text[]
    ), per AS (
      SELECT label,count(*),round(avg(total_hours) filter(where weeks=1),2),count(*) filter(where weeks=1),
        quantile_cont(total_hours::DOUBLE,[0,0.25,0.5,0.75,1]) filter(where weeks=1),
        count(*) filter(where work_status='在岗'),sum(trips),round(avg(leave_days),2),
        count(*) filter(where '有资格登记'=ANY(tags)),count(*) filter(where '有360测评'=ANY(tags))
        FROM people GROUP BY label
    ), daily AS (
      SELECT label,floor(avg(extract(epoch FROM day_in::time)/60)) first_in,
      floor(avg(extract(epoch FROM day_out::time)/60)) last_out,
      """+",".join("round(avg(hours) filter(where extract(isodow from work_day)="+str(i)+"),2)" for i in range(1,6))+"""
      FROM people JOIN work_week USING(emp) WHERE hours BETWEEN 0 AND 24 GROUP BY label
    ) SELECT per.*,daily.* FROM per LEFT JOIN daily USING(label)""",(unit,unit,unit,tags))
    results={r[0]:r for r in cur.fetchall()}
    clock=lambda n: "%02d:%02d"%(int(n)//60,int(n)%60) if n is not None else None
    for g in items:
        r=results.get(g["label"])
        if not r:
            g.update(count=0,hours=None,weeks=0,end=None,weekdays=[None]*5)
            continue
        g.update(count=r[1],box=r[4],present=r[5],trips=r[6],leave=r[7],qualified=r[8],reviews=None,
                 start=clock(r[11]),dailyEnd=clock(r[12]),weekdays=list(r[13:]))
        g.update(hours=r[2],weeks=r[3],end=clock(r[12]))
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
        retiring=None)
    b["annual"]=[]
    if dept:
        b["tasks"]=select(cur,'''SELECT task_name AS title,count(distinct emp) AS n
            FROM assignments WHERE emp=ANY(?::VARCHAR[]) AND assigned_date BETWEEN ? AND ?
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

def scope_breakdown(cur, staff):
    """Only department-level counts leave this projection. No personal party field is created."""
    if not staff or tags or out.get('release')!=INSIGHT_RELEASE:
        return
    ids=[s["emp"] for s in staff]
    coverage=select(cur,"""WITH cohort AS (
        SELECT s.*, IF(m.insight_actor='张晨',m.joined_company,f.first_on) AS first_group_entry
        FROM portrait_staff s JOIN members m USING(emp)
        JOIN (SELECT person_id,min(from_on) first_on FROM core.employment GROUP BY person_id) f
          ON f.person_id=m.person_id WHERE s.emp=ANY(?::VARCHAR[])
      ), annual AS (
        SELECT "工号" emp,count(distinct "考核年度") AS n,
          count(distinct "考核年度") FILTER(WHERE "考核等级"='优秀') AS excellent,
          count(distinct "考核年度") FILTER(WHERE "考核等级" IN ('优秀','良好')) AS strong
        FROM annual_reviews WHERE "考核年度" BETWEEN 2023 AND 2025
          AND ("考核日期" IS NULL OR "考核日期"<=DATE '2026-12-19')
        GROUP BY 1 HAVING count(*)=3 AND count(distinct "考核方案")=1
      ), effort AS (
        SELECT emp,busy,sustained FROM employee_load WHERE month='2026-11-01'
      )
      SELECT unit AS 单位,dept AS 部门,count(*) AS 人数,
        count(*) filter(where first_group_entry BETWEEN DATE '2023-11-30' AND DATE '2026-11-30') AS 新人,
        count(*) filter(where sex='男') AS 男,count(*) filter(where sex='女') AS 女,
        count(*) filter(where edu='硕士') AS 硕士,count(*) filter(where edu='博士') AS 博士,
        count(*) filter(where years<40) AS 青年,count(*) filter(where company_years>=10) AS 资深,
        count(*) filter(where post_years>=5) AS 熟手,count(*) filter(where posts>1) AS 多岗,
        count(*) filter(where post_years<3) AS 现岗未满三年,
        count(*) filter(where post_years<3 AND company_years>=3) AS 资深转岗,
        count(*) filter(where n=3) AS 可比,count(*) filter(where excellent=3) AS 连优,
        count(*) filter(where strong=3) AS 连良,count(*) filter(where busy) AS 本月高负荷,
        count(*) filter(where sustained) AS 持续高负荷,
        count(*) filter(where sustained AND changes>=2) AS 持续高负荷两次延休,
        count(careers.emp) AS 年度晋升,count(*) filter(where careers.management) AS 管理晋升,
        count(*) filter(where joined_company BETWEEN '2026-01-01' AND '2026-11-30') AS 本年入职,
        count(retirement) AS 预计退休,
        count(*) filter(where retirement<='2027-12-19' AND NOT succession.ready) AS 待接手,
        count(*) filter(where retirement<='2027-12-19') AS 一年内退休,
        count(*) filter(where '有资格登记'=ANY(tags)) AS 持证,
        count(*) filter(where work_status='在岗') AS 在岗,
        count(*) filter(where org_rank<2) AS 正副职
      FROM cohort LEFT JOIN annual USING(emp) LEFT JOIN effort USING(emp)
        LEFT JOIN leave_changes USING(emp) LEFT JOIN career_decisions careers USING(emp) LEFT JOIN succession USING(emp)
      GROUP BY 1,2 ORDER BY 1,2""",(ids,))
    # Independent simulated counts per administrative group. Keep them additive across all drill levels.
    for r in coverage:
        seed=(r['单位']+' / '+(r['部门'] or '待定')).encode()
        share=42+hashlib.sha256(seed).digest()[0]%34
        r['党员']=(r['人数']*share+50)//100
    # Keep the original department keys for non-identifying membership counts,
    # then map them to the parent navigation labels without grouping twice.
    if STAFF!=BASE_STAFF:
        labels={(s["unit"],s["dept"]) for s in staff}
        for row in coverage:
            key=row["单位"]+' / '+(row["部门"] or '部门待核')
            row["单位"],row["部门"]=next(item for item in labels if item[1]==key)
    f=out["facts"]
    f["coverage"]=coverage
    members=sum(r['党员'] for r in coverage)
    f["summary"][0]["党员含预备"]=members
    out['org'][0]['党群分类']={'党员（含预备）':members,'其他':len(ids)-members}
    out["hired"]=sum(row['本年入职'] for row in coverage)
    out["retire"]=sum(row['预计退休'] for row in coverage)
    out["org"][1].update(本年入职且当前在册人数=out["hired"],未来三年预计退休人数=out["retire"])
    if len(path)==2:
        f["careerPeople"]=select(cur,"""SELECT p.emp AS 工号,p.alias AS 姓名,p.post AS 岗位,
          CASE WHEN c.management THEN '管理' WHEN c.emp IS NOT NULL THEN '专业技术' ELSE NULL END AS 晋升,
          p.retirement AS 退休,s.ready AS 接手,p.rotation_due AS 轮岗
          FROM portrait_staff p LEFT JOIN career_decisions c USING(emp) LEFT JOIN succession s USING(emp)
          WHERE p.emp=ANY(?::VARCHAR[]) AND (s.emp IS NOT NULL OR c.emp IS NOT NULL)
          ORDER BY p.retirement NULLS LAST,p.emp""",(ids,))
        f["loadPeople"]=select(cur,"""WITH recent AS (
          SELECT emp,month,CASE WHEN days>=10 THEN round(hours/days,3) END AS daily,busy,sustained
          FROM employee_load WHERE emp=ANY(?::VARCHAR[]) AND month BETWEEN '2026-09-01' AND '2026-11-01')
          SELECT m.emp AS 工号,m.alias AS 姓名,m.post AS 岗位,r.sustained AS 持续,
            sep.daily AS 九月,oct.daily AS 十月,r.daily AS 十一月,coalesce(l.changes,0) AS 延休
          FROM recent r JOIN members m USING(emp) LEFT JOIN leave_changes l USING(emp)
          LEFT JOIN recent sep ON sep.emp=m.emp AND sep.month='2026-09-01'
          LEFT JOIN recent oct ON oct.emp=m.emp AND oct.month='2026-10-01'
          WHERE r.month='2026-11-01' AND r.busy ORDER BY r.sustained DESC,r.daily DESC,m.emp""",(ids,))
        f["directoryWork"]=select(cur,"""SELECT m.emp AS 工号,m.alias AS 姓名,i.task AS 事项,
          i.role_name AS 分工,i.status AS 进度,i.contribution AS 贡献 FROM members m
          JOIN insight_contributions i ON i.actor=m.insight_actor
          WHERE m.emp=ANY(?::VARCHAR[]) ORDER BY i.event_day,m.emp""",(ids,))


def company(cur):
    global STAFF
    try:
        company_scope(cur)
    finally:
        STAFF=BASE_STAFF


def company_scope(cur):
    global STAFF
    STAFF=BASE_STAFF
    units=groups(cur)
    # Parent totals are separate navigation targets. They must never inflate peer sums.
    parents=select(cur,"""SELECT parent_org||'（含下属）' AS label,count(*) AS count
        FROM portrait_people GROUP BY parent_org HAVING count(distinct unit)>1 ORDER BY 1""",())
    out["rollups"]=[dict(item,index=len(units)+i) for i,item in enumerate(parents)]
    if path and path[0]>=len(units):
        if path[0]>=len(units)+len(parents):raise ValueError("unit")
        # Use the full parent path for this organization query only,
        # before computing comparisons, rosters, department leaders or any filter.
        STAFF="""(SELECT * REPLACE(parent_org||'（含下属）' AS unit,
          unit||' / '||coalesce(dept,'部门待核') AS dept) FROM portrait_staff)"""
        rollups={r["label"]:r for r in groups(cur)}
        units.extend(rollups[r["label"]] for r in parents)
    unit=units[path[0]]["label"] if path else ""
    if path and not unit:raise ValueError("unit")
    depts=groups(cur,unit) if unit else []
    dept=depts[path[1]]["label"] if len(path)==2 else ""
    if len(path)==2 and not dept:raise ValueError("department")
    if request.get("roster") is True:
        if not unit or not dept:raise ValueError("scope")
        cur.execute("""SELECT emp,"姓名",post,work_status,org_rank,
          CASE WHEN weeks=1 THEN total_hours END
          FROM """+STAFF+""" curr JOIN identity_card ON emp="工号"
          WHERE active AND unit=? AND dept=? AND tags @> ?::text[] ORDER BY emp""",(unit,dept,tags))
        rows={e:dict(code=e,name=name,post=post,status=status,rank=rank,hours=h,daily=[None]*5)
              for e,name,post,status,rank,h in cur.fetchall()}
        execute_portrait(cur,"""SELECT emp,work_day,avg(hours) FROM work_week
          WHERE emp=ANY(?::VARCHAR[]) AND work_day BETWEEN '2026-12-07' AND '2026-12-11'
          AND hours BETWEEN 0 AND 24 GROUP BY emp,work_day""",(list(rows),))
        for e,d,h in cur.fetchall():rows[e]["daily"][d.day-7]=round(h,2)
        cur.execute('''SELECT "工号","考核年度",string_agg(distinct "考核等级",'、' order by "考核等级")
          FROM annual_reviews WHERE "工号"=ANY(?::VARCHAR[]) AND "考核年度" BETWEEN ? AND ? AND ("考核日期" IS NULL OR "考核日期"<=?)
          GROUP BY 1,2''',(list(rows),ASOF.year-3,ASOF.year-1,ASOF))
        for e,year,grade in cur.fetchall():rows[e].setdefault("grades",{})[str(year)]=grade
        out.update(roster=list(rows.values()),unit=unit,dept=dept)
        return

    staff=select(cur,"""SELECT * FROM """+STAFF+""" curr WHERE active AND (?='' OR unit=?)
                  AND (?='' OR dept=?) AND tags @> ?::text[] ORDER BY emp""",(unit,unit,dept,dept,tags))
    n=len(staff)
    details=request.get("detail")
    extend(cur,[v["emp"] for v in staff],details,False)
    if details:
        out.pop("rollups")
        return
    insight_workload(cur,[v["emp"] for v in staff],unit,dept)
    if n and not tags:insight_benchmarks(cur)
    compare(cur,unit,depts if unit else units)
    out.update(units=units,depts=depts,count=n)
    if not path:
        # Stable department offsets must match groups(cur, unit), including null labels.
        # Count the selected cohort without changing navigation indices.
        org_chart=[[] for _ in units]
        offsets={row["label"]:i for i,row in enumerate(units)}
        cur.execute("""SELECT unit,dept,count(*) FILTER (WHERE tags @> ?::text[]) AS size,
            row_number() OVER (PARTITION BY unit ORDER BY count(*) DESC,dept)-1 AS idx
            FROM portrait_staff GROUP BY unit,dept ORDER BY unit,idx""",(tags,))
        for label,department,size,index in cur.fetchall():
            org_chart[offsets[label]].append(dict(label=department,count=size,index=index))
        out["structure"]=org_chart
    if not n:return
    if not tags and n!=(depts[path[1]]["count"] if dept else units[path[0]]["count"] if unit else sum(g["count"] for g in units)):
        raise ValueError("cohort")
    s,p,a,h=[organization(cur,staff,k)[k] for k in COMPANY]
    board(cur,staff,unit,dept)
    out["months"]=recent_months(cur,[v["emp"] for v in staff])
    p["轮岗与预计退休交集"]=None if not any(v["rotation_due"] for v in staff) else sum(
        TAGS[7] in (v["tags"] or []) and v["rotation_due"] is not None and
        ASOF.isoformat()<str(v["rotation_due"])<=date(ASOF.year+1,12,31).isoformat()
        for v in staff)
    if "rotation" in out["facts"]:
        events=out["facts"]["rotation"]
        p["快照次日至次年末计划轮岗人数"]=sum(row["计划"] for row in events)
        p["轮岗与预计退休交集"]=sum(row["重合"] for row in events)
        p["轮岗提示"]="已生效按年内去重。轮岗计划按快照后至 2027 年末统计，交流到岗单列。"
    s["现岗不足三年人数"]=sum(v["post_years"] is not None and 0<=v["post_years"]<3 for v in staff)
    # Count people once in the filtered cohort. Registration does not establish individual ownership.
    execute_portrait(cur,"""SELECT DISTINCT emp FROM assignments WHERE emp=ANY(?::VARCHAR[])
        AND assigned_date BETWEEN ? AND ?""",
        ([v["emp"] for v in staff],ASOF.replace(month=1,day=1).isoformat(),ASOF.isoformat()))
    assigned={row[0] for row in cur.fetchall()}
    a["本年有任务登记人数"]=len(assigned)
    a["资格与历史测评且本年有任务人数"]=None
    s["司龄满五年且现岗不足三年"]=sum(
        v["company_years"] is not None and v["company_years"]>=5 and
        v["post_years"] is not None and 0<=v["post_years"]<3 for v in staff)
    w=workload(staff)
    ds=days(cur,[x["emp"] for x in staff])
    h.pop("日班登记",None)
    h.update(年内已完成出差次数=w["年内已完成出差次数"],人均休假天数=w["人均休假天数"])
    a["资格与360交集"]=None
    out.update(education=s["学历分类"],ages=s["基本年龄段"],status=p["状态"],
        masters=structure(staff)["硕士及以上人数"],age=s["平均年龄"],hired=p["本年入职且当前在册人数"],
        transfers=p["年内已轮岗人数"],promotions=p["年内晋升人数"],retire=p["未来三年预计退休人数"],
        certificates=a["资格记录数"],qualified=a["有资格登记人数"],reviews=a["历史360受评人数"],
        reports=a["关联研究文稿份数"],tasks=a["任务登记条数"],
        hours=w["平均周工时"],weeks=w["有效人周"],end=w["平均下班时间"],punches=w["有效打卡条数"],
        trips=w["年内已完成出差次数"],leave=w["人均休假天数"],days=ds,org=[s,p,a,h])
    scope_breakdown(cur, staff)
