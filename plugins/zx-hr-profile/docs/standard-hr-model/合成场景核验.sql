-- 仅配合结构设计.sql 在空的内存连接执行。全部为合成记录，核验完成后回滚。
BEGIN TRANSACTION;
INSERT INTO ingest.release VALUES ('demo','1.2','m1','v1','2026-12-19','2026-12-19 00:00:00+00','2026-12-19 01:00:00+00','Asia/Shanghai','TEST',NULL,1);
INSERT INTO ingest.batch VALUES ('b','demo','LOCAL','EXAMPLE','test','FULL','20261219',NULL,'2026-12-19 00:00:00+00','2026-12-19 00:00:00+00','v1','fixture',1);
INSERT INTO ingest.source_row VALUES ('r','b','synthetic','1','UPSERT',NULL,'fixture','{"sample":true}',NULL,'TEST');
INSERT INTO ingest.lineage VALUES ('l','example',NULL);
INSERT INTO ingest.lineage_input VALUES ('i','l','r','MAIN');
INSERT INTO core.org VALUES ('o','O1','UNIT','l'),('o2','O2','UNIT','l');
INSERT INTO core.job VALUES ('j','J1','l');
INSERT INTO core.post VALUES ('p','P1','j','o','2020-01-01',NULL,'l'),('p2','P2','j','o2','2020-01-01',NULL,'l'),('p3','P3','j','o2','2020-01-01',NULL,'l');
INSERT INTO core.person VALUES ('x','X','l'),('y','Y','l'),('z','Z','l');
INSERT INTO core.employment VALUES ('e','x','o','1','REGULAR','2021-01-01',NULL,NULL,'l'),('e2','y','o','2','REGULAR','2021-01-01','2026-12-19',NULL,'l'),('e3','z','o','3','REGULAR','2021-01-01',NULL,NULL,'l');
INSERT INTO core.assignment VALUES ('a','e','o','j','p','PRIMARY',0.7,NULL,'2021-01-01',NULL,'l'),('a2','e','o2','j','p2','SECONDARY',0.3,NULL,'2026-01-01',NULL,'l');
INSERT INTO core.work_month (id,person_id,month_on,scheme,workdays,hours,standard_hours,closed,lineage_id) VALUES
('w1','x','2026-09-01','s',20,160,160,true,'l'),('w2','x','2026-10-01','s',20,180,160,true,'l'),
('w3','x','2026-11-01','s',20,180,160,true,'l'),('w4','x','2026-12-01','s',10,90,80,true,'l'),
('w5','z','2026-11-01','s',0,0,0,true,'l');
INSERT INTO core.project VALUES ('f','F1','l'),('g','F2','l');
INSERT INTO core.project_effort VALUES ('h1','x','f','o','o','2026-11-01','R',60,'1','l'),('h2','x','g','o','o2','2026-11-01','R',50,'1','l');
INSERT INTO core.duty VALUES ('d','D1','值守','例行操作','l');
INSERT INTO core.exit_plan VALUES ('ex','a','2027-01-10',NULL,'ESTIMATED','v1','l');
INSERT INTO core.handover VALUES ('h','ex','d',30,0,5,'UNKNOWN','l');
INSERT INTO core.task VALUES ('k','K1',NULL,NULL,'l');
INSERT INTO core.demand VALUES ('n','k','d','o','j','2026-12-20 08:00:00+08','2026-12-20 16:00:00+08',1,1,true,NULL,'test','demo','l');
INSERT INTO core.skill VALUES ('s','S1','技能甲','A',NULL,'l');
INSERT INTO core.training VALUES ('t','x','S1','实作',NULL,'2026-09-01',2,'DONE','l');
INSERT INTO core.training_skill VALUES ('ts','t','s',NULL,'l');
INSERT INTO core.practice VALUES ('pr','x','k','s','2026-11-30','R',NULL,'l'),('pr2','x','k','s','2026-09-01','R',NULL,'l');
INSERT INTO core.practice_link VALUES ('pl','ts','pr','EXPLICIT',true,'l'),('pl2','ts','pr2','EXPLICIT',true,'l');
INSERT INTO core.management_case VALUES ('c','o','H3','2026-01-01','A','B','example','l');
INSERT INTO core.decision VALUES ('dc','c',NULL,'2026-02-01','A','2026-11-01','demo','l');
INSERT INTO core.goal VALUES ('gl','dc','o','K1','IN','小时',10,8,'不超过目标','2026-01-01','2026-02-01','2026-11-01','l');
SELECT CASE WHEN (SELECT count(*) FROM mart.roster)=2 AND (SELECT org_id FROM mart.roster WHERE person_id='x')='o' AND (SELECT primary_count FROM mart.roster WHERE person_id='z')=0 THEN '通过' ELSE error('人员分母') END AS roster_test;
SELECT CASE WHEN (SELECT count(*) FROM mart.post_occupancy WHERE post_id='p3' AND primary_people=0 AND other_people=0)=1 THEN '通过' ELSE error('空岗') END AS post_test;
SELECT CASE WHEN (SELECT count(*) FROM mart.work_by_month WHERE person_id='x')=3 AND (SELECT daily_hours FROM mart.work_by_month WHERE person_id='z') IS NULL THEN '通过' ELSE error('月份及分母') END AS period_test;
SELECT CASE WHEN (SELECT min(daily_hours)<8.5 AND sum(hours)/sum(workdays)>=8.5 FROM mart.work_by_month WHERE person_id='x') THEN '通过' ELSE error('连续与合并') END AS continuous_test;
SELECT CASE WHEN (SELECT sum(hours)=180 AND sum(project_hours)=110 FROM mart.work_by_month JOIN mart.project_by_month USING (person_id,month_on)) THEN '通过' ELSE error('工时重复') END AS effort_test;
SELECT CASE WHEN (SELECT count(*)=1 AND count(latest_start)=0 FROM mart.handover_window) THEN '通过' ELSE error('误认核准日期') END AS handover_test;
SELECT CASE WHEN (SELECT count(*)=1 AND count(shift_id)=0 FROM mart.demand_evidence) THEN '通过' ELSE error('未排班任务丢失') END AS demand_test;
SELECT CASE WHEN (SELECT first_confirmed_on=closes_on AND closes_on='2026-11-30' FROM mart.practice_window) THEN '通过' ELSE error('观察边界') END AS training_test;
SELECT CASE WHEN (SELECT count(*)=1 AND count(delta)=0 FROM mart.outcome_review) THEN '通过' ELSE error('无复查结果') END AS outcome_test;
-- 行政调动、按类任职、原主岗保留的借调，以及岗位职责继承。
INSERT INTO core.admin_affiliation VALUES
 ('ax','e','o','2021-01-01',NULL,'l'),
 ('z0','e3','o','2021-01-01','2026-12-19','l'),
 ('z1','e3','o2','2026-12-19',NULL,'l');
SELECT CASE WHEN (SELECT admin_org_id='o2' AND admin_count=1 AND primary_count=0 AND org_id IS NULL FROM mart.roster WHERE person_id='z') THEN '通过' ELSE error('无岗行政归属或切换边界') END AS admin_test;
INSERT INTO core.assignment VALUES ('az','e3','o2','j',NULL,'PRIMARY',1,NULL,'2026-12-19',NULL,'l');
SELECT CASE WHEN (SELECT job_id='j' AND org_id='o2' AND post_id IS NULL AND primary_count=1 FROM mart.roster WHERE person_id='z') AND (SELECT primary_people=0 FROM mart.post_occupancy WHERE post_id='p3') THEN '通过' ELSE error('仅按类别任职') END AS job_test;
INSERT INTO core.secondment VALUES
 ('cancel','e','o','o2','2026-12-01',NULL,'REVOKED','cancel1','l'),
 ('loan','e','o','o2','2026-12-01','2027-01-01','APPROVED','approval1','l'),
 ('old','e','o','o2','2026-10-01','2026-12-01','APPROVED','approval2','l'),
 ('plan','e3','o2','o','2026-12-19',NULL,'PLANNED','plan1','l');
INSERT INTO core.assignment VALUES
 ('host','e','o2','j','p3','PRIMARY',NULL,'loan','2026-12-01','2027-01-01','l'),
 ('cancelled','e','o2','j',NULL,'SECONDARY',NULL,'cancel','2026-12-01',NULL,'l'),
 ('former','e','o2','j',NULL,'SECONDARY',NULL,'old','2026-10-01','2026-12-01','l'),
 ('future','e3','o','j',NULL,'PRIMARY',NULL,'plan','2026-12-19',NULL,'l');
SELECT CASE WHEN (SELECT count(*)=1 AND min(assignment_id)='host' FROM mart.active_assignment WHERE secondment_id IS NOT NULL)
 AND (SELECT primary_count=1 AND admin_org_id='o' AND org_id='o' AND post_id='p' FROM mart.roster WHERE person_id='x')
 AND (SELECT count(*)=2 FROM mart.roster) THEN '通过' ELSE error('兼岗、原主岗与借调主责混计') END AS secondment_test;
SELECT CASE WHEN (SELECT primary_people=1 AND seconded_people=1 AND total_people=1
 FROM mart.post_occupancy WHERE post_id='p3') THEN '通过' ELSE error('借调主责重复计入位置人数') END AS host_count_test;
INSERT INTO core.business_line VALUES ('b1','L1','条线甲','l'),('b2','L2','条线乙','l');
INSERT INTO core.line_link VALUES
 ('lj','b1','j',NULL,NULL,NULL,'2026-01-01',NULL,'l'),
 ('lo','b1',NULL,'o',NULL,NULL,'2026-01-01',NULL,'l'),
 ('lx','b2',NULL,NULL,'x',NULL,'2026-01-01',NULL,'l'),
 ('lx2','b1',NULL,NULL,'x',NULL,'2026-01-01',NULL,'l'),
 ('lt','b2',NULL,NULL,NULL,'k','2026-01-01',NULL,'l'),
 ('lt0','b1',NULL,NULL,NULL,'k','2025-01-01','2026-12-19','l');
SELECT CASE WHEN (SELECT count(*)=5 AND count(DISTINCT target_kind)=4 AND count(*) FILTER (WHERE target_kind='PERSON')=2 FROM mart.active_line)
 AND (SELECT count(*)=2 FROM mart.roster) THEN '通过' ELSE error('多条线或有效期') END AS line_test;
INSERT INTO core.duty VALUES ('d2','D2','复核','协助','l');
INSERT INTO core.job_duty VALUES ('jd','j','d',true,'制度','2026-01-01',NULL,'l');
INSERT INTO core.org_job_duty VALUES
 ('oj','o2','j','d','APPLY',false,'单位调整','2026-01-01',NULL,'l'),
 ('oj2','o2','j','d2','APPLY',true,'单位增加','2026-01-01',NULL,'l');
INSERT INTO core.post_duty VALUES
 ('pd','p2','d','EXCLUDE',NULL,'不适用','2026-01-01',NULL,'l'),
 ('pd2','p2','d2','APPLY',false,'位置覆盖','2026-01-01',NULL,'l');
SELECT CASE WHEN (SELECT count(*)=1 AND bool_and(critical AND duty_source='JOB') FROM mart.assignment_duty WHERE assignment_id='a')
 AND (SELECT count(*)=2 AND count(*) FILTER (WHERE duty_id='d' AND NOT critical AND duty_source='ORG_JOB')=1 FROM mart.assignment_duty WHERE assignment_id='az')
 AND (SELECT count(*)=1 AND bool_and(duty_id='d2' AND NOT critical AND duty_source='POST') FROM mart.assignment_duty WHERE assignment_id='a2')
 THEN '通过' ELSE error('通用职责、组织差异与位置排除') END AS duty_test;
SELECT CASE WHEN (SELECT count(*)=0 FROM mart.foundation_issues) THEN '通过' ELSE error('正常样例出现关系冲突') END AS clean_test;
INSERT INTO core.admin_affiliation VALUES ('conflict','e3','o','2026-12-01',NULL,'l');
SELECT CASE WHEN (SELECT admin_count=2 AND admin_org_id IS NULL AND org_id='o2' FROM mart.roster WHERE person_id='z')
 AND EXISTS (SELECT 1 FROM mart.foundation_issues WHERE rule_code='ADMIN_OVERLAP')
 THEN '通过' ELSE error('行政双归属掩盖或影响主岗') END AS admin_conflict_test;
INSERT INTO core.job_duty VALUES ('jd2','j','d',false,'重叠','2026-03-01',NULL,'l');
SELECT CASE WHEN EXISTS (SELECT 1 FROM mart.foundation_issues WHERE rule_code='JOB_DUTY_OVERLAP')
 AND NOT EXISTS (SELECT 1 FROM mart.assignment_duty WHERE assignment_id='a' AND duty_id='d')
 THEN '通过' ELSE error('职责冲突不应任取一条') END AS duty_conflict_test;
INSERT INTO core.assignment VALUES ('a3','e','o2','j','p3','PRIMARY',0.5,NULL,'2026-11-01',NULL,'l');
SELECT CASE WHEN (SELECT primary_count=2 AND org_id IS NULL AND admin_org_id='o' FROM mart.roster WHERE person_id='x') THEN '通过' ELSE error('主岗冲突') END AS conflict_test;
INSERT INTO core.assignment VALUES ('too_long','e','o2','j',NULL,'SECONDARY',NULL,'loan','2026-12-01','2027-01-02','l');
SELECT CASE WHEN EXISTS (SELECT 1 FROM mart.foundation_issues WHERE rule_code='JOB_LOAN_PERIOD'
 AND record_id='too_long' AND related_id='loan')
 AND EXISTS (SELECT 1 FROM mart.foundation_issues WHERE rule_code='PRIMARY_OVERLAP')
 THEN '通过' ELSE error('跨期越界或主岗冲突未报告') END AS history_test;
ROLLBACK;
