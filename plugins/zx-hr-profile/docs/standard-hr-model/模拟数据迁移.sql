-- 仅在 migrate.py 的隔离候选库中执行。s_* 是每个来源的只读临时视图。
CREATE TEMP MACRO pid(x) AS 'P:' || sha256(x);
CREATE TEMP MACRO unit_id(x) AS 'U:' || sha256(x);
CREATE TEMP MACRO dep_id(u, d) AS
    CASE WHEN d IS NULL THEN unit_id(u) ELSE 'D:' || sha256(to_json([u,d])) END;
CREATE TEMP MACRO job_key(x) AS 'J:' || sha256(x);
CREATE TEMP MACRO skill_key(x) AS 'S:' || sha256(x);
CREATE TEMP MACRO basis_day() AS (SELECT basis FROM ingest.release);

-- 暂存发布前的例外清单，原值始终可以按 rid 找回。
CREATE TEMP TABLE flags(rid VARCHAR, code VARCHAR, impact VARCHAR, action VARCHAR);
CREATE TEMP TABLE links(owner_row VARCHAR, extra_row VARCHAR, purpose VARCHAR);

INSERT INTO core.person SELECT pid(工号),pid(工号),rid FROM s_person;
INSERT INTO ingest.identity_map
SELECT rid,'simulation','staff_no',工号,'core.person',pid(工号),basis_day(),NULL,
       'SIM_UNIQUE_IN_SNAPSHOT' FROM s_person;
INSERT INTO core.person_version
SELECT p.rid,pid(工号),姓名,出生日期,d.sex,参加工作日期,basis_day(),NULL,p.rid
FROM s_person p LEFT JOIN s_display d ON d.emp=p.工号 AND d.active;
INSERT INTO links SELECT p.rid,d.rid,'SEX' FROM s_person p JOIN s_display d ON d.emp=p.工号 AND d.active;

-- 人员范围以当前名册和 active 的双向集合校验为准。未结历史不能单独令人员在册。
-- 同一部门号与同名在整批内部经历中只有一个已知单位，才可作测试归并。
CREATE TEMP TABLE resolved AS
WITH mapping AS (
    SELECT dept_id,department,min(employer) AS mapped_unit,min(rid) AS proof
    FROM s_history WHERE scope='GROUP_INTERNAL' AND employer IS NOT NULL AND dept_id IS NOT NULL
    GROUP BY dept_id,department HAVING count(DISTINCT employer)=1
)
SELECT h.* REPLACE(coalesce(h.employer,m.mapped_unit) AS employer),
       IF(h.employer IS NULL,m.proof,NULL) AS supporting_row
FROM s_history h LEFT JOIN mapping m USING(dept_id,department)
WHERE h.scope='GROUP_INTERNAL';
INSERT INTO links SELECT rid,supporting_row,'DEPARTMENT_UNIT' FROM resolved WHERE supporting_row IS NOT NULL;
INSERT INTO flags SELECT rid,'UNIT_BY_DEPARTMENT','assignment','SIM_INFERRED' FROM resolved WHERE supporting_row IS NOT NULL;
CREATE TEMP TABLE internal AS
SELECT h.*,ends+1 AS stop_on,
    CASE WHEN employer IS NULL THEN 'NO_EMPLOYER'
         WHEN ends IS NULL AND r.emp IS NULL THEN 'OUTSIDE_ROSTER_OPEN'
         WHEN assignment='主要任职' AND EXISTS (
             SELECT 1 FROM s_history n WHERE n.emp=h.emp AND n.scope=h.scope
                AND n.assignment=h.assignment AND n.starts>h.starts AND n.starts<=h.ends
         ) THEN 'EARLIER_PRIMARY_OVERLAP' END AS problem
FROM resolved h LEFT JOIN s_roster r USING(emp);
INSERT INTO flags SELECT rid,problem,'assignment','HOLD' FROM internal WHERE problem IS NOT NULL;
INSERT INTO flags SELECT rid,'SECONDMENT_UNVERIFIED','secondment','HOLD' FROM s_history
WHERE scope='EXTERNAL_SECONDMENT';
INSERT INTO flags SELECT h.rid,'ADMIN_JOB_NAMES_DIFFER','roster','KEEP_BOTH'
FROM internal h JOIN s_roster r USING(emp) WHERE ends IS NULL AND assignment='主要任职'
AND h.department IS DISTINCT FROM r.dept;

CREATE TEMP TABLE jobs AS
WITH ordered AS (
    SELECT *,max(coalesce(stop_on,DATE 'infinity')) OVER (
        PARTITION BY emp,employer ORDER BY starts,rid ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ) AS prev_end FROM internal WHERE problem IS NULL
), islands AS (
    SELECT *,sum(IF(prev_end IS NULL OR starts>prev_end,1,0)) OVER (
        PARTITION BY emp,employer ORDER BY starts,rid
    ) AS seq FROM ordered
)
SELECT *,first_value(rid) OVER (PARTITION BY emp,employer,seq ORDER BY starts,rid) AS first_rid
FROM islands;

CREATE TEMP TABLE org_names AS
WITH inputs AS (
    SELECT unit AS u,dept AS d,rid,basis_day() AS since FROM s_roster
    UNION ALL SELECT employer,department,rid,starts FROM jobs
), objects AS (
    SELECT unit_id(u) AS oid,NULL AS parent,u AS label,rid,since FROM inputs
    UNION ALL SELECT dep_id(u,d),unit_id(u),d,rid,since FROM inputs WHERE d IS NOT NULL
)
SELECT oid,parent,label,min(since) AS since,first(rid ORDER BY since,rid) AS rid
FROM objects GROUP BY oid,parent,label;
INSERT INTO core.org SELECT oid,oid,IF(parent IS NULL,'UNIT','DEPARTMENT'),rid FROM org_names;
INSERT INTO core.org_version SELECT oid,oid,label,since,NULL,'OBSERVED',rid FROM org_names;
INSERT INTO core.org_relation SELECT oid,oid,parent,'ADMIN',since,NULL,rid FROM org_names WHERE parent IS NOT NULL;

INSERT INTO core.employment
SELECT first_rid,pid(emp),unit_id(employer),emp,'SIM_OBSERVED',min(starts),
       IF(count(ends)=count(*),max(stop_on),NULL),NULL,first_rid
FROM jobs GROUP BY first_rid,emp,employer;
INSERT INTO links SELECT first_rid,rid,'OBSERVED_PERIOD' FROM jobs WHERE rid<>first_rid;
INSERT INTO core.admin_affiliation
SELECT r.rid,j.first_rid,dep_id(r.unit,r.dept),basis_day(),NULL,r.rid
FROM s_roster r JOIN jobs j USING(emp) WHERE j.assignment='主要任职' AND j.ends IS NULL;
INSERT INTO links SELECT r.rid,j.rid,'PRIMARY' FROM s_roster r JOIN jobs j USING(emp)
WHERE j.assignment='主要任职' AND j.ends IS NULL;
CREATE TEMP TABLE titles AS
SELECT post,min(starts) AS since,first(rid ORDER BY starts,rid) AS rid FROM jobs GROUP BY post;
INSERT INTO core.job SELECT job_key(post),job_key(post),rid FROM titles;
INSERT INTO core.job_version SELECT rid,job_key(post),post,'UNMAPPED','UNMAPPED',since,NULL,rid FROM titles;
INSERT INTO core.assignment
SELECT rid,first_rid,dep_id(employer,department),job_key(post),NULL,
    IF(assignment='主要任职','PRIMARY','SECONDARY'),NULL,NULL,starts,stop_on,rid FROM jobs;
CREATE TEMP VIEW primary_jobs AS SELECT emp,rid FROM jobs WHERE ends IS NULL AND assignment='主要任职';
INSERT INTO core.reporting
SELECT r.rid,m.rid,b.rid,'SIM_REPORTS_TO',basis_day(),NULL,r.rid
FROM s_roster r JOIN primary_jobs m USING(emp) JOIN primary_jobs b ON b.emp=r.boss;
INSERT INTO links SELECT r.rid,b.rid,'MANAGER' FROM s_roster r JOIN primary_jobs b ON b.emp=r.boss;
INSERT INTO core.business_line SELECT 'L:'||sha256(sector),'L:'||sha256(sector),sector,min(rid) FROM s_roster GROUP BY sector;
INSERT INTO core.line_link SELECT rid,'L:'||sha256(sector),NULL,NULL,pid(emp),NULL,basis_day(),NULL,rid FROM s_roster;

-- 个人经历和实际异动。职业方向单独记录，不冒充正式任职。
INSERT INTO core.experience SELECT rid,pid(emp),employer,coalesce(post,'UNKNOWN'),NULL,starts,ends+1,rid
FROM s_history WHERE scope='PRE_ENTRY';
INSERT INTO core.experience SELECT rid,pid(emp),'UNKNOWN','CAREER_FOCUS',focus,starts,ends+1,rid FROM s_career;
INSERT INTO core.movement SELECT rid,pid(emp),kind,NULL,NULL,effective_day,reason,'RECORDED',rid
FROM s_moves WHERE emp IS NOT NULL;
INSERT INTO flags SELECT rid,'MISSING_PERSON','movement','HOLD' FROM s_moves WHERE emp IS NULL;
INSERT INTO links SELECT m.rid,e.rid,'EVENT_COPY' FROM s_moves m JOIN s_events e USING(emp,effective_day,reason,new_department);
INSERT INTO core.grade_history SELECT g.rid,pid(工号),'UNMAPPED',g.职级,生效日期,截止日期+1,NULL,g.rid
FROM s_grades g JOIN s_person USING(工号) WHERE g.职级 IS NOT NULL;
INSERT INTO flags SELECT g.rid,IF(p.rid IS NULL,'NO_PERSON','NO_GRADE'),'grade_history','HOLD'
FROM s_grades g LEFT JOIN s_person p USING(工号) WHERE p.rid IS NULL OR g.职级 IS NULL;

CREATE TEMP TABLE schooling AS
SELECT *,min(rid) OVER (PARTITION BY emp,school,major,education,degree,start_date,finish) AS kept FROM s_edu;
INSERT INTO core.education SELECT rid,pid(emp),school,major,education,degree,NULL,start_date,finish,NULL,rid
FROM schooling WHERE rid=kept;
INSERT INTO links SELECT kept,rid,'SAME_FIELDS' FROM schooling WHERE rid<>kept;
INSERT INTO flags SELECT rid,'SAME_EDUCATION_FIELDS','education','LINKED' FROM schooling WHERE rid<>kept;

-- 资格登记没有可靠的有效期。编号只标识本批登记，不创建有效证书状态。
INSERT INTO core.credential SELECT rid,pid(工号),coalesce(资格名称,资格类型),'SIM-REG:'||rid,NULL,资格等级,颁发日期,rid FROM s_certs;
INSERT INTO flags SELECT rid,'CREDENTIAL_STATUS_UNKNOWN','credential_period','REGISTRATION_ONLY' FROM s_certs;
INSERT INTO core.skill
SELECT skill_key(label),skill_key(label),label,coalesce(max(category),'UNMAPPED'),NULL,
       first(rid ORDER BY category IS NULL,rid)
FROM (SELECT skill_name AS label,skill_category AS category,rid FROM s_skills
      UNION ALL SELECT skill,NULL,rid FROM s_training) GROUP BY label;
INSERT INTO flags SELECT rid,'NO_ASSESSMENT_DATE','skill_review','HOLD' FROM s_skills WHERE assessed_date IS NULL;
INSERT INTO core.skill_review SELECT rid,pid(emp),skill_key(skill_name),skill_level,'SIM_REGISTRATION',
       assessed_date,'UNKNOWN',NULL,rid FROM s_skills WHERE assessed_date IS NOT NULL;

-- 评价与原始材料。没有套用正式的考核或量表版本。
INSERT INTO core.review SELECT rid,pid(工号),考核年度,'SIM_SOURCE',NULL,NULL,考核等级,绩效分数,'RECORDED',NULL,rid FROM s_reviews;
INSERT INTO core.assessment SELECT rid,pid(emp),assessment_id,indicator,assessment_date,'UNMAPPED',score,grade,rid FROM s_assessment;
INSERT INTO core.recognition SELECT rid,pid(工号),记录类型,发生日期,记录等级,NULL,NULL,rid
FROM s_awards WHERE 发生日期 IS NOT NULL AND 撤销标记='N';
INSERT INTO flags SELECT rid,'MISSING_DATE_OR_REVOKED','recognition','HOLD' FROM s_awards WHERE 发生日期 IS NULL OR 撤销标记<>'N';
INSERT INTO core.evidence SELECT rid,'core.person',pid(emp),'SIM-DOC:'||rid,
       (SELECT revision FROM s_meta),NULL,'TEST',NULL,rid FROM s_docs WHERE emp IS NOT NULL;
INSERT INTO flags SELECT rid,'DOC_WITHOUT_PERSON','evidence','HOLD' FROM s_docs WHERE emp IS NULL;

-- 没有团队级任务号，每条人员分配保留独立编号。缺少负责人，不推定任务归属。
INSERT INTO core.project SELECT 'PJT:'||project_id,project_id,min(rid) FROM s_projects GROUP BY project_id;
INSERT INTO core.project_effort SELECT rid,pid(emp),'PJT:'||project_id,NULL,NULL,month,role,hours,rid,rid FROM s_projects;
INSERT INTO core.task SELECT rid,rid,NULL,NULL,rid FROM s_tasks;
INSERT INTO core.task_role SELECT rid,rid,pid(emp),NULL,coalesce(responsibility_role,'UNSPECIFIED'),
    assigned_date::DATE,actual_end_date::DATE+1,rid FROM s_tasks;
INSERT INTO links SELECT a.rid,b.rid,'TASK_COPY' FROM s_tasks a JOIN s_task_copy b
ON a.emp=b.工号 AND a.task_name=b.任务名称 AND a.responsibility_role IS NOT DISTINCT FROM b.角色
AND a.assigned_date=b.分配日期;
-- 每个来源贡献片段有自己的测试标识，不按标题推断独立成果数量或验收通过。
INSERT INTO core.task SELECT rid,rid,'PJT:'||project_id,NULL,rid FROM s_outputs;
INSERT INTO core.deliverable SELECT rid,rid,title,NULL,rid FROM s_outputs;
INSERT INTO core.contributor SELECT rid,rid,pid(emp),role,'SIM-CONTRIBUTION:'||rid,rid FROM s_outputs;

-- 日活动与有打卡时点的人日合并，缺小时保持空值。原始假勤天数留在来源层。
INSERT INTO core.attendance
SELECT d.rid,pid(d.emp),NULL,d.d,
       (d.d+c.day_in::TIME) AT TIME ZONE 'Asia/Shanghai',
       (d.d+c.day_out::TIME) AT TIME ZONE 'Asia/Shanghai',
       c.hours,'SIM:'||d.activity,NULL,d.rid
FROM s_daily d LEFT JOIN s_clocks c ON d.emp=c.emp AND d.d=c.work_day;
INSERT INTO links SELECT d.rid,c.rid,'CLOCK' FROM s_daily d JOIN s_clocks c ON d.emp=c.emp AND d.d=c.work_day;
INSERT INTO core.trip SELECT rid,pid(emp),rid,'1',b::TIMESTAMP AT TIME ZONE 'Asia/Shanghai',
       (e+1)::TIMESTAMP AT TIME ZONE 'Asia/Shanghai','RECORDED',NULL,purpose,rid FROM s_trips;
INSERT INTO core.work_month SELECT rid,pid(emp),month,'SIM_MONTH',workdays,hours,NULL,
       project_hours,study_hours,trip_hours,NULL,month<date_trunc('month',basis_day()),rid FROM s_months;
INSERT INTO flags SELECT rid,'NONPOSITIVE_WORKDAYS','work_month','NO_DAILY_AVERAGE' FROM s_months WHERE workdays<=0;
INSERT INTO flags SELECT rid,'NO_VERIFIED_USAGE','leave_balance','QUOTA_ONLY' FROM s_quota;

INSERT INTO core.training SELECT rid,pid(emp),rid,course,NULL,on_day,hours,NULL,rid FROM s_training;
INSERT INTO core.training_skill SELECT rid,rid,skill_key(skill),NULL,rid FROM s_training;
INSERT INTO core.task SELECT rid,rid,NULL,NULL,rid FROM s_uses WHERE practice_day IS NOT NULL;
INSERT INTO core.practice SELECT rid,pid(emp),rid,skill_key(skill),practice_day,role,NULL,rid
FROM s_uses WHERE practice_day IS NOT NULL;
INSERT INTO core.practice_link SELECT u.rid,t.rid,u.rid,'SAME_PERSON_DAY_SKILL',NULL,u.rid
FROM s_uses u JOIN s_training t USING(emp,on_day,skill) WHERE u.practice_day IS NOT NULL;
INSERT INTO links SELECT u.rid,t.rid,'TRAINING' FROM s_uses u JOIN s_training t USING(emp,on_day,skill);
INSERT INTO flags SELECT rid,'NO_PRACTICE_DAY','practice','UNCONFIRMED' FROM s_uses WHERE practice_day IS NULL;

INSERT INTO ingest.lineage_input
SELECT 'extra:'||owner_row||':'||extra_row||':'||purpose,owner_row,extra_row,purpose FROM links;
INSERT INTO ingest.quality_issue
SELECT f.rid||':'||f.code,r.batch_id,f.rid,f.code,'WARN',f.impact,f.action,NULL
FROM flags f JOIN ingest.source_row r ON r.id=f.rid;
