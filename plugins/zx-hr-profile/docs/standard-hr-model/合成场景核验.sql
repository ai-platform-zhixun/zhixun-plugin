-- 仅配合结构设计.sql 在空的内存连接执行。全部为合成记录，核验完成后回滚。
BEGIN TRANSACTION;
INSERT INTO ingest.release VALUES ('demo','1.0','m1','v1','2026-12-19','2026-12-19 00:00:00+00','2026-12-19 01:00:00+00','Asia/Shanghai','TEST',NULL,1);
INSERT INTO ingest.batch VALUES ('b','demo','LOCAL','EXAMPLE','test','FULL','20261219',NULL,'2026-12-19 00:00:00+00','2026-12-19 00:00:00+00','v1','fixture',1);
INSERT INTO ingest.source_row VALUES ('r','b','synthetic','1','UPSERT',NULL,'fixture','{"sample":true}',NULL,'TEST');
INSERT INTO ingest.lineage VALUES ('l','example',NULL);
INSERT INTO ingest.lineage_input VALUES ('i','l','r','MAIN');
INSERT INTO core.org VALUES ('o','O1','UNIT','l'),('o2','O2','UNIT','l');
INSERT INTO core.job VALUES ('j','J1','l');
INSERT INTO core.post VALUES ('p','P1','j','o','2020-01-01',NULL,'l'),('p2','P2','j','o2','2020-01-01',NULL,'l'),('p3','P3','j','o2','2020-01-01',NULL,'l');
INSERT INTO core.person VALUES ('x','X','l'),('y','Y','l'),('z','Z','l');
INSERT INTO core.employment VALUES ('e','x','o','1','REGULAR','2021-01-01',NULL,NULL,'l'),('e2','y','o','2','REGULAR','2021-01-01','2026-12-19',NULL,'l'),('e3','z','o','3','REGULAR','2021-01-01',NULL,NULL,'l');
INSERT INTO core.assignment VALUES ('a','e','p','PRIMARY',0.7,NULL,'2021-01-01',NULL,'l'),('a2','e','p2','SECONDARY',0.3,NULL,'2026-01-01',NULL,'l');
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
INSERT INTO core.assignment VALUES ('a3','e','p3','PRIMARY',0.5,NULL,'2026-11-01',NULL,'l');
SELECT CASE WHEN (SELECT primary_count=2 AND org_id IS NULL FROM mart.roster WHERE person_id='x') THEN '通过' ELSE error('主岗冲突') END AS conflict_test;
ROLLBACK;
