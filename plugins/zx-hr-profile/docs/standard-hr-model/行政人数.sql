-- 适用于 P1-admin-demo-v3，只用当前演示第一库。单位自身含部门待核，不包含下属公司。
WITH RECURSIVE directory AS (
    SELECT x.target_id AS id, x.source_key AS code, v.name, o.kind, p.parent_id
    FROM ingest.identity_map x CROSS JOIN ingest.release b
    JOIN core.org o ON o.id=x.target_id
    JOIN core.org_version v ON v.org_id=o.id AND v.from_on<=b.basis
        AND (v.until_on IS NULL OR b.basis<v.until_on)
    LEFT JOIN core.org_relation p ON p.child_id=o.id AND p.kind='ADMIN'
        AND p.from_on<=b.basis AND (p.until_on IS NULL OR b.basis<p.until_on)
    WHERE x.source='HR_DEMO' AND x.namespace='ORG_ID' AND x.from_on<=b.basis
        AND (x.until_on IS NULL OR b.basis<x.until_on)
), paths AS (
    SELECT id, name AS path, NULL::VARCHAR AS company FROM directory WHERE parent_id IS NULL
    UNION ALL
    SELECT d.id, p.path||' / '||d.name, IF(d.kind='UNIT',d.id,p.company)
    FROM directory d JOIN paths p ON p.id=d.parent_id
), members AS (
    -- 以同日主档指定的单位计一次。一个人可能在另一家公司另有兼职关系。
    SELECT r.person_id, d.id AS unit, r.admin_org_id AS dept
    FROM mart.roster r JOIN ingest.identity_map i ON i.target_id=r.person_id
        AND i.source='simulation' AND i.namespace='staff_no'
        AND i.from_on<=r.basis AND (i.until_on IS NULL OR r.basis<i.until_on)
    JOIN ingest.source_row s ON s.batch_id='T_HR_PERSON_BASIC' AND (s.payload->>'EMPLOYEE_NO')=i.source_key
    JOIN directory d ON d.kind='UNIT' AND d.code=(s.payload->>'CURRENT_COMPANY_ID')
), upward AS (
    SELECT person_id, unit, dept, coalesce(dept,unit) AS node FROM members
    UNION ALL
    SELECT u.person_id,u.unit,u.dept,d.parent_id
    FROM upward u JOIN directory d ON d.id=u.node WHERE d.parent_id IS NOT NULL
)
SELECT d.code AS "组织编号", d.name AS "组织名称", d.kind AS "层级", p.path AS "组织路径",
       CASE WHEN d.kind='UNIT' THEN count(u.person_id) FILTER (u.unit=d.id)
            WHEN d.kind='DEPARTMENT' THEN count(u.person_id) FILTER (u.dept=d.id)
            ELSE NULL END AS "本单位或本部门人数",
       count(u.person_id) AS "含下级人数",
       count(u.person_id) FILTER (u.dept IS NULL) AS "其中部门待核",
       unit.name AS "所属单位"
FROM directory d JOIN paths p ON p.id=d.id
LEFT JOIN directory unit ON p.company=unit.id
LEFT JOIN upward u ON u.node=d.id
GROUP BY d.id,d.code,d.name,d.kind,p.path,unit.name ORDER BY p.path,d.code;
