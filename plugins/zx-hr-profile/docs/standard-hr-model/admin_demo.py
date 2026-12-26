"""Build the compact V1.3 administrative snapshot from P1 and two same-day HR exports."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import tempfile
from collections import Counter
from datetime import date
from pathlib import Path

from migrate import CONFIG, ROOT, Connection, attach, check_keys, digest, duckdb, require, scalar
from migrate import run as migrate_source

DAY = date(2026, 12, 19)
VERSION = 'P1-admin-v13'
PERSON = 'T_HR_PERSON_BASIC'
ORG = 'T_HR_ORG_UNIT'
META = 'UPDATED_AT VERIFY_STATUS'
KEYS = {
    PERSON: ('EMPLOYEE_NO CURRENT_COMPANY_ID CURRENT_COMPANY_NAME CURRENT_DEPARTMENT_ID '
             'DEPARTMENT_NAME ' + META).split(),
    ORG: ('ORG_ID ORG_NAME ORG_TYPE PARENT_ORG_ID VALID_FROM VALID_TO STATUS ' + META).split(),
}
Tree = dict[str, tuple[str, str]]
Row = dict[str, str]


def chain(tree: Tree, code: str) -> list[str]:
    path = []
    while code:
        require(code in tree and code not in path, '组织编号缺失或父子关系成环')
        kind, parent = tree[code]
        require(kind in ('GROUP', 'COMPANY', 'DEPARTMENT') and
                (kind == 'GROUP') == (not parent), '组织类型或根节点错误')
        if path:
            child = tree[path[-1]][0]
            require(not (child == 'COMPANY' and kind == 'DEPARTMENT') and
                    not (child == 'DEPARTMENT' and kind == 'GROUP'), '组织层级错误')
        path.append(code)
        code = parent
    require(bool(path), '组织编号为空')
    return path


def affiliation(tree: Tree, unit: str, dept: str) -> str | None:
    require(tree.get(unit, ('', ''))[0] == 'COMPANY', '单位编号无效')
    if not dept:
        return None
    path = chain(tree, dept)
    require(tree[dept][0] == 'DEPARTMENT' and
            next(c for c in path if tree[c][0] == 'COMPANY') == unit, '非本单位部门')
    return dept


def read_rows(file: Path, table: str) -> dict[str, Row]:
    fields = KEYS[table]
    rows = {}
    with file.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        require(all((reader.fieldnames or []).count(k) == 1 for k in fields), '来源字段异常')
        for raw in reader:
            row = {k: raw[k] for k in fields}
            key = row[fields[0]]
            require(key and key not in rows and None not in row.values(), '来源主键重复或记录不完整')
            rows[key] = row
    return rows


# Primary history is a separate comparison. Only HR identifiers determine membership.
BASE = """
SELECT e.staff_no,e.id,e.employer_id,s.unit,s.dept,h.employer,h.department,h.dept_id,
       a.org_id,s.rid,h.rid
FROM mart.roster r JOIN core.employment e ON e.person_id=r.person_id
JOIN core.admin_affiliation f ON f.employment_id=e.id AND f.org_id=r.admin_org_id
JOIN s_roster s ON s.rid=f.lineage_id
JOIN mart.active_assignment a ON a.employment_id=e.id AND a.kind='PRIMARY' AND a.secondment_id IS NULL
JOIN core.assignment j ON j.id=a.assignment_id
JOIN s_history h ON h.rid=j.lineage_id AND h.scope='GROUP_INTERNAL'
WHERE e.staff_no=s.emp AND e.staff_no=h.emp
"""


def prepare(db: Connection, directory: Path):
    require(db.execute('SELECT model,mapping,basis,scope FROM ingest.release').fetchall() ==
            [('1.3', 'P1-source-only-v3', DAY, 'SIMULATION_ONLY')], '仅支持指定演示版第一库')
    require(db.execute('SELECT count(*),count(DISTINCT person_id),sum(admin_count),'
                       'sum(primary_count) FROM mart.roster').fetchone() == (1532, 1532, 1532, 1532),
            '母集不符')
    records = db.execute(BASE).fetchall()
    require(len(records) == len({r[0] for r in records}) == 1532, '在册人员来源不唯一')
    people = read_rows(directory / (PERSON + '.csv'), PERSON)
    orgs = read_rows(directory / (ORG + '.csv'), ORG)
    require(len(people) == 1653 and len(orgs) == 111, '源批次数量不符')
    require(all(r[0] in people for r in records), '人事主档缺少在册工号')
    people = {r[0]: people[r[0]] for r in records}
    for row in [*people.values(), *orgs.values()]:
        require(row['UPDATED_AT'][:10] == str(DAY) and row['VERIFY_STATUS'] == 'UNVERIFIED',
                '非本次演示资料')
    tree = {k: (v['ORG_TYPE'], v['PARENT_ORG_ID']) for k, v in orgs.items()}
    for k, row in orgs.items():
        require(row['STATUS'] == 'Y' and date.fromisoformat(row['VALID_FROM']) <= DAY
                < date.fromisoformat(row['VALID_TO']) and row['ORG_NAME'], '组织无效')
        chain(tree, k)
    require(Counter(t for t, _ in tree.values()) ==
            {'GROUP': 1, 'COMPANY': 7, 'DEPARTMENT': 103}, '组织树范围变化')

    mapping, links, changes = {}, [], Counter()
    for emp, job, unit_key, old_unit, old, employer, title, history_code, job_key, source, hist in records:
        row = people[emp]
        unit = row['CURRENT_COMPANY_ID']
        dept = affiliation(tree, unit, row['CURRENT_DEPARTMENT_ID'])
        name = row['DEPARTMENT_NAME']
        require(orgs[unit]['ORG_NAME'] == row['CURRENT_COMPANY_NAME'] == old_unit == employer,
                '单位不一致，需复核')
        require(name == title and dept == (history_code or None) and
                name == orgs[dept or unit]['ORG_NAME'], '本批部门与对照证据不符，须复核')
        # Reuse existing keys only for corroborated code-to-key pairs in this snapshot.
        require(mapping.setdefault(unit, unit_key) == unit_key, '单位标识冲突')
        if dept:
            require(mapping.setdefault(dept, job_key) == job_key, '部门标识冲突')
        links.append((emp, job, unit, dept, source, hist))
        if old != name:
            path = chain(tree, dept or unit)
            nested = bool(dept and path[1] != unit)
            reason = ('部门编号缺失' if not dept else '下级部门' if nested else
                      '原展示分组已有部门编号' if old == '公司管理层及直属人员' else '同单位名称差异')
            parts = [orgs[k]['ORG_NAME'] for k in reversed(path[:path.index(unit)])]
            changes[(old_unit, old, dept or '', ' / '.join(parts) or '部门待核', title, reason)] += 1
    require(len(mapping) == len(set(mapping.values())) == 95, '组织编号与现有键非一一对应')
    require(len(changes) == 37 and sum(changes.values()) == 324, '与已核对的差异范围不符')
    for code in orgs:
        mapping.setdefault(code, 'HR:' + hashlib.sha256(code.encode()).hexdigest())
    nodes = [(code, mapping[code], mapping.get(parent), kind, orgs[code]['ORG_NAME'])
             for code, (kind, parent) in tree.items()]
    return {ORG: orgs, PERSON: people}, links, nodes, changes


def numbered_refs(folder: Path) -> dict[tuple[str, str], str]:
    # CSV row numbers are zero-based data records, independent of the roster filter.
    return {(table, key): f'{table}:{num}' for table in KEYS
            for num, key in enumerate(read_rows(folder/(table+'.csv'), table))}


def load_temp(db: Connection, inputs, links, nodes, refs) -> None:
    db.execute('CREATE TEMP TABLE nodes(code VARCHAR, oid VARCHAR, parent VARCHAR, kind VARCHAR, label VARCHAR)')
    db.executemany('INSERT INTO nodes VALUES (?,?,?,?,?)', nodes)
    db.execute('CREATE TEMP TABLE owners(emp VARCHAR, job VARCHAR, unit VARCHAR, dept VARCHAR, '
               'legacy VARCHAR, history VARCHAR)')
    db.executemany('INSERT INTO owners VALUES (?,?,?,?,?,?)', links)
    db.execute('CREATE TEMP TABLE evidence(dataset VARCHAR, code VARCHAR, body VARCHAR, ref VARCHAR)')
    db.executemany('INSERT INTO evidence VALUES (?,?,?,?)', [
        (table, code, json.dumps(row, ensure_ascii=False, sort_keys=True), refs.get((table,code),table+':'+code))
        for table, rows in inputs.items() for code, row in rows.items()
    ])


def release_id(sha: list[str]) -> str:
    return 'SIM-1.3-ADMIN-' + hashlib.sha256((VERSION + ''.join(sha)).encode()).hexdigest()


def build(source: Path, dest: Path, data, sha: list[str], refs) -> None:
    ddl = (ROOT / '结构设计.sql').read_text(encoding='utf-8')
    names = re.findall(r'^CREATE TABLE ([a-z_]+\.[a-z_]+) ', ddl, re.M)
    require(len(names) == 89, 'V1.3 结构不符')
    uid = release_id(sha)
    with duckdb.connect(str(dest), config=CONFIG) as db:
        db.execute("ATTACH '" + source.as_posix().replace("'", "''") + "' AS prior (READ_ONLY)")
        db.execute("SET enable_external_access=false")
        db.execute("SET TimeZone='Asia/Shanghai'")
        db.execute(ddl)
        db.execute("BEGIN")
        load_temp(db, *data[:3], refs)
        for table in names:
            if table == 'ingest.release':
                db.execute("""INSERT INTO ingest.release SELECT * REPLACE
                    (? AS id, ? AS mapping, id AS prev_id, now() AS built_at) FROM prior.ingest.release""",
                           [uid, VERSION])
            elif table == 'ingest.batch':
                db.execute("INSERT INTO ingest.batch SELECT * REPLACE (? AS release_id) FROM prior.ingest.batch",
                           [uid])
            elif table == 'core.admin_affiliation':
                continue
            elif table == 'core.org_relation':
                db.execute("""INSERT INTO core.org_relation SELECT * REPLACE
                    (CASE WHEN kind='ADMIN' AND until_on IS NULL THEN ? ELSE until_on END AS until_on)
                    FROM prior.core.org_relation WHERE kind<>'ADMIN' OR from_on<?""", [DAY, DAY])
            elif table == 'ingest.quality_issue':
                db.execute("""INSERT INTO ingest.quality_issue SELECT * REPLACE
                    (IF(rule_code='ADMIN_JOB_NAMES_DIFFER','LEGACY_DISPLAY_JOB_DIFF',rule_code) AS rule_code)
                    FROM prior.ingest.quality_issue""")
            else:
                db.execute(f'INSERT INTO {table} SELECT * FROM prior.{table}')
        for table, checksum in zip((PERSON, ORG), sha[1:], strict=True):
            db.execute("""INSERT INTO ingest.batch SELECT ?,id,'HR_DEMO',?,'ROSTER_SCOPE','FULL',
                       basis::VARCHAR,NULL,cutoff,now(),'admin-1',?,? FROM ingest.release""",
                       [table, table, checksum, len(data[0][table])])
        db.execute("""
            INSERT INTO ingest.row_ref SELECT dataset,split_part(ref,':',2)::BIGINT FROM evidence;
            INSERT INTO ingest.source_detail SELECT dataset,split_part(ref,':',2)::BIGINT,body FROM evidence;
        """)
        db.execute((ROOT / '行政归属演示.sql').read_text(encoding='utf-8'))
        db.execute('INSERT INTO ingest.input_link SELECT lineage_id,row_id,purpose FROM extra')
        db.execute('CREATE VIEW mart.admin_headcount AS ' + (ROOT/'行政人数.sql').read_text(encoding='utf-8'))
        db.execute('COMMIT')
        db.execute('CHECKPOINT')


def verify_result(target: Path, source: Path, data, sha: list[str], refs):
    evidence, links, nodes, _ = data
    orgs = evidence[ORG]
    with duckdb.connect(str(target), read_only=True, config=CONFIG) as db:
        db.execute("ATTACH '" + source.as_posix().replace("'", "''") + "' AS prior (READ_ONLY)")
        db.execute("SET enable_external_access=false")
        require(db.execute("""SELECT mapping,prev_id=(SELECT id FROM prior.ingest.release),
                   id<>prev_id,scope FROM ingest.release""").fetchall() ==
                [(VERSION, True, True, 'SIMULATION_ONLY')], '版本追溯异常')
        check_keys(db)
        require(db.execute("SELECT id,model,basis FROM ingest.release").fetchall() ==
                [(release_id(sha),'1.3',DAY)], '来源摘要与行政版本不匹配')
        require(scalar(db, 'SELECT count(*) FROM mart.foundation_issues') == 0, '关系约束异常')
        require(scalar(db, 'SELECT count(*) FROM ingest.batch') == 31 and
                scalar(db, 'SELECT count(*) FROM ingest.source_row') == 1395596, '批次或行数异常')
        require(db.execute("""SELECT count(*),count(DISTINCT person_id),sum(primary_count),
                   sum(admin_count),count(admin_org_id),count(*) FILTER (admin_org_id=org_id)
                   FROM mart.roster""").fetchone() == (1532, 1532, 1532, 1509, 1509, 1509), '人数异常')
        # Compare every business table and view outside the administrative scope.
        unchanged = [name for (name,) in db.execute("""
            SELECT table_schema||'.'||table_name FROM information_schema.tables
            WHERE table_catalog='prior' AND table_schema IN ('core','mart')
            AND table_name NOT IN ('admin_affiliation','org_relation','org_version','org','roster')
        """).fetchall()]
        require(len(unchanged) == 89, 'V1.3 原表与视图范围不符')
        for name in unchanged:
            for a, b in [(name, 'prior.' + name), ('prior.' + name, name)]:
                require(not db.execute(f'SELECT * FROM {a} EXCEPT ALL SELECT * FROM {b} LIMIT 1').fetchall(),
                        f'非行政资料发生变化 {name}')
        roster_sql = 'SELECT * EXCLUDE (admin_org_id,admin_count) FROM '
        for left,right in [('mart.roster','prior.mart.roster'), ('prior.mart.roster','mart.roster')]:
            require(not db.execute(roster_sql+left+' EXCEPT ALL '+roster_sql+right+' LIMIT 1').fetchall(),
                    '名册或主岗发生变化')
        for table in ('org','org_version'):
            require(not db.execute(f'SELECT * FROM prior.core.{table} EXCEPT ALL SELECT * FROM core.{table} LIMIT 1').fetchall(),
                    '原组织资料缺失')
        for table, expected in zip((PERSON, ORG), sha[1:], strict=True):
            require(db.execute('SELECT digest,row_count FROM ingest.batch WHERE id=?',[table]).fetchall()
                    == [(expected, len(evidence[table]))], '主档批次差异')
            items = db.execute('SELECT id,payload FROM ingest.source_row '
                               'WHERE batch_id=? AND sha256(payload::VARCHAR)=digest',[table]).fetchall()
            expected_rows = {refs.get((table,k),table+':'+k):v for k,v in evidence[table].items()}
            require({k:json.loads(v) for k,v in items} == expected_rows, '原值差异')
        actual = db.execute("""SELECT e.staff_no,e.id,e.employer_id,r.admin_org_id,f.lineage_id
            FROM mart.roster r JOIN core.employment e ON r.person_id=e.person_id
            AND e.from_on<=r.basis AND (e.until_on IS NULL OR r.basis<e.until_on)
            JOIN ingest.source_row s ON s.batch_id='T_HR_PERSON_BASIC' AND (s.payload->>'EMPLOYEE_NO')=e.staff_no
            JOIN ingest.identity_map x ON x.source='HR_DEMO' AND x.namespace='ORG_ID'
                AND x.source_key=(s.payload->>'CURRENT_COMPANY_ID') AND x.target_id=e.employer_id
            LEFT JOIN core.admin_affiliation f ON f.employment_id=e.id""").fetchall()
        keys = {row[0]:row[1] for row in nodes}
        require(sorted(actual) == sorted((emp,job,keys[unit],keys.get(dept),
                refs.get((PERSON,emp),PERSON+':'+emp) if dept else None) for emp,job,unit,dept,_,_ in links), '逐人归属差异')
        pending = db.execute("""SELECT row_id FROM ingest.quality_issue
            WHERE rule_code='ADMIN_DEPT_MISSING' AND disposition='HOLD'""").fetchall()
        require(sorted(k for k, in pending) == sorted(refs.get((PERSON,r[0]),PERSON+':'+r[0]) for r in links if not r[3]),
                '待核名单异常')
        require(scalar(db,"SELECT count(*) FROM ingest.quality_issue WHERE rule_code='LEGACY_DISPLAY_JOB_DIFF'")
                == 324, '原差异依据缺失')
        require(scalar(db,"""SELECT count(*) FROM core.admin_affiliation f
                JOIN ingest.lineage_input i ON f.lineage_id=i.lineage_id
                WHERE i.purpose IN ('MAIN','DEPARTMENT','UNIT','OLD_DISPLAY','JOB_CHECK')""")
                == 1509*5, '证据不完整')
        relations = db.execute("""SELECT child_id,parent_id FROM core.org_relation CROSS JOIN ingest.release
              WHERE kind='ADMIN' AND from_on<=basis AND (until_on IS NULL OR until_on>basis)""").fetchall()
        require(sorted(relations) == sorted((row[1],row[2]) for row in nodes if row[2]), '行政树异常')
        cursor = db.execute((ROOT / '行政人数.sql').read_text(encoding='utf-8'))
        headers = [d[0] for d in cursor.description]
        totals = cursor.fetchall()
        require(db.execute("SELECT * FROM mart.admin_headcount ORDER BY 4,1").fetchall() == totals,
                '行政视图与核对 SQL 不一致')

    tree = {k:(v['ORG_TYPE'],v['PARENT_ORG_ID']) for k,v in orgs.items()}
    direct, rollup, hold = Counter(), Counter(), Counter()
    for row in evidence[PERSON].values():
        unit, dept = row['CURRENT_COMPANY_ID'],row['CURRENT_DEPARTMENT_ID']
        direct[unit] += 1
        if dept:
            direct[dept] += 1
        path = chain(tree,dept or unit)
        rollup.update(path)
        if not dept:
            hold.update(path)
    require(len(totals) == len({r[0] for r in totals}) == 111, '组织节点异常')
    for code, label, kind, path, own, aggregate, missing, company in totals:
        names = [orgs[k]['ORG_NAME'] for k in reversed(chain(tree, code))]
        expected_kind = {'COMPANY':'UNIT'}.get(tree[code][0],tree[code][0])
        require(kind == expected_kind and path == ' / '.join(names) and label == names[-1]
                and own == (None if kind == 'GROUP' else direct[code])
                and aggregate == rollup[code] and missing == hold[code], '组织人数或路径差异')
    require(sum(r[4] for r in totals if r[2]=='UNIT') == 1532 and
            sum(r[4] for r in totals if r[2]=='DEPARTMENT') == 1509, '组织人数无法对平')
    return headers, totals


def write_csv(path: Path, headers: list[str], items) -> None:
    with path.open('x',encoding='utf-8-sig',newline='') as out:
        writer = csv.writer(out)
        writer.writerow(headers)
        for row in items:
            writer.writerow(["'" + x if isinstance(x, str) and x.lstrip().startswith(('=', '+', '-', '@'))
                             else x for x in row])


def run(source: Path, folder: Path, output: Path, check: bool) -> None:
    """Rebuild the compact base from the immutable original, including on recheck."""
    inputs = [source, folder / (PERSON + '.csv'), folder / (ORG + '.csv')]
    target = output / 'hr-data.duckdb'
    require(not output.is_symlink() and not target.is_symlink() and target.resolve() != source,
            '拒绝覆盖或复用来源路径')
    require(check or not os.path.lexists(output), '拒绝覆盖已有目录')
    require(not check or target.is_file(), '找不到待验收的行政库')
    require(not any(os.path.lexists(str(p) + '.wal') for p in (source, target)), '存在未关闭的日志')
    sha = [digest(path) for path in inputs]
    with tempfile.TemporaryDirectory(dir=output.parent, prefix='.hr-admin-') as tmp:
        base = Path(tmp) / 'base.duckdb'
        migrate_source(source, base, False)
        with duckdb.connect(str(base), read_only=True, config=CONFIG) as db:
            attach(db, source)
            data = prepare(db, folder)
            require(db.execute('SELECT count(*) FROM ingest.batch WHERE digest<>?', [sha[0]]).fetchone()[0] == 0, '原始数据摘要不匹配')
        refs = numbered_refs(folder)
        bundle = Path(tmp) / 'candidate'
        bundle.mkdir()
        dbfile = target if check else bundle / target.name
        if not check:
            build(base, dbfile, data, sha, refs)
        headers, totals = verify_result(dbfile, base, data, sha, refs)
        write_csv(bundle/'行政人数.csv', headers, totals)
        write_csv(bundle/'归属差异.csv', ['单位','旧展示分组','主档部门编号','行政部门路径','主岗来源名称',
                  '差异类别','人数','认定结果','生效日期','失效日期','确认人','依据'],
                  [(*k,v,'','','','','') for k,v in sorted(data[3].items())])
        (bundle/'SHA256.txt').write_text(digest(dbfile)+'  '+target.name+'\n', encoding='ascii')
        from admin_report import render
        if check:
            for file in bundle.iterdir():
                require(file.read_bytes() == (output/file.name).read_bytes(), '导出或摘要不一致：'+file.name)
            require(render(output) == (output/'行政归属核对.html').read_text(encoding='utf-8'), '离线核对页不一致')
        else:
            (bundle/'行政归属核对.html').write_text(render(bundle), encoding='utf-8', newline='\n')
        require(sha == [digest(path) for path in inputs], '运行中来源变化')
        if not check:
            require(not os.path.lexists(output), '目标已存在')
            os.rename(bundle, output)
    print('OK: 1532 roster, 1509 assigned, 23 pending, 111 nodes, 37 reconciled groups.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ['source', 'hr', 'output']:
        parser.add_argument('--'+key, required=True, type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    run(args.source.resolve(strict=True), args.hr.resolve(strict=True), args.output.absolute(), args.check)
