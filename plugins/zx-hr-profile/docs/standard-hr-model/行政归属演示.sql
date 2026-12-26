-- 仅在 admin_demo.py 新建的候选库运行。只保留本次对照所需列。
CREATE TEMP TABLE orgs AS SELECT n.*,e.ref FROM nodes n
JOIN evidence e ON e.dataset='T_HR_ORG_UNIT' AND e.code=n.code;
CREATE TEMP TABLE members AS SELECT o.*,e.ref,u.ref AS unit_ref,d.ref AS dept_ref,d.oid
FROM owners o JOIN evidence e ON e.dataset='T_HR_PERSON_BASIC' AND e.code=o.emp
JOIN orgs u ON o.unit=u.code LEFT JOIN orgs d ON o.dept=d.code;

CREATE TEMP TABLE extra AS
SELECT 'org-parent:'||c.code AS id,c.ref AS lineage_id,p.ref AS row_id,'PARENT' AS purpose
FROM orgs c JOIN orgs p ON p.oid=c.parent
UNION ALL
SELECT 'admin:'||emp||':'||item.purpose,ref,item.src,item.purpose
FROM members, LATERAL (VALUES
    ('UNIT',unit_ref),('DEPARTMENT',dept_ref),('OLD_DISPLAY',legacy),('JOB_CHECK',history)
) item(purpose,src) WHERE item.src IS NOT NULL;

INSERT INTO ingest.identity_map
SELECT 'ORG:'||code,'HR_DEMO','ORG_ID',code,'core.org',oid,basis,NULL,'SIM_UNVERIFIED'
FROM orgs CROSS JOIN ingest.release;

-- 已一一核对的组织沿用内部键。其他组织直接按源编号建键，避免同名部门合并。
INSERT INTO core.org
SELECT oid,oid,IF(kind='COMPANY','UNIT',kind),ref
FROM orgs n WHERE NOT EXISTS (SELECT 1 FROM core.org o WHERE o.id=n.oid);
INSERT INTO core.org_version
SELECT oid,oid,label,basis,NULL,'OBSERVED',ref
FROM orgs n CROSS JOIN ingest.release
WHERE NOT EXISTS (SELECT 1 FROM core.org_version v WHERE v.org_id=n.oid);
INSERT INTO core.org_relation
SELECT 'ADMIN:'||code,oid,parent,'ADMIN',basis,NULL,ref
FROM orgs CROSS JOIN ingest.release WHERE parent IS NOT NULL;

INSERT INTO core.admin_affiliation
SELECT 'ADMIN:'||emp,job,oid,basis,NULL,ref
FROM members CROSS JOIN ingest.release WHERE dept IS NOT NULL;
INSERT INTO ingest.quality_issue
SELECT 'PENDING:'||emp,'T_HR_PERSON_BASIC',ref,'ADMIN_DEPT_MISSING',
       'WARN','admin_affiliation','HOLD','CURRENT_DEPARTMENT_ID'
FROM members WHERE dept IS NULL;
