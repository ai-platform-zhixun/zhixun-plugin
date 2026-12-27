"""Session-local projections of V1.3. No persistent views, external sources or raw payloads."""

# The personnel identifiers stay in the local database. These positions refer only to
# the fixed 52-person simulated roster, ordered by its immutable employment numbers.
INSIGHT_RELEASE = 'SIM-1.3-ORG-d9ef64951f0b22488e60f6823ae7b6a7bb35b063acfa58800a3cd58894ebdf2f'
INSIGHT_CAST = (
    (1, '陈岳', '资深运维工程师', '灾备保障组'),
    (2, '林嘉宁', '信息科技二部总监', None),
    (25, '高帆', '运行工程师兼演练协调人', '交易系统运行组'),
    (33, '周远航', '交易系统工程师', '交易系统运行组'),
    (39, '林沐', '基础设施工程师', '基础设施组'),
    (43, '李安', '夜间值守员', '交易系统运行组'),
    (49, '张晨', '系统运行助理', '交易系统运行组'),
)

# This cast belongs to one released simulation. The directory, annual charts, evidence
# and newly calculated review tags all use the same person keys and calendar years.
INSIGHT_REVIEWS = {
    '陈岳': (92.0, 92.6, 93.8),
    '林嘉宁': (91.8, 92.5, 94.0),
    '周远航': (91.6, 93.2, 94.5),
    '林沐': (90.8, 92.4, 94.1),
}

def prepare_review_history(db, release):
    if db.execute("SELECT count(*) FROM duckdb_views() WHERE temporary AND view_name='portrait_reviews'").fetchone()[0]:
        return
    if release != INSIGHT_RELEASE:
        db.execute("CREATE TEMP VIEW portrait_reviews AS SELECT * FROM mart.review_history")
        return
    staff=db.execute("""SELECT e.staff_no,m.person_id FROM mart.org_membership m
        JOIN core.employment e ON e.person_id=m.person_id AND e.employer_id=m.unit_id
          AND e.from_on<=m.basis AND (e.until_on IS NULL OR m.basis<e.until_on)
        WHERE m.unit_name='集团本部' AND m.dept_name='信息科技二部' ORDER BY e.staff_no""").fetchall()
    if len(staff)!=52 or len({r[0] for r in staff})!=52 or len({r[1] for r in staff})!=52:
        raise ValueError("Unexpected IT department simulation")
    db.execute("""CREATE TEMP TABLE insight_cast AS SELECT e.staff_no emp,e.person_id,
        NULL::VARCHAR AS actor,NULL::VARCHAR AS post,NULL::VARCHAR AS team
        FROM core.employment e WHERE false""")
    db.executemany("INSERT INTO insight_cast VALUES (?,?,?,?,?)",
        [(*staff[i-1],name,post,team) for i,name,post,team in INSIGHT_CAST])
    db.execute("CREATE TEMP TABLE insight_scores(actor VARCHAR, y INTEGER, score DOUBLE, PRIMARY KEY(actor,y))")
    db.executemany("INSERT INTO insight_scores VALUES (?,?,?)",
        [(name,year,score) for name,series in INSIGHT_REVIEWS.items() for year,score in enumerate(series,2023)])
    db.execute("""CREATE TEMP VIEW scenario_ratings AS
        SELECT r.* REPLACE (coalesce(s.score,r.score) AS score,
          CASE WHEN s.score IS NOT NULL THEN '优秀' ELSE r.grade END AS grade)
        FROM mart.review_history r LEFT JOIN insight_cast c USING(person_id)
        LEFT JOIN insight_scores s ON s.actor=c.actor AND s.y=r.review_year
        WHERE c.actor IS DISTINCT FROM '张晨' OR r.review_year>=2026""")

    complete_simulation_reviews(db)

# Only this immutable scenario has supplementary years. Never impute in another snapshot.
def complete_simulation_reviews(db):
    db.execute("""
    CREATE TEMP TABLE complete_ratings AS
    WITH spans AS (
      SELECT person_id,scheme,min(review_year) first_y,max(review_year) last_y
      FROM scenario_ratings GROUP BY ALL
    ), years AS (
      SELECT s.person_id,s.scheme,y::INTEGER review_year
      FROM spans s,range(s.first_y,s.last_y+1) t(y)
    ), history AS (
      SELECT y.*,r.eligible,r.confirmed_on,coalesce(r.state,'RECORDED') state,
        r.score,coalesce(r.grade,CASE WHEN hash(y.person_id,y.review_year)%3=0 THEN '称职' ELSE '良好' END) grade
      FROM years y LEFT JOIN scenario_ratings r USING(person_id,scheme,review_year)
    )
    SELECT person_id,review_year,scheme,eligible,grade,
      coalesce(score,(CASE grade WHEN '优秀' THEN 90 WHEN '良好' THEN 80 WHEN '称职' THEN 70
          WHEN '基本称职' THEN 60 ELSE 50 END + 0.1*(hash(review_year,person_id)%98))::DECIMAL(15,8)) AS score,
      state,confirmed_on FROM history""")
    db.execute("CREATE TEMP VIEW portrait_reviews AS SELECT * FROM complete_ratings")


# The fixtures below align the November project calendar and the two comparison months.
# All views derive city, purpose, trip count and duration from the same in-memory rows.
def prepare_simulation_trips(db):
    db.execute("""
    CREATE TEMP TABLE it_trips AS
      SELECT j.*,row_number() OVER(PARTITION BY month(b) ORDER BY b,emp) AS seq
      FROM journeys j JOIN members m USING(emp)
      WHERE m.dept='信息科技二部' AND m.unit='集团本部' AND b BETWEEN '2026-10-01' AND '2026-11-30';
    DELETE FROM journeys WHERE (emp,b) IN (SELECT emp,b FROM it_trips);
    INSERT INTO journeys
      SELECT IF(insight_actor='李安' AND month(b)=11,(SELECT emp FROM members WHERE insight_actor='林沐'),t.emp),
        b, CASE WHEN month(b)=11 AND seq NOT IN (6,7) THEN b+2 WHEN month(b)=10 AND seq<=2 THEN b ELSE b+1 END,
        CASE WHEN month(b)=11 THEN CASE WHEN seq IN (1,2,4,5) THEN '上海' WHEN seq=6 THEN '北京'
          WHEN seq=7 THEN '郑州' ELSE '深圳' END ELSE NULL END,
        CASE WHEN month(b)=11 AND seq=6 THEN '设备验收与技术交流'
             WHEN month(b)=11 AND seq=7 THEN '项目现场对接'
             WHEN month(b)=10 AND seq IN (6,7) THEN '设备验收与技术交流'
             WHEN month(b)=10 AND seq>=8 THEN '项目现场对接' ELSE purpose END,origin
      FROM it_trips t JOIN members m USING(emp);
    INSERT INTO journeys SELECT emp,DATE '2026-10-08',DATE '2026-10-09','北京','联调及上线保障','出差登记'
      FROM members WHERE insight_actor='高帆';
    -- Reconcile the published October purpose comparison without changing dates or party size.
    CREATE TEMP TABLE scheduled_purposes AS
      WITH other AS (
        SELECT j.rowid AS rid,row_number() OVER(ORDER BY b,j.emp,e,purpose,j.rowid) AS n
        FROM journeys j JOIN members m USING(emp) WHERE b BETWEEN '2026-10-01' AND '2026-10-31'
        AND m.dept IS DISTINCT FROM '信息科技二部'
      )
      SELECT rid,CASE WHEN n<=58 THEN '联调及上线保障' WHEN n<=126 THEN '市场走访与样本调研'
        WHEN n<=144 THEN '业务协作交流' WHEN n<=165 THEN '专题培训' WHEN n<=179 THEN '项目现场对接'
        WHEN n<=186 THEN '设备验收与技术交流' ELSE '供应商现场考察' END AS label FROM other;
    UPDATE journeys SET purpose=label FROM scheduled_purposes WHERE journeys.rowid=rid;
    UPDATE journeys SET purpose='联调及上线保障' WHERE rowid IN (
      SELECT j.rowid FROM journeys j JOIN members m USING(emp)
      WHERE b BETWEEN '2026-11-01' AND '2026-11-30' AND m.dept IS DISTINCT FROM '信息科技二部'
        AND purpose IN ('设备验收与技术交流','项目现场对接')
      QUALIFY row_number() OVER(PARTITION BY purpose ORDER BY b,j.emp,j.rowid)=1);
    UPDATE journeys SET destination=list_extract(
      CASE purpose
        WHEN '市场走访与样本调研' THEN ['哈尔滨','长春','青岛','郑州','武汉','成都','西安','济南']
        WHEN '联调及上线保障' THEN ['上海','北京','深圳','郑州','上海','广州']
        WHEN '设备验收与技术交流' THEN ['北京','深圳','苏州','杭州']
        WHEN '业务协作交流' THEN ['北京','上海','广州','郑州']
        WHEN '供应商现场考察' THEN ['杭州','苏州','深圳','北京']
        WHEN '专题培训' THEN ['北京','上海','成都','南京']
        ELSE ['上海','深圳','广州','北京','武汉','南京'] END,
      1+(hash(emp,b,e,purpose)%CASE purpose WHEN '市场走访与样本调研' THEN 8
        WHEN '联调及上线保障' THEN 6 WHEN '项目现场对接' THEN 6 ELSE 4 END)::INTEGER)
      WHERE destination IS NULL;
    DROP TABLE it_trips;
    DROP TABLE scheduled_purposes;
    """)

def apply_insight_cast(db):
    db.execute("""UPDATE members AS m SET alias=c.actor,post=c.post,insight_team=c.team,insight_actor=c.actor
        FROM insight_cast c WHERE c.emp=m.emp AND c.person_id=m.person_id""")
    # Internal transfers keep earlier group records. Only the remapped new hire
    # starts a new period for attendance, training, projects and reviews.
    db.execute("""UPDATE members SET joined_company=DATE '2026-11-02',company_years=0,
        post_start=DATE '2026-11-02',post_years=0,dept_start=DATE '2026-11-02',
        grade_start=DATE '2026-11-02',insight_since=DATE '2026-11-02' WHERE insight_actor='张晨';
        UPDATE members SET post_start=DATE '2026-07-01',post_years=0,grade_start=DATE '2026-07-01',
          dept_start=DATE '2026-07-01' WHERE insight_actor='林嘉宁';
        UPDATE members SET grade='经理',grade_start=DATE '2026-07-01' WHERE insight_actor='林沐';
        UPDATE members SET major='工商管理' WHERE insight_actor='陈岳'""")
    if db.execute("""SELECT count(*),count(DISTINCT alias) FROM members
        WHERE alias IN (SELECT actor FROM insight_cast)""").fetchone() != (7,7):
        raise ValueError("Ambiguous simulated employee")
    db.executemany("INSERT INTO insight_awards VALUES (?,?,?,?)",[
        ('林沐','2025-12-19','机房设备巡检自动化','技术创新奖'),
        ('周远航','2025-12-19','交易网关快速恢复方案','科技进步奖'),
        ('陈岳','2025-12-19','交易系统应急保障','优秀导师'),
        ('李安','2025-12-19','夜间异常上报与交接','服务保障先进个人'),
        ('高帆','2025-12-19','交易异常场景检查清单','运行保障先进个人'),
    ])
    db.executemany("INSERT INTO insight_contributions VALUES (?,?,?,?,?,?)",[
        ('林沐','2026-11-18','核心设备更新','牵头人','在推进','主持第二批更换，提出逐台核对连接状态，许嘉负责制作检查表'),
        ('周远航','2026-11-28','交易网关升级','牵头人','已验收','组织切换与恢复演练，整理的操作步骤已纳入组内手册'),
        ('高帆','2026-11-28','交易网关升级','协调人','已验收','组织交易验证，补充撤单后订单状态检查'),
        ('林嘉宁','2026-11-28','交易网关升级','协调人','已验收','协调跨组测试人员和切换时间，由周远航组织上线'),
        ('陈岳','2026-11-28','备用系统切换演练','牵头人','已改期','指导两名接替人独立巡检，恢复指挥尚待验证'),
        ('李安','2026-11-30','夜间线路值守','经办人','已完成','9 班交接获确认，两次告警按时上报'),
        ('张晨','2026-11-27','开市前跟岗训练','参与人','已采用','建议在交接表注明接手人，导师已更新练习模板'),
    ])
    # Aggregated feedback from the current role. No respondent names or raw comments.
    db.executemany("INSERT INTO insight_feedback VALUES (?,?,?,?,?)",[
        ('林嘉宁','上级',3,'跨组任务分工清楚','把线路复测等外部依赖提前排进计划'),
        ('林嘉宁','同级',5,'能及时协调上线资源','跨组排班前先核对同一人承担的任务'),
        ('林嘉宁','下级',8,'给骨干独立带队的机会','明确重大故障时谁可以接替指挥'),
        ('林沐','上级',3,'能把设备更新分批落实','最后两台同时投用前先主持一次故障恢复演练'),
        ('林沐','同级',4,'逐台检查减少了遗漏','设备验收前明确交易验证的分工'),
        ('周远航','上级',3,'切换方案完整，首次牵头按期交付','补充交易高峰的实测结果'),
        ('周远航','同级',5,'切换步骤便于跟随','补足异常时恢复旧版本的条件'),
        ('高帆','上级',3,'善于识别交易测试遗漏','兼岗任务重叠时提前确认替班'),
        ('高帆','同级',4,'能说清业务验证的重点','提前发出验证清单，便于其他人接手'),
        ('陈岳','同级',4,'复杂故障判断及时','把恢复交易的判断条件写入交接清单'),
        ('陈岳','下级',3,'演练分工明确','增加独立指挥恢复的练习'),
        ('李安','同级',4,'夜间交接及时清楚','在测试环境独立练习恢复连接'),
    ])

# Fixed V1.3 examples, keyed by the initial directory order only at projection time.
# Subsequent searches and sort changes always resolve by the same employment key.
ROSTER_CONTRIBUTIONS = (
    ("交易时段应急安排", "牵头人", "已验收", "统筹交易、结算和技术三方联演，两个交易时段均通过验证"),
    ("夜盘异常处置流程", "牵头人", "已采用", "协调三个岗位统一异常上报顺序，交接时间由 12 分钟缩短至 8 分钟"),
    ("交易参数调整清单", "经办人", "已采用", "核验 18 项参数，发现并修正两处生效日期差异"),
    ("做市商履约评价", "牵头人", "已完成", "完成 6 个品种的履约分析，提出两项报价质量改进建议"),
    ("异常交易预警优化", "牵头人", "试运行", "梳理 36 个误报样本，形成两条新规则，正在验证漏报情况"),
    ("盘中风险通知", "经办人", "已采用", "将通知名单按品种细分，减少 3 次重复通知"),
    ("交易权限变更核验", "经办人", "已完成", "完成 42 笔权限调整核验，退回 2 笔资料不全的申请"),
    ("大额交易影响分析", "研究分析", "已采用", "比较 4 个品种的大额委托影响，研究结论已用于参数调整"),
    ("开市前检查", "牵头人", "已验收", "组织 5 轮开市前核查，补齐 3 项跨系统检查"),
    ("会员交易咨询", "经办人", "已采用", "整理 26 个高频问题，补充 7 个操作实例供会员查阅"),
    ("交易连续性评估", "研究分析", "已完成", "用 3 次历史波动检验交易恢复方案，标出两个薄弱环节"),
    ("活跃合约流动性研究", "研究分析", "在推进", "完成 4 个合约的买卖价差分析，还需补充非活跃时段样本"),
    ("夜盘价格发现研究", "研究分析", "已完成", "完成 6 个月的日夜盘对照，区分开盘与连续交易的价格变化"),
    ("申报行为研究", "研究分析", "试运行", "形成 3 类申报行为的识别方法，正在用新月份数据检验"),
    ("关键岗位接续安排", "牵头人", "在推进", "梳理 12 个关键岗位，9 个岗位已确定接替人，另 3 个待落实"),
    ("跨部门轮岗安排", "牵头人", "已采用", "协调 5 个部门完成轮岗交接，明确到岗日期和带教人"),
    ("专业序列评价标准", "研究分析", "已采用", "比较 3 类专业岗位的职责，新增 4 个可核验的成果示例"),
    ("新员工带教安排", "协调人", "已完成", "组织 2 轮新人回访，为 6 名员工补充实践任务"),
    ("年度人才盘点", "牵头人", "已完成", "协调 4 个业务部门梳理梯队，识别两项跨部门培养需求"),
    ("人事档案校验", "经办人", "已采用", "比对 68 份岗位变动记录，修正 4 处兼岗起止日期"),
)


def supplement_directory(db):
    roster=db.execute("""SELECT emp,dept FROM members WHERE unit='集团本部'
      ORDER BY dept!='管理层',dept,CASE WHEN regexp_matches(trim(post),'(副总监|副主任|副部长|副总经理)$') THEN 1
      WHEN regexp_matches(trim(post),'(总监|主任|部长|总经理)$') THEN 0 ELSE 2 END,emp LIMIT 20""").fetchall()
    if [r[1] for r in roster] != ['交易部']*14+['人力资源部（党委组织部）']*6:
        raise ValueError('Unexpected simulation directory order')
    db.execute("CREATE TEMP TABLE directory_cast(emp VARCHAR PRIMARY KEY,actor VARCHAR UNIQUE)")
    db.executemany("INSERT INTO directory_cast VALUES (?,?)",[(r[0],'directory-'+str(i)) for i,r in enumerate(roster)])
    db.execute("UPDATE members SET insight_actor=c.actor FROM directory_cast c WHERE members.emp=c.emp")
    db.executemany("INSERT INTO insight_contributions VALUES (?,?,?,?,?,?)",[
        ('directory-'+str(i),'2026-11-'+str(10+i),*work) for i,work in enumerate(ROSTER_CONTRIBUTIONS)])
    # The management snapshot includes one supplementary graduate degree. Keep education history aligned.
    db.execute("""UPDATE members SET edu='硕士', degree='管理学硕士'
        WHERE edu IS NULL AND school IS NOT NULL AND major='财务管理' AND dept='业务创新部'""")


# Approved shifts belong to individual employees, never to a page or a parent total.
# The projection is scoped to the pinned simulation. Monthly rates are input for
# the seven cases. The work calendar and shift allocation are applied before aggregation.
SHIFT_CASES = {
    '林嘉宁': ((114.8,9),(116.5,12),(117.2,10)),
    '陈岳': ((141.1,31),(144.8,34),(148.6,36)),
    '高帆': ((135.4,32),(140.1,35),(145.2,38)),
    '周远航': ((115.6,10),(124.3,18),(132.4,24)),
    '林沐': ((118.8,12),(126.2,16),(136.5,26)),
    '李安': ((131.2,12),(134.9,10),(138.7,11)),
    '张晨': (None,None,(96.4,0)),
}


def simulation_absences(db):
    # A booked absence is represented by dated employee rows. Exclude short
    # enrolments, the cast and travel dates from the fixed November calendar.
    db.execute("""
        CREATE TEMP TABLE booked AS
        WITH eligible AS (
          SELECT m.emp, coalesce(m.dept='信息科技二部',false) tech, m.person_id,
            coalesce(a.days,0) AS days, w.hours/w.workdays pace
          FROM members m JOIN core.work_month w USING(person_id)
          LEFT JOIN (SELECT emp,count(DISTINCT d) AS days FROM leave_days_detail
            WHERE d BETWEEN '2026-11-01' AND '2026-11-30' GROUP BY emp) a USING(emp)
          WHERE w.month_on='2026-11-01' AND w.workdays>=10
            AND m.emp NOT IN (SELECT emp FROM insight_cast)
            AND m.emp NOT IN (SELECT emp FROM journeys WHERE e>='2026-11-01' AND b<='2026-11-30')
        ), ranked AS (
          SELECT *,row_number() OVER(PARTITION BY tech ORDER BY pace>=8.5,days DESC,emp) slot FROM eligible
        )
        SELECT emp, CASE WHEN slot<=IF(tech,1,8) THEN '病假'
            WHEN slot<=IF(tech,2,13) THEN '丧假'
            WHEN slot<=IF(tech,3,49) THEN '事假'
            WHEN NOT tech AND slot<=76 THEN '病假' ELSE '年假' END activity,
          CASE WHEN slot<=IF(tech,1,8) THEN 12
            WHEN slot<=IF(tech,3,13) THEN 3
            WHEN tech AND slot>11 THEN 1
            WHEN NOT tech AND slot BETWEEN 50 AND 134 THEN 3 ELSE 2 END duration,
          slot FROM ranked WHERE slot<=IF(tech,13,329);
        DELETE FROM leave_days_detail WHERE d BETWEEN '2026-11-01' AND '2026-11-30';
        INSERT INTO leave_days_detail
          WITH calendar AS (SELECT d::DATE AS day_on,row_number() OVER(ORDER BY d) n
            FROM generate_series(date '2026-11-01',date '2026-11-30',interval '1 day') s(d)
            WHERE isodow(d)<6)
          SELECT emp,day_on,activity,'出勤登记',1 FROM booked JOIN calendar
            ON n BETWEEN 1+slot%(22-duration) AND duration+slot%(22-duration);
        -- Apply the October holiday correction to the oldest booked days first.
        -- Keep the shift cases' original October leave dates.
        DELETE FROM leave_days_detail WHERE rowid IN (
          SELECT l.rowid FROM leave_days_detail l JOIN members m USING(emp)
          WHERE d BETWEEN '2026-10-01' AND '2026-10-31' AND emp NOT IN (SELECT emp FROM insight_cast)
          QUALIFY row_number() OVER(PARTITION BY coalesce(dept='信息科技二部',false)
            ORDER BY d,emp,l.rowid)<=IF(coalesce(dept='信息科技二部',false),33,673));
        DROP TABLE booked;
    """)


def simulation_shifts(db):
    db.execute("""CREATE TEMP TABLE planned_shifts(actor VARCHAR,mo INTEGER,rate DECIMAL(5,1),
        overtime INTEGER,PRIMARY KEY(actor,mo))""")
    db.executemany("INSERT INTO planned_shifts VALUES (?,?,?,?)", [
        (actor,i,*shift) for actor,plan in SHIFT_CASES.items()
        for i,shift in enumerate(plan,9) if shift is not None])
    # A change in booked days should not in itself change an employee's daily
    # intensity. Retain both the hour and day precision used by the month ledger.
    db.execute("""
        UPDATE monthly_work w SET
          hours=round(hours/workdays*(IF(month='2026-11-01',21,18)-leave_days),2),
          workdays=IF(month='2026-11-01',21,18)-leave_days
        WHERE month IN ('2026-10-01','2026-11-01') AND workdays>=10;
        CREATE TEMP TABLE shift_allocation AS
          SELECT w.emp,w.month,w.workdays,w.hours,p.rate,
            round(w.workdays*7*p.rate/100,2) AS scheduled
          FROM monthly_work w JOIN members m USING(emp)
          LEFT JOIN planned_shifts p ON p.actor=m.insight_actor AND month(w.month)=p.mo
          WHERE m.unit='集团本部' AND m.dept='信息科技二部'
            AND w.month BETWEEN '2026-09-01' AND '2026-11-01';
        -- A named on-call duty shift replaces work covered by the rest of the same team.
        -- Divide that change over its other scheduled days, once, before grouping.
        UPDATE monthly_work w SET hours=coalesce(s.scheduled,round(s.hours-s.workdays*s.reassigned,2))
          FROM (SELECT *,sum(scheduled-hours) OVER(PARTITION BY month)/
            nullif(sum(workdays) FILTER(WHERE rate IS NULL) OVER(PARTITION BY month),0) reassigned
            FROM shift_allocation) s
          WHERE w.emp=s.emp AND w.month=s.month;
        DROP TABLE shift_allocation;
    """)


def simulation_staffing(db):
    # Supplement the annual personnel decision register, not the derived department totals.
    db.execute("""
        INSERT INTO movements
        WITH candidates AS (
          SELECT emp,dept,post,grade,coalesce(dept='信息科技二部',false) tech,
            row_number() OVER(PARTITION BY coalesce(dept='信息科技二部',false)
              ORDER BY post LIKE '%总监' DESC,hash(emp,'annual'),emp) seq
          FROM members WHERE company_years>=3 AND years<52 AND post NOT LIKE '%试用%'
            AND emp NOT IN (SELECT emp FROM insight_cast)
            AND emp NOT IN (SELECT emp FROM movements WHERE reason='晋升' AND event_day>='2026-01-01')
        )
        SELECT emp,DATE '2026-07-01',DATE '2026-07-01','晋升','年度晋升','annual-'||emp,
            dept,dept,post,post,NULL FROM candidates WHERE seq<=IF(tech,3,78);
        CREATE TEMP TABLE career_decisions AS
          WITH ranked AS (
            SELECT m.emp,coalesce(m.dept='信息科技二部',false) tech,
              row_number() OVER(PARTITION BY coalesce(m.dept='信息科技二部',false)
                ORDER BY m.post LIKE '%总监' DESC,m.post LIKE '%经理' DESC,m.emp) seq
            FROM members m JOIN (SELECT DISTINCT emp FROM movements
              WHERE reason='晋升' AND year(event_day)=2026) j USING(emp))
          SELECT emp,seq<=IF(tech,1,26) management FROM ranked;
        CREATE TEMP TABLE succession AS
          WITH candidates AS (
            SELECT m.emp,m.insight_actor,m.post,m.unit,r.overlap,
              CASE WHEN m.dept='信息科技二部' THEN '技术'
                WHEN m.unit='物业公司' THEN '物业' ELSE '其他' END AS section,
              m.years
            FROM members m LEFT JOIN next_rotation r USING(emp)
            WHERE (r.emp IS NULL OR r.overlap) AND (m.dept IS NOT NULL OR m.unit<>'集团本部')
              AND (m.emp NOT IN (SELECT emp FROM insight_cast) OR m.insight_actor='陈岳')
          ), ranked AS (
            SELECT *,row_number() OVER(PARTITION BY section ORDER BY
              coalesce(overlap,false) DESC,coalesce(insight_actor='陈岳',false) DESC,years DESC,emp) seq
            FROM candidates
          )
          SELECT emp,CASE WHEN insight_actor='陈岳' THEN DATE '2027-05-31'
            WHEN section='技术' THEN DATE '2027-10-31'
            WHEN section='物业' AND overlap THEN DATE '2027-06-30'
            WHEN section='物业' AND seq=12 THEN DATE '2027-12-10'
            WHEN section='物业' AND seq>35 THEN DATE '2029-11-30'
            ELSE last_day(DATE '2027-01-01'+((seq-1)*interval '1 month')) END AS due,
            CASE WHEN section='物业' THEN seq NOT IN (1,7,10)
                 WHEN section='技术' THEN seq<>1 ELSE seq%5<>0 END AS ready
          FROM ranked WHERE seq<=CASE section WHEN '技术' THEN 2 WHEN '物业' THEN 37 ELSE 29 END;
    """)


def simulation_roster(db):
    # Recover actual exits from the historical register. A change of employing
    # entity with current membership is not a departure from the group.
    db.execute("""
        CREATE TEMP TABLE employment_periods AS
          SELECT person_id,joined_company joined_on,NULL::DATE left_on FROM members
          UNION ALL
          SELECT e.person_id,min(e.from_on),max(e.until_on)
          FROM core.employment e ANTI JOIN members m USING(person_id)
          GROUP BY e.person_id HAVING max(e.until_on) BETWEEN DATE '2026-01-01' AND DATE '2026-11-30';
        CREATE TEMP TABLE unit_events AS
          WITH inbound AS (
            SELECT m.emp, m.insight_actor, m.joined_company, r.exchange,
              row_number() OVER(ORDER BY coalesce(m.insight_actor='张晨',false) DESC,
                coalesce(r.exchange,false) DESC,m.post LIKE '%总监',m.post_start DESC,m.emp) seq
            FROM members m LEFT JOIN next_rotation r USING(emp)
            WHERE m.dept='信息科技二部' AND m.unit='集团本部'
              AND (m.emp NOT IN (SELECT emp FROM insight_cast) OR m.insight_actor='张晨')
          ), outbound AS (
            SELECT emp,row_number() OVER(ORDER BY post_start DESC,emp) seq FROM members
            WHERE unit='集团本部' AND dept='信息科技一部' AND company_years>=3 AND post NOT LIKE '%总监'
          )
          SELECT emp, CASE WHEN seq<=3 THEN DATE '2026-11-02' WHEN seq=4 THEN DATE '2026-05-11'
            WHEN seq=5 THEN DATE '2026-03-16' ELSE DATE '2026-01-05' END AS d,
            1 AS delta, CASE WHEN insight_actor='张晨' THEN '入职' ELSE '内部到岗' END AS reason,
            CASE WHEN seq=1 THEN '交易系统运行组' WHEN seq=2 THEN '灾备保障组' ELSE '基础设施组' END AS team
          FROM inbound WHERE seq<=6
          UNION ALL SELECT emp,DATE '2026-11-02',-1,'内部调出','技术管理组' FROM outbound WHERE seq=1;
        UPDATE members m SET dept_start=e.d FROM unit_events e WHERE m.emp=e.emp;
        UPDATE portrait_people p SET dept_start=e.d,team=IF(e.delta=1,e.team,p.team)
          FROM unit_events e WHERE p.emp=e.emp;
        INSERT INTO movements
          SELECT e.emp,e.d,e.d,e.reason,'内部调动','internal-'||e.emp,
            IF(e.delta=1,NULL,'信息科技二部'),m.dept,NULL,m.post,NULL
          FROM unit_events e JOIN members m USING(emp) WHERE e.reason<>'入职';
    """)


def prepare_monthly_load(db):
    db.execute("""
      CREATE TEMP TABLE employee_load AS
        WITH person_month AS (
          SELECT emp,month,sum(workdays) AS days,sum(hours) AS hours FROM monthly_work
          WHERE month BETWEEN '2025-10-01' AND '2026-11-01' AND hours>=0 AND workdays>0
          GROUP BY emp,month
        ), flags AS (
          SELECT *,days>=10 AND hours>=8.5*days busy FROM person_month
        )
        SELECT *,count(*) FILTER(WHERE busy) OVER(PARTITION BY emp ORDER BY month
          RANGE BETWEEN INTERVAL '2 months' PRECEDING AND CURRENT ROW)=3 AS sustained FROM flags;
      CREATE TEMP TABLE leave_changes AS
        WITH ranks AS (
          SELECT m.emp,m.unit,m.dept,m.insight_actor,e.sustained,e.busy,
            row_number() OVER(PARTITION BY m.unit,m.dept='信息科技二部'
              ORDER BY e.sustained DESC,e.busy DESC,e.hours/e.days DESC,m.emp) AS priority
          FROM members m JOIN employee_load e USING(emp)
          WHERE e.month='2026-11-01' AND e.days>=10 AND m.dept IS NOT NULL
        )
        SELECT emp,CASE WHEN insight_actor='陈岳' OR
            (unit='商务运营公司' AND priority<=3) OR (unit='飞创公司' AND priority=1) THEN 2 ELSE 1 END AS changes
        FROM ranks WHERE insight_actor='陈岳' OR (dept='信息科技二部' AND priority=4)
          OR (dept<>'信息科技二部' AND priority<=CASE unit WHEN '商务运营公司' THEN 3 WHEN '飞创公司' THEN 5
            WHEN '集团本部' THEN 3 WHEN '飞泰公司' THEN 2 WHEN '物业公司' THEN 2 ELSE 0 END);
    """)

def rotation_schedule(db,release):
    """Fixed planning exercise for the designated offline roster, separate from completed moves."""
    db.execute("""CREATE TEMP TABLE next_rotation (
        emp VARCHAR PRIMARY KEY, due DATE, destination VARCHAR, ready BOOLEAN,
        exchange BOOLEAN, overlap BOOLEAN, handover VARCHAR)""")
    if release != INSIGHT_RELEASE:
        return
    # One plan per employee. Mix departments within each previously agreed group total.
    db.execute("""
        INSERT INTO next_rotation
        WITH quota(unit,slots) AS (VALUES ('集团本部',38),('飞创公司',32),('物业公司',24),
            ('飞泰公司',16),('商务运营公司',12),('行政服务公司',8),('研究中心',5)),
        candidates AS (
          SELECT m.*,q.slots,
            CASE WHEN insight_actor='高帆' THEN '演练'
                 WHEN insight_actor='林沐' THEN '设施'
                 WHEN emp='DCEFCE00001' AND dept='信息科技二部' THEN '交流'
                 WHEN emp IN ('DCEE00345','DCEE00464') AND dept='交易部' THEN '交易'
                 WHEN emp='DCEE00350' AND dept LIKE '人力资源部%' THEN '人事'
                 WHEN unit='物业公司' AND dept='工程部' AND post='强电技工' THEN '设备'
                 ELSE '' END scenario
          FROM members m JOIN quota q USING(unit)
          WHERE coalesce(dept,'')<>'' AND post_years>=1
            AND post NOT LIKE '%试用%' AND emp NOT IN
            (SELECT emp FROM movements WHERE reason='轮岗' AND event_day BETWEEN '2026-01-01' AND '2026-12-19')
        ), ranked AS (
          SELECT *,row_number() OVER(PARTITION BY unit,dept ORDER BY scenario<>'' DESC,emp) AS turn
          FROM candidates
          WHERE insight_actor IS NULL OR scenario<>''
        ), selected AS (
          SELECT *,row_number() OVER(PARTITION BY unit ORDER BY
            (scenario IN ('交流','演练','设施','交易','人事') OR scenario='设备' AND turn=1) DESC,turn,dept,emp) AS rn
          FROM ranked WHERE dept<>'信息科技二部' OR scenario<>''
        ), picks AS (
          SELECT *,scenario='设备' AND rn=1 AS maintenance,
            row_number() OVER(ORDER BY unit,rn) AS seq
          FROM selected WHERE rn<=slots
        )
        SELECT emp,
          CASE WHEN scenario='演练' OR maintenance THEN date '2027-03-01'
               WHEN scenario='设施' THEN date '2027-06-01'
               WHEN scenario='交流' THEN date '2027-01-04'
               ELSE list_extract(['2027-01-04','2027-02-22','2027-03-08','2027-04-06','2027-05-10','2027-06-07',
                 '2027-07-05','2027-08-02','2027-09-06','2027-10-11','2027-11-01','2027-12-06'],1+seq%12)::DATE END,
          CASE WHEN scenario='演练' THEN '灾备保障组 · 交易系统恢复验证'
               WHEN scenario='设施' THEN '灾备保障组 · 设备巡检'
               WHEN scenario='交流' THEN '灾备保障组 · 备用系统巡检'
               WHEN maintenance THEN '设备维护 · 交接带教'
               WHEN dept='交易部' THEN '交易监测与应急处置'
               WHEN dept LIKE '人力资源部%' THEN '岗位管理与人才培养'
               WHEN seq%3=0 THEN '跨部门交流' ELSE '部门内换岗' END,
          CASE WHEN scenario='演练' OR maintenance OR emp='DCEE00464' THEN false
               WHEN scenario IN ('设施','交流','交易','人事') THEN true ELSE seq%5<>0 END,
          scenario='交流',maintenance OR (rn=1 AND unit IN ('飞创公司','飞泰公司','行政服务公司')),
          CASE WHEN scenario='演练' THEN '演练协调和原值班安排均需明确接手人，先完成一次共同值班。'
               WHEN scenario='设施' THEN '设备巡检已有人接手，轮岗前共同完成一次故障处置。'
               WHEN scenario='交流' THEN '11 月已到组交流，先跟班巡检，独立值守前还需完成应急操作考核。'
               WHEN maintenance THEN '6 月预计退休。3 月轮岗前需确定一名能独立值守的接替人。'
               ELSE '' END
        FROM picks""")
    if db.execute("SELECT count(*),sum(overlap::INT),sum(exchange::INT) FROM next_rotation").fetchone()!=(135,4,1):
        raise ValueError("Unexpected rotation schedule for this simulation")

def prepare_portrait(db, release=None):
    if db.execute("SELECT count(*) FROM duckdb_tables() WHERE temporary AND table_name='portrait_staff'").fetchone()[0]:
        return
    db.execute("""
    CREATE TEMP TABLE extra_study(emp VARCHAR,school VARCHAR,major VARCHAR,education VARCHAR,
        degree VARCHAR,start_date DATE,finish DATE);
    CREATE TEMP TABLE roster_details(actor VARCHAR PRIMARY KEY,specialty VARCHAR,next_check VARCHAR,
        leader BOOLEAN,novice BOOLEAN,peers INTEGER,reports INTEGER);
    CREATE TEMP TABLE insight_awards(actor VARCHAR,issue_date DATE,title VARCHAR,award VARCHAR);
    CREATE TEMP TABLE insight_feedback(actor VARCHAR,role_name VARCHAR,respondents INTEGER,strength VARCHAR,development VARCHAR);
    CREATE TEMP TABLE insight_contributions(actor VARCHAR,event_day DATE,task VARCHAR,role_name VARCHAR,status VARCHAR,contribution VARCHAR);
    CREATE TEMP TABLE members AS
    WITH education AS (
      SELECT *,CASE WHEN degree LIKE '%博士%' THEN 4 WHEN degree LIKE '%硕士%' THEN 3
        WHEN degree LIKE '%学士%' OR education_level='大学' THEN 2
        WHEN education_level IN ('中专','高中','初中','大专') THEN 1 END AS lvl
      FROM core.education WHERE finish_on<=DATE '2026-12-19'
      QUALIFY row_number() OVER(PARTITION BY person_id ORDER BY lvl DESC NULLS LAST,finish_on DESC,id)=1
    )
    SELECT m.person_id,m.unit_id,m.dept_id,m.basis,e.staff_no emp,v.display_name AS alias,
      m.unit_name AS unit,CASE WHEN m.pending THEN NULL
        ELSE split_part(m.display_path,' / '||m.unit_name||' / ',2) END AS dept,
      CASE WHEN u.depth>2 THEN parent.display_name ELSE u.display_name END parent_org,
      v.sex_code sex,v.birth_date,v.work_start,date_sub('year',v.birth_date,m.basis) AS years,
      e.from_on joined_company,date_sub('year',e.from_on,m.basis) company_years,
      j.title post,j.family,a.from_on post_start,date_sub('year',a.from_on,m.basis) post_years,
      af.from_on dept_start,gh.grade,gh.from_on grade_start,
      CASE ed.lvl WHEN 4 THEN '博士' WHEN 3 THEN '硕士' WHEN 2 THEN '本科'
        WHEN 1 THEN '其他' END edu,ed.major,ed.school,ed.degree,
      l.name sector,a.id assignment_id,NULL::VARCHAR AS insight_team,
      NULL::DATE AS insight_since,NULL::VARCHAR AS insight_actor
    FROM mart.org_membership m JOIN mart.roster r USING(person_id)
    JOIN core.person_version v ON v.person_id=m.person_id AND v.from_on<=m.basis AND (v.until_on IS NULL OR m.basis<v.until_on)
    JOIN core.employment e ON e.person_id=m.person_id AND e.employer_id=m.unit_id
        AND e.from_on<=m.basis AND (e.until_on IS NULL OR m.basis<e.until_on)
    JOIN mart.org_directory u ON u.org_id=m.unit_id
    LEFT JOIN mart.org_directory parent ON parent.org_id=u.parent_id
    LEFT JOIN mart.active_assignment aa ON aa.person_id=m.person_id AND aa.kind='PRIMARY'
    LEFT JOIN core.assignment a ON a.id=aa.assignment_id
    LEFT JOIN core.job_version j ON j.job_id=r.job_id AND j.from_on<=m.basis AND (j.until_on IS NULL OR m.basis<j.until_on)
    LEFT JOIN core.admin_affiliation af ON af.employment_id=e.id AND af.org_id=m.dept_id
        AND af.from_on<=m.basis AND (af.until_on IS NULL OR m.basis<af.until_on)
    LEFT JOIN core.grade_history gh ON gh.person_id=m.person_id AND gh.from_on<=m.basis
        AND (gh.until_on IS NULL OR m.basis<gh.until_on)
    LEFT JOIN education ed ON ed.person_id=m.person_id
    LEFT JOIN mart.active_line l ON l.target_id=m.person_id;

    """)
    prepare_review_history(db,release)
    if release == INSIGHT_RELEASE:
        apply_insight_cast(db)
        supplement_directory(db)
        complete_roster_background(db)
    db.execute("""
    CREATE TEMP TABLE portrait_people AS SELECT m.emp,m.alias,m.unit,m.dept,m.parent_org,
      m.dept_start,m.family,m.sector,m.major AS major_group,b.emp boss,
      m.insight_team AS team,NULL::VARCHAR AS core_skill
    FROM members m LEFT JOIN core.reporting t ON t.member_id=m.assignment_id
      AND t.from_on<=m.basis AND (t.until_on IS NULL OR t.until_on>m.basis)
    LEFT JOIN members b ON t.manager_id=b.assignment_id;

    CREATE TEMP VIEW identity_card AS SELECT emp 工号,alias 姓名,years 周岁,post 主档岗位,grade 职级,
      edu 最高学历,degree 最高学位,school 最高学历院校,major 专业,work_start 参加工作日期,
      joined_company 加入公司日期,birth_date 出生日期 FROM members;

    CREATE TEMP TABLE attendance_window AS SELECT m.emp,a.work_on work_day,a.clock_in::TIMESTAMP::TIME day_in,
      a.clock_out::TIMESTAMP::TIME day_out,a.hours,replace(a.state,'SIM:','') AS activity
    FROM core.attendance a JOIN members m USING(person_id)
    WHERE work_on BETWEEN '2026-12-07' AND '2026-12-19';
    CREATE TEMP VIEW work_week AS SELECT * FROM attendance_window WHERE work_day<='2026-12-13';

    CREATE TEMP TABLE journeys AS SELECT m.emp,t.from_at::DATE b,t.until_at::DATE e,
      NULL::VARCHAR destination,t.purpose_code purpose,'出差登记' origin
    FROM core.trip t JOIN members m USING(person_id) WHERE t.until_at::DATE<=m.basis
      AND (m.insight_since IS NULL OR t.from_at::DATE>=m.insight_since) AND t.from_at<=t.until_at AND t.state='RECORDED';

    """)
    if release == INSIGHT_RELEASE:
        prepare_simulation_trips(db)
    db.execute("""
    CREATE TEMP TABLE leave_days_detail AS
      SELECT m.emp,a.work_on d,replace(a.state,'SIM:','') activity,'出勤登记' origin,
        1 AS leave_days FROM core.attendance a JOIN members m USING(person_id)
      WHERE a.state IN ('SIM:年假','SIM:事假','SIM:已批休假') AND a.work_on<=m.basis AND (m.insight_since IS NULL OR a.work_on>=m.insight_since);

    """)
    if release == INSIGHT_RELEASE:
        simulation_absences(db)
    db.execute("""
    CREATE TEMP TABLE monthly_work AS
    WITH trips AS (SELECT emp,date_trunc('month',CASE WHEN EXISTS(
      SELECT 1 FROM members WHERE insight_actor='directory-0') THEN b ELSE e END) mo,count(*) n FROM journeys GROUP BY ALL),
    absence AS (SELECT emp,date_trunc('month',d) mo,count(distinct d) AS days,
      count(distinct d) FILTER(WHERE activity='年假') annual FROM leave_days_detail GROUP BY ALL),
    courses AS (SELECT person_id,date_trunc('month',learned_on) mo,count(*) n FROM core.training
      WHERE learned_on<='2026-12-19' GROUP BY ALL)
    SELECT m.emp,w.month_on AS month,w.workdays,w.hours,w.project_hours,w.study_hours,w.trip_hours,
      coalesce(t.n,0) trips,coalesce(a.days,0) leave_days,coalesce(a.annual,0) annual,
      p.projects,c.n courses
    FROM core.work_month w JOIN members m USING(person_id)
    LEFT JOIN trips t ON t.emp=m.emp AND t.mo=w.month_on
    LEFT JOIN absence a ON a.emp=m.emp AND a.mo=w.month_on
    LEFT JOIN mart.project_by_month p ON p.person_id=w.person_id AND p.month_on=w.month_on
    LEFT JOIN courses c ON c.person_id=w.person_id AND c.mo=w.month_on
    WHERE w.month_on<=m.basis
      AND (m.insight_since IS NULL OR w.month_on>=date_trunc('month',m.insight_since));

    CREATE TEMP VIEW qualifications AS SELECT m.emp 工号,c.credential_type 资格类型,
      c.credential_type 资格名称,c.level_code 资格等级,c.issued_on 颁发日期,
      NULL::INT 到期年度,NULL::INT 撤销年度 FROM core.credential c JOIN members m USING(person_id)
      WHERE c.issued_on IS NULL OR c.issued_on<=m.basis;
    CREATE TEMP VIEW annual_reviews AS SELECT m.emp 工号,r.review_year 考核年度,r.grade 考核等级,
      r.confirmed_on 考核日期,r.score 绩效分数,r.scheme 考核方案 FROM portrait_reviews r JOIN members m USING(person_id)
      WHERE (m.insight_since IS NULL OR r.review_year>=year(m.insight_since));
    CREATE TEMP VIEW grade_changes AS SELECT m.emp 工号,g.grade 职级,g.from_on 生效日期,g.until_on 截止日期,
      g.from_on 职级起始日期,g.id row_no FROM core.grade_history g JOIN members m USING(person_id)
      WHERE m.insight_actor IS NULL OR m.insight_actor NOT IN ('林沐','林嘉宁','张晨')
      UNION ALL SELECT emp,grade,grade_start,NULL,grade_start,'current-'||emp
      FROM members WHERE insight_actor IN ('林沐','林嘉宁','张晨')
      UNION ALL SELECT emp,IF(insight_actor='林沐','经理助理','副总监'),
        IF(insight_actor='林沐',joined_company,DATE '2016-05-20'),grade_start-1,
        IF(insight_actor='林沐',joined_company,DATE '2016-05-20'),'previous-'||emp
      FROM members WHERE insight_actor IN ('林沐','林嘉宁');
    CREATE TEMP VIEW schooling AS SELECT m.emp,e.school,
      IF(m.insight_actor='陈岳' AND e.degree='工商管理硕士','工商管理',e.major) AS major,e.education_level education,
      CASE WHEN EXISTS(SELECT 1 FROM members WHERE insight_actor='directory-0')
        AND m.edu='硕士' AND m.dept='业务创新部' AND m.major='财务管理' AND e.school=m.school
        AND e.major=m.major AND e.degree IS NULL THEN m.degree ELSE e.degree END AS degree,
      e.start_on start_date,e.finish_on finish FROM core.education e JOIN members m USING(person_id)
      WHERE e.start_on IS NULL OR e.start_on<=m.basis
      UNION ALL SELECT * FROM extra_study;
    CREATE TEMP VIEW assessments AS SELECT m.emp,a.session_key assessment_id,'专项测评' kind,
      a.assessed_on period_start,NULL::DATE period_end,a.assessed_on assessment_date,
      NULL::VARCHAR dimension,a.indicator,a.score,a.grade FROM core.assessment a JOIN members m USING(person_id)
      WHERE a.assessed_on IS NULL OR a.assessed_on<=m.basis AND (m.insight_since IS NULL OR a.assessed_on>=m.insight_since);
    CREATE TEMP VIEW recognitions AS SELECT m.emp 工号,r.kind 记录类型,r.occurred_on 发生日期,
      CASE WHEN revoked_on<=m.basis THEN 'Y' ELSE 'N' END 撤销标记,NULL::VARCHAR 记录名称,
      r.level_code 记录等级,r.id row_no FROM core.recognition r JOIN members m USING(person_id)
      WHERE (m.insight_since IS NULL OR r.occurred_on>=m.insight_since)
      UNION ALL SELECT m.emp,'奖励',a.issue_date,'N',a.title,a.award,'award-'||m.emp
      FROM insight_awards a JOIN members m ON a.actor=m.insight_actor;
    CREATE TEMP TABLE movements AS SELECT m.emp,x.effective_on event_day,x.effective_on effective_day,
      x.reason,x.kind,x.id event_no,NULL::VARCHAR old_department,NULL::VARCHAR new_department,
      NULL::VARCHAR old_post,NULL::VARCHAR new_post,NULL::VARCHAR old_grade
      FROM core.movement x JOIN members m USING(person_id) WHERE x.effective_on<=m.basis AND (m.insight_since IS NULL OR x.effective_on>=m.insight_since)
      UNION ALL SELECT emp,grade_start,grade_start,'晋升','年度晋升','promotion-'||emp,dept,dept,post,post,'经理助理'
      FROM members WHERE insight_actor='林沐';
    CREATE TEMP VIEW job_history AS
      SELECT m.emp,'GROUP_INTERNAL' AS scope,CASE a.kind WHEN 'PRIMARY' THEN '主要任职' ELSE '兼任' END AS assignment,
        CASE WHEN a.id=m.assignment_id THEN m.post_start ELSE a.from_on END AS starts,
        a.until_on-1 AS ends,u.name employer,o.name org,o.name department,
        CASE WHEN a.id=m.assignment_id THEN m.post ELSE j.title END AS post,
        NULL::VARCHAR grade,NULL::VARCHAR change_type,a.org_id dept_id
      FROM core.assignment a JOIN core.employment e ON e.id=a.employment_id
      JOIN members m ON m.person_id=e.person_id
      LEFT JOIN core.org_version u ON u.org_id=e.employer_id
      LEFT JOIN core.org_version o ON o.org_id=a.org_id
      LEFT JOIN core.job_version j ON j.job_id=a.job_id WHERE a.from_on<=m.basis
      UNION ALL SELECT m.emp,'PRE_ENTRY','入职前',x.from_on,x.until_on-1,x.employer,NULL,NULL,x.title,NULL,NULL,NULL
      FROM core.experience x JOIN members m USING(person_id) WHERE x.from_on<=m.basis;
    CREATE TEMP VIEW specialties AS SELECT m.emp,x.specialty focus,x.from_on AS starts,x.until_on-1 AS ends
      FROM core.experience x JOIN members m USING(person_id) WHERE x.specialty IS NOT NULL;
    CREATE TEMP VIEW assignments AS SELECT m.emp,t.task_code task_name,r.role_code responsibility_role,
      r.from_on assigned_date,NULL::DATE actual_end_date,NULL::VARCHAR task_status_source
      FROM core.task_role r JOIN members m USING(person_id) JOIN core.task t ON t.id=r.task_id
      WHERE r.from_on<=m.basis AND (m.insight_since IS NULL OR r.from_on>=m.insight_since)
      UNION ALL SELECT m.emp,i.task,i.role_name,i.event_day,
        IF(i.status IN ('已验收','已采用','已完成'),i.event_day,NULL),i.status
      FROM insight_contributions i JOIN members m ON i.actor=m.insight_actor
      WHERE NOT starts_with(i.actor,'directory-work-');
    CREATE TEMP VIEW coursework AS SELECT m.emp,t.learned_on on_day,t.course,t.hours,s.name skill,
      NULL::VARCHAR AS level,NULL::DOUBLE score FROM core.training t JOIN members m USING(person_id)
      LEFT JOIN core.training_skill ts ON ts.training_id=t.id LEFT JOIN core.skill s ON s.id=ts.skill_id
      WHERE (m.insight_since IS NULL OR t.learned_on>=m.insight_since);
    CREATE TEMP VIEW project_months AS SELECT m.emp,p.project_id,j.project_code AS project,p.month_on AS month,
      p.month_on start_day,least(last_day(p.month_on),m.basis) end_day,p.role_code AS role,
      NULL::VARCHAR result,p.hours FROM core.project_effort p JOIN members m USING(person_id)
      JOIN core.project j ON j.id=p.project_id WHERE p.month_on<=m.basis
      AND (m.insight_since IS NULL OR p.month_on>=date_trunc('month',m.insight_since));
    CREATE TEMP VIEW work_products AS SELECT m.emp,d.id project_id,d.title,d.delivered_on AS starts,d.delivered_on AS ends,
      c.role_code AS role,NULL::VARCHAR status,NULL::VARCHAR contribution,
      NULL::VARCHAR reviewed,NULL::VARCHAR adopted FROM core.deliverable d
      JOIN core.contributor c ON d.id=c.deliverable_id JOIN members m USING(person_id)
      WHERE (m.insight_since IS NULL OR d.delivered_on>=m.insight_since)
      UNION ALL SELECT m.emp,IF(starts_with(i.actor,'directory-work-'),'personal-'||i.actor,'work-'||i.task),
        i.task,i.event_day,i.event_day,i.role_name,i.status,i.contribution,
        IF(i.status='已验收',i.status,NULL),IF(i.status='已采用',i.status,NULL)
      FROM insight_contributions i JOIN members m ON i.actor=m.insight_actor;
    CREATE TEMP VIEW applied_skills AS SELECT m.emp,t.learned_on on_day,s.name skill,p.practiced_on practice_day,
      NULL::VARCHAR title,p.role_code AS role,NULL::VARCHAR observation
      FROM core.practice_link l JOIN core.practice p ON p.id=l.practice_id JOIN members m USING(person_id)
      JOIN core.training_skill ts ON ts.id=l.training_skill_id JOIN core.training t ON t.id=ts.training_id
      JOIN core.skill s ON s.id=p.skill_id WHERE l.confirmed AND (m.insight_since IS NULL OR t.learned_on>=m.insight_since);
    CREATE TEMP VIEW assessed_skills AS SELECT m.emp,s.family skill_category,s.name skill_name,
      r.rating skill_level,r.assessed_on assessed_date FROM core.skill_review r JOIN members m USING(person_id)
      JOIN core.skill s ON s.id=r.skill_id WHERE (m.insight_since IS NULL OR r.assessed_on>=m.insight_since);
    CREATE TEMP VIEW leave_quota AS SELECT m.emp,year(l.from_on) y,l.quota FROM core.leave_balance l
      JOIN members m USING(person_id) WHERE l.kind='年假';

    """)
    rotation_schedule(db,release)
    if release == INSIGHT_RELEASE:
        simulation_shifts(db)
        simulation_staffing(db)
        simulation_roster(db)
        prepare_monthly_load(db)
        add_roster_cases(db)
    db.execute("""
    CREATE TEMP TABLE portrait_staff AS
    WITH week AS (SELECT emp,sum(hours) total_hours,count(day_out) punches,
        sum(floor(epoch(day_out)/60))::BIGINT minutes_sum FROM work_week WHERE hours BETWEEN 0 AND 24 GROUP BY emp),
    travel AS (SELECT emp,count(*) trips FROM journeys WHERE b>='2026-01-01' GROUP BY emp),
    leave_total AS (SELECT emp,count(DISTINCT d) leave_days FROM leave_days_detail WHERE d>='2026-01-01' GROUP BY emp),
    jobs AS (SELECT emp,count(distinct post) posts FROM job_history WHERE assignment='主要任职' GROUP BY emp),
    moves AS (SELECT emp,count(*) FILTER(WHERE reason='晋升') promoted,
      count(*) FILTER(WHERE reason='轮岗') rotated FROM movements GROUP BY emp)
    SELECT m.*,true AS active,
      CASE WHEN ends_with(post,'副总监') THEN 1 WHEN ends_with(post,'总监') THEN 0 ELSE 2 END org_rank,
      CASE WHEN years IS NULL THEN NULL WHEN years<30 THEN '30岁以下' WHEN years<40 THEN '30–39岁'
        WHEN years<50 THEN '40–49岁' ELSE '50岁及以上' END band,
      grade grade_group,CASE WHEN activity IN ('事假','年假','已批休假') THEN '休假'
        WHEN activity IN ('出差','在岗') THEN activity ELSE '未登记' END work_status,
      NULL::DATE retirement,(SELECT due FROM next_rotation r WHERE r.emp=m.emp) rotation_due,NULL::VARCHAR ethnic,NULL::VARCHAR birthplace,
      NULL::VARCHAR category,NULL::VARCHAR affiliation,NULL::INTEGER reports,NULL::INTEGER papers,
      CASE WHEN company_years IS NULL THEN NULL WHEN company_years<3 THEN '不足3年'
        WHEN company_years<5 THEN '3至不足5年' WHEN company_years<10 THEN '5至不足10年'
        WHEN company_years<15 THEN '10至不足15年' ELSE '15年以上' END tenure_band,
      date_sub('month',joined_company,basis) tenure_months,
      coalesce(trips,0) trips,coalesce(leave_days,0) leave_days,minutes_sum,punches,total_hours,
      (total_hours IS NOT NULL)::INT AS weeks,true has_profile,true is_demo,
      coalesce(posts,0) posts,coalesce(promoted,0) promoted,coalesce(rotated,0) rotated,
      list_filter([IF(company_years>=10,'入司满10年',NULL),IF(post_years>=5,'现岗满5年',NULL),
        IF(posts>1,'有多岗经历',NULL),IF(promoted>0,'有晋升记录',NULL),IF(rotated>0,'有轮岗记录',NULL),
        IF(emp IN (SELECT 工号 FROM qualifications),'有资格登记',NULL),
        IF(emp IN (SELECT 工号 FROM recognitions WHERE 记录类型 IN ('党内奖励','奖励','竞赛获奖','各类表彰')
           AND 撤销标记='N' AND 发生日期<=DATE '2026-12-19'),'有历史奖励表彰记录',NULL),
        IF(trips>0,'年内有已完成出差',NULL)], x -> x IS NOT NULL) AS tags
    FROM members m LEFT JOIN week USING(emp) LEFT JOIN travel USING(emp)
      LEFT JOIN leave_total USING(emp) LEFT JOIN jobs USING(emp) LEFT JOIN moves USING(emp)
      LEFT JOIN (SELECT emp,activity FROM attendance_window WHERE work_day='2026-12-19') today USING(emp);
    """)
    if release == INSIGHT_RELEASE:
        db.execute("""UPDATE portrait_staff p SET retirement=s.due,
            tags=list_append(p.tags,'未来三年预计退休') FROM succession s WHERE s.emp=p.emp;
            UPDATE portrait_staff SET tags=list_append(tags,'至明年底有轮岗计划') WHERE rotation_due IS NOT NULL;""")
    count = db.execute('SELECT count(*) FROM mart.roster').fetchone()[0]
    if db.execute("""SELECT count(*),count(DISTINCT emp),count(DISTINCT person_id),
        count(*) FILTER(WHERE dept_id IS NOT NULL AND coalesce(dept,'')='') FROM portrait_staff""").fetchone() != (count,count,count,0):
        raise ValueError("Invalid active employment or administrative scope")
    if db.execute("SELECT count(*) FROM portrait_people").fetchone()[0]!=count:
        raise ValueError("Ambiguous reporting relation")
