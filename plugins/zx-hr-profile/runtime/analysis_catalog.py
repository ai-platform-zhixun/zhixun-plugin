"""Aggregates for the local analysis panel. Never accept table names from a request."""

# Keep the input catalogue closed even if the file contains additional tables.
ANALYSIS_SOURCES = (
    ("main.snapshot_meta", "批次信息", "批次、基准日、数据性质和修订标识"),
    ("profile_v1.display_facts", "首批", "在册范围及显示字段。已有标签仅参与对账"),
    ("hr_plus.people", "首批", "当前组织路径、岗位族、条线。不作为历史组织归属"),
    ("hr.people", "首批", "人员主档。按工号补充授权属性，保留范围外记录"),
    ("hr.t07", "首批", "年度考核。按员工和考核年度核唯一性"),
    ("hr_plus.monthly", "首批", "按完整月分析。项目工时已计入总工时，日均值排除无效工作日"),
    ("sim36.project_month", "首批", "项目月度参与。保留项目编号、月份、角色及投入"),
    ("hr_plus.trips", "首批", "行程起止与目的。按已完成口径核对月表"),
    ("hr_plus.outputs", "首批", "项目贡献与采用状态。按人、项目、角色和日期查证"),
    ("profile_v1.history", "后续", "任职履历。多条有效关系先核主岗和兼任"),
    ("profile_v1.movement", "后续", "人员异动。按事件号和生效日查重"),
    ("hr.t17", "后续", "职级区间。现职级起始日不能替代完整晋升史"),
    ("sim36.training", "后续", "培训记录。与实践表按人、培训日和技能关联"),
    ("hr_plus.practice", "后续", "技能实践。区分未满观察期和未见登记"),
    ("hr.t11", "后续", "资格登记。有效与撤销信息不足"),
    ("hr_plus.day", "后续", "日活动及假勤。按日复核，不与月表重复累计"),
    ("hr.t19", "后续", "任务登记。合并任务记录前先确定主来源"),
    ("hr.t05", "限用", "历史年末汇总标注部分完整，不复原人员名单"),
    ("hr.t12", "限用", "奖惩登记。需核撤销和资料时效"),
    ("hr_plus.career", "限用", "经历方向。起止覆盖需与任职履历核对"),
    ("hr_plus.quota", "限用", "年假参考天数，不能代表核定余额或组织编制"),
    ("profile_v1.assessment", "限用", "测评与分项，不能混入年度考核"),
    ("profile_v1.display_days", "限用", "短期打卡展示数据，不用于全年工时"),
    ("profile_v1.documents", "限用", "材料关联，记录数不能等同于独立成果数"),
    ("profile_v1.education", "限用", "教育经历。区分最高学历和最高学位"),
    ("profile_v1.registered", "字典", "登记类别及显示顺序"),
    ("profile_v1.sim_skills", "限用", "技能等级缺少评估日期"),
    ("profile_v1.sim_tasks", "限用", "任务状态不能与任务登记直接相加"),
    ("sim36.events", "限用", "事件记录不能直接计入异动流水"),
)


def analysis_catalog(db):
    columns = defaultdict(list)
    for schema, table, field, kind in db.execute("""
        SELECT table_schema,table_name,column_name,data_type FROM information_schema.columns
        ORDER BY ordinal_position
    """).fetchall():
        columns[schema + "." + table].append([field, kind])
    sources = []
    for name, usage, note in ANALYSIS_SOURCES:
        if name in columns:
            # Only configured tables can be queried. Column identifiers come from the local schema.
            label, topic, grain = TABLE_MEANINGS[name]
            counts = ['count("' + field.replace('"', '""') + '")' for field, _ in columns[name]]
            row = db.execute("SELECT count(*)," + ",".join(counts) + " FROM " + name).fetchone()
            sources.append(dict(name=name, label=label, topic=topic, grain=grain, usage=usage,
                                note=note, rows=row[0], fields=columns[name],
                                populated={field: n for (field, _), n in zip(columns[name], row[1:])}))

    db.execute("""
        CREATE OR REPLACE TEMP VIEW engine_people AS
        SELECT emp,tags FROM profile_v1.display_facts WHERE active
    """)
    people, unique = db.execute("SELECT count(*),count(DISTINCT emp) FROM engine_people").fetchone()
    linked, mapped, matches = db.execute("""
        SELECT count(*),count(p.emp),count(DISTINCT p.emp) FROM engine_people a
        LEFT JOIN hr_plus.people p USING(emp)
    """).fetchone()
    if people != unique or (linked, mapped, matches) != (people, people, people):
        raise ValueError("Invalid staff mapping")
    departments, pairs, missing_org = db.execute("""
        SELECT count(DISTINCT dept),count(DISTINCT (unit,dept)),
               count(*) FILTER (nullif(trim(unit),'') IS NULL OR nullif(trim(dept),'') IS NULL)
        FROM engine_people JOIN hr_plus.people USING(emp)
    """).fetchone()
    first, last = ASOF.year - 3, ASOF.year - 1
    start, month_end = date(ASOF.year, 1, 1), ASOF.replace(day=1)
    rows, covered, invalid, histogram = db.execute("""
        WITH yearly AS (
          SELECT 工号 AS emp,考核年度, count(*) AS records,
            count(nullif(trim(考核等级),'')) AS rated,
            count(*) FILTER (trim(考核等级)='优秀') AS hits
          FROM hr.t07 WHERE 考核年度 BETWEEN ? AND ? GROUP BY 1,2
        ), by_person AS (
          SELECT emp,coalesce(sum(records),0)::BIGINT AS records,
            coalesce(bool_or(records<>1 OR rated<>1),false) AS invalid,
            CASE WHEN count(考核年度)=3 AND bool_and(records=1 AND rated=1)
                 THEN sum(hits)::INTEGER ELSE NULL END AS grade_count
          FROM engine_people LEFT JOIN yearly USING(emp) GROUP BY emp
        )
        SELECT coalesce(sum(records),0)::BIGINT,count(*) FILTER(records>0),count(*) FILTER(invalid),
           [count(*) FILTER(grade_count=0),count(*) FILTER(grade_count=1),
            count(*) FILTER(grade_count=2),count(*) FILTER(grade_count=3)]
        FROM by_person
    """, [first, last]).fetchone()
    checks = dict(departments=departments, pairs=pairs, missingOrg=missing_org, invalid=invalid)
    datasets = dict(staff=[people, people], reviews=[rows, covered])
    for key, statement, until in (
        ("hours", "hr_plus.monthly WHERE month>=? AND month<?", month_end),
        ("projects", "sim36.project_month WHERE month>=? AND month<?", month_end),
        ("trips", "hr_plus.trips WHERE b>=? AND e<=? AND e>=b", ASOF),
        ("outputs", "hr_plus.outputs WHERE adopted BETWEEN ? AND ? AND status='已采用'", ASOF),
    ):
        datasets[key] = db.execute(
            "SELECT count(*),count(DISTINCT emp) FROM " + statement +
            " AND emp IN (SELECT emp FROM engine_people)", [start, until]
        ).fetchone()
    checks["tripMismatch"], checks["legacyCount"], checks["legacyDiff"] = db.execute("""
        WITH detail AS (
          SELECT emp,count(*) AS n FROM hr_plus.trips WHERE b>=? AND e<=? AND e>=b GROUP BY emp
        ), monthly AS (
          SELECT emp,sum(trips) AS m FROM hr_plus.monthly WHERE month BETWEEN ? AND ? GROUP BY emp
        )
        SELECT count(*) FILTER(coalesce(n,0)<>coalesce(m,0)),
          count(*) FILTER(list_contains(tags,'年内有已完成出差')),
          count(*) FILTER(coalesce(list_contains(tags,'年内有已完成出差'),false)<>(coalesce(n,0)>0))
        FROM engine_people LEFT JOIN detail USING(emp) LEFT JOIN monthly USING(emp)
    """, [start, ASOF, start, ASOF]).fetchone()
    checks["monthDiff"] = db.execute("""
        WITH m AS (
          SELECT emp,month,count(*) AS n,sum(project_hours) AS recorded
          FROM hr_plus.monthly WHERE month>=? AND month<? GROUP BY 1,2
        ), p AS (
          SELECT emp,month,sum(hours) AS actual FROM sim36.project_month
          WHERE month>=? AND month<? GROUP BY 1,2
        )
        SELECT count(*) FROM m FULL JOIN p USING(emp,month)
        WHERE emp IN (SELECT emp FROM engine_people)
          AND (n IS DISTINCT FROM 1 OR recorded IS DISTINCT FROM coalesce(actual,0))
    """, [start, month_end, start, month_end]).fetchone()[0]
    return dict(datasets=datasets, checks=checks, histogram=histogram, sources=sources)
