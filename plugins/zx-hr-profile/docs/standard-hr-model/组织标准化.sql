-- 显示配置按本批组织编号生成。现行组织范围仅取同日人事组织主档。
CREATE VIEW mart.org_directory AS
WITH RECURSIVE labels(code, display_name, category, seq) AS (VALUES /*LABELS*/),
nodes AS (
    SELECT x.target_id AS org_id,x.source_key AS org_code,p.parent_id,o.kind,
           v.name AS source_name,l.display_name,l.category,l.seq
    FROM ingest.identity_map x CROSS JOIN ingest.release b
    JOIN labels l ON l.code=x.source_key
    JOIN core.org o ON o.id=x.target_id
    JOIN core.org_version v ON v.org_id=o.id AND v.from_on<=b.basis
         AND (v.until_on IS NULL OR v.until_on>b.basis)
    LEFT JOIN core.org_relation p ON p.child_id=o.id AND p.kind='ADMIN' AND p.from_on<=b.basis
         AND (p.until_on IS NULL OR p.until_on>b.basis)
    WHERE x.source='HR_DEMO' AND x.namespace='ORG_ID' AND x.from_on<=b.basis
         AND (x.until_on IS NULL OR x.until_on>b.basis)
), tree AS (
    SELECT n.*,NULL::VARCHAR AS unit_id,1 AS depth,0 AS dept_depth,
           display_name AS display_path, source_name AS source_path
    FROM nodes n WHERE n.parent_id IS NULL
    UNION ALL
    SELECT n.*,IF(n.kind='UNIT',n.org_id,t.unit_id), t.depth+1,
           IF(n.kind='UNIT',0,t.dept_depth+1),t.display_path||' / '||n.display_name,
           t.source_path||' / '||n.source_name
    FROM nodes n JOIN tree t ON t.org_id=n.parent_id
)
SELECT t.*,p.org_code AS parent_code,u.display_name AS unit_name,
       CASE WHEN t.kind='GROUP' THEN '集团' WHEN t.kind='UNIT' THEN '单位'
            WHEN t.dept_depth=1 THEN '一级部门' ELSE '下级部门' END AS business_level
FROM tree t LEFT JOIN nodes p ON t.parent_id=p.org_id LEFT JOIN nodes u ON t.unit_id=u.org_id;

-- 每个在册自然人只分配到一个登记单位；未定部门保持空值。
CREATE VIEW mart.org_membership AS
SELECT r.person_id,r.basis,u.org_id AS unit_id,u.display_name AS unit_name,
       r.admin_org_id AS dept_id,d.display_name AS dept_name,d.category,
       coalesce(d.display_path,u.display_path) AS display_path,r.admin_org_id IS NULL AS pending
FROM mart.roster r JOIN ingest.identity_map i ON i.target_id=r.person_id
     AND i.source='simulation' AND i.namespace='staff_no' AND i.from_on<=r.basis
     AND (i.until_on IS NULL OR r.basis<i.until_on)
JOIN ingest.source_row s ON s.batch_id='T_HR_PERSON_BASIC' AND (s.payload->>'EMPLOYEE_NO')=i.source_key
JOIN mart.org_directory u ON u.kind='UNIT' AND u.org_code=(s.payload->>'CURRENT_COMPANY_ID')
LEFT JOIN mart.org_directory d ON d.org_id=r.admin_org_id;

CREATE VIEW mart.org_headcount AS
WITH RECURSIVE upward AS (
    SELECT person_id,unit_id,dept_id,coalesce(dept_id,unit_id) AS node FROM mart.org_membership
    UNION ALL
    SELECT a.person_id,a.unit_id,a.dept_id,d.parent_id FROM upward a
    JOIN mart.org_directory d ON d.org_id=a.node WHERE d.parent_id IS NOT NULL
), totals AS (
    SELECT node,count(*) AS inclusive_count,count(*) FILTER (WHERE unit_id=node OR dept_id=node) AS own_count,
           count(*) FILTER (WHERE dept_id IS NULL AND unit_id=node) AS own_pending,
           count(*) FILTER (WHERE dept_id IS NULL) AS inclusive_pending
    FROM upward GROUP BY node
)
SELECT d.*,IF(d.kind='GROUP',NULL,coalesce(t.own_count,0)) AS own_count,
       coalesce(t.inclusive_count,0) AS inclusive_count,coalesce(t.own_pending,0) AS own_pending,
       coalesce(t.inclusive_pending,0) AS inclusive_pending,coalesce(t.inclusive_count,0)>0 AS visible,
       d.category='部门' AND coalesce(t.inclusive_count,0)>0 AS department_comparison
FROM mart.org_directory d LEFT JOIN totals t ON d.org_id=t.node;
