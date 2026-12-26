"""Publish the P1 organization directory as a new, local-only DuckDB release."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import tempfile
from collections import Counter
from pathlib import Path

from migrate import CONFIG, ROOT, Connection, check_keys, digest, duckdb, require

VERSION = 'P1-org-v13-1'
UNITS = {
    '集团本部':'集团本部', '大连飞创信息技术有限公司':'飞创公司', '大商所飞泰测试技术有限公司':'飞泰公司',
    '北京大商所期货与期权研究中心有限公司':'研究中心', '大连商品交易所行政服务有限责任公司':'行政服务公司',
    '大连期货大厦商务运营管理有限公司':'商务运营公司', '大连期货大厦物业管理有限公司':'物业公司'
}
FIELDS = {'org_code':'组织编号','parent_code':'父组织编号','source_name':'来源原名','display_name':'展示名称',
          'unit_name':'所属单位','category':'类别','business_level':'业务层级','depth':'行政深度',
          'dept_depth':'单位内部门深度','display_path':'展示路径','source_path':'来源路径',
          'own_count':'自身人数','inclusive_count':'含下级人数','own_pending':'本单位待核',
          'inclusive_pending':'含下级待核','visible':'在册展示','department_comparison':'业务部门候选'}
SQL = ROOT/'组织标准化.sql'


def paths(parents: dict[str,str | None]) -> dict[str,list[str]]:
    require(sum(p is None for p in parents.values()) == 1, '需要唯一根节点')
    result = {}
    for key in parents:
        current, seen = key, []
        while current is not None:
            require(current in parents and current not in seen, '缺少上级或行政关系成环')
            seen.append(current)
            current = parents[current]
        result[key] = seen[::-1]
    return result


def display(name: str, unit: str, parent: str) -> str:
    if unit == '集团本部' and name == '商品二':
        return '商品二部'
    if name == '虚拟部' and unit in ('物业公司','商务运营公司'):
        return '业务创新部'
    if unit == '飞创公司' and parent == '北京分公司' and name in ('开发部（北分）','综合部（北分）'):
        return name.removesuffix('（北分）')
    return '公司管理层' if name == '管理层' else name


def records(db: Connection, sql: str) -> list[dict]:
    cursor = db.execute(sql)
    keys = [col[0] for col in cursor.description]
    return [dict(zip(keys,row,strict=True)) for row in cursor.fetchall()]


def labels(db: Connection) -> str:
    items = db.execute("""SELECT payload->>'ORG_ID',payload->>'PARENT_ORG_ID',
        payload->>'ORG_NAME',payload->>'ORG_TYPE' FROM ingest.source_row
        WHERE batch_id='T_HR_ORG_UNIT' AND (payload->>'STATUS')='Y'""").fetchall()
    nodes = {key:(parent or None,name,kind) for key,parent,name,kind in items}
    require(len(items)==len(nodes)==111, '原始组织码重复或数量变化')
    routes = paths({k:v[0] for k,v in nodes.items()})
    require({v[1] for v in nodes.values() if v[2]=='COMPANY'} == set(UNITS), '单位范围变化')
    parts = []
    for key,(parent,name,kind) in sorted(nodes.items()):
        if kind == 'GROUP':
            require(parent is None, '集团层级异常')
            shown,category,seq = '集团','集团',0
        elif kind == 'COMPANY':
            shown,category,seq = UNITS[name],'单位',list(UNITS).index(name)+1
        else:
            company = next(k for k in reversed(routes[key]) if nodes[k][2]=='COMPANY')
            unit = UNITS[nodes[company][1]]
            shown = display(name, unit, UNITS.get(nodes[parent][1],nodes[parent][1]))
            category = ('管理层' if name=='管理层' else '分支机构' if name.endswith('分公司') else '部门')
            seq = 20 if category=='管理层' else 10
        values = ["'"+v.replace("'","''")+"'" for v in (key,shown,category)]
        parts.append("("+",".join(values)+","+str(seq)+")")
    return SQL.read_text(encoding='utf-8').replace('/*LABELS*/',',\n'.join(parts))


def open_parent(db: Connection, source: Path) -> None:
    db.execute("ATTACH '"+source.as_posix().replace("'","''")+"' AS prior (READ_ONLY)")
    db.execute('SET enable_external_access=false')
    require(db.execute("""SELECT model,mapping,scope,basis::VARCHAR FROM prior.ingest.release""").fetchall()
            == [('1.3','P1-admin-v13','SIMULATION_ONLY','2026-12-19')], '不支持的来源版本')


def build(source: Path, dest: Path, declaration: str, uid: str) -> None:
    ddl = (ROOT/'结构设计.sql').read_text(encoding='utf-8-sig')
    tables = re.findall(r'^CREATE TABLE ([a-z_]+\.[a-z_]+) ',ddl,re.M)
    require(len(tables)==89, '标准模型已变更')
    with duckdb.connect(str(dest),config=CONFIG) as db:
        open_parent(db,source)
        db.execute(ddl)
        db.execute('BEGIN')
        db.execute("""INSERT INTO ingest.release SELECT * REPLACE
          (? AS id,id AS prev_id,? AS mapping,now() AS built_at) FROM prior.ingest.release""",[uid,VERSION])
        db.execute('INSERT INTO ingest.batch SELECT * REPLACE (? AS release_id) FROM prior.ingest.batch',[uid])
        for name in tables:
            if name not in ('ingest.release','ingest.batch'):
                db.execute(f'INSERT INTO {name} SELECT * FROM prior.{name}')
        db.execute("CREATE VIEW mart.admin_headcount AS " + (ROOT/'行政人数.sql').read_text(encoding='utf-8-sig'))
        db.execute(declaration)
        db.execute('COMMIT')
        db.execute('CHECKPOINT')


def audit(db: Connection, uid: str) -> list[dict]:
    check_keys(db)
    require(db.execute("""SELECT id,mapping,prev_id=(SELECT id FROM prior.ingest.release)
        FROM ingest.release""").fetchall()==[(uid,VERSION,True)], '来源版本不符')
    tables = db.execute("""SELECT table_schema||'.'||table_name FROM information_schema.tables
        WHERE table_catalog='prior' AND table_schema IN ('core','mart')""").fetchall()
    require(len(tables)==95, '原业务结构异常')
    for name, in tables:
        require(re.fullmatch(r'(core|mart)\.[a-z_]+',name), '表名异常')
        for left,right in [(name,'prior.'+name),('prior.'+name,name)]:
            require(not db.execute(f'SELECT * FROM {left} EXCEPT ALL SELECT * FROM {right} LIMIT 1').fetchall(),
                    f'业务数据不一致 {name}')
    roster = db.execute("""SELECT count(*),count(DISTINCT person_id),sum(pending),
        count(*) FILTER (WHERE NOT pending AND d.unit_id IS DISTINCT FROM m.unit_id)
        FROM mart.org_membership m LEFT JOIN mart.org_directory d ON d.org_id=m.dept_id""").fetchone()
    require(roster==(1532,1532,23,0), '名册归属异常')
    require(db.execute("""SELECT count(*) FROM (
        SELECT person_id,dept_id FROM mart.org_membership EXCEPT ALL
        SELECT person_id,admin_org_id FROM prior.mart.roster)""").fetchone()==(0,), '人员归属变化')
    rows = records(db,'SELECT * FROM mart.org_headcount ORDER BY seq,display_path,org_code')
    raw = db.execute((ROOT/'行政人数.sql').read_text(encoding='utf-8-sig')).fetchall()
    compare = {(r['org_code'],r['source_name'],r['source_path'],r['own_count'],r['inclusive_count'],
                r['inclusive_pending']) for r in rows}
    require(len(raw)==len(rows)==len(compare)==111 and compare=={(v[0],v[1],*v[3:7]) for v in raw},
            '原始路径或汇总变化')
    require(len({r['display_path'] for r in rows})==111,'路径重名')
    units = [r for r in rows if r['kind']=='UNIT']
    require(len(units)==7 and sum(r['own_count'] for r in units)==1532, '单位人数异常')
    require(Counter(r['category'] for r in rows if r['visible'])==
            {'集团':1,'单位':7,'管理层':5,'分支机构':2,'部门':81}, '组织类别变化')
    for r in rows:
        children = [c for c in rows if c['parent_id']==r['org_id']]
        if r['kind']=='UNIT':
            own = r['own_pending'] + sum(c['inclusive_count'] for c in children if c['kind']=='DEPARTMENT')
            require(r['own_count']==own, '单位直属组织与待核人数不平')
            subtotal = own + sum(c['inclusive_count'] for c in children if c['kind']=='UNIT')
        else:
            subtotal = (r['own_count'] or 0)+sum(c['inclusive_count'] for c in children)
        require(r['inclusive_count']==subtotal, '子树人数不平')
    counts = {r['display_path']:(r['own_count'],r['inclusive_count']) for r in rows}
    for path, expected in {'集团':(None,1532),'集团 / 飞创公司 / 北京分公司':(2,44),
        '集团 / 集团本部 / 商品二部':(25,25),'集团 / 行政服务公司':(86,512),
        '集团 / 行政服务公司 / 商务运营公司 / 业务创新部':(13,13),
        '集团 / 行政服务公司 / 物业公司 / 业务创新部':(16,16)}.items():
        require(counts.get(path)==expected, '演示路径不符 '+path)
    return rows


def export(folder: Path, rows: list[dict]) -> None:
    with (folder/'组织名称与层级.csv').open('x',newline='',encoding='utf-8-sig') as out:
        writer = csv.writer(out)
        writer.writerow(FIELDS.values())
        for row in rows:
            values = [row[k] for k in FIELDS]
            writer.writerow(["'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@'))
                             else v for v in values])
    template = (ROOT/'组织浏览.html').read_text(encoding='utf-8')
    fields = 'display_path source_name display_name category seq own_count inclusive_count own_pending depth'.split()
    visible = [{k:r[k] for k in fields} for r in rows if r['visible']]
    body = json.dumps(visible,ensure_ascii=False).replace('<','\\u003c')
    (folder/'组织浏览.html').write_text(template.replace('/*ROWS*/[]',body),encoding='utf-8')


def run(source: Path, output: Path, check: bool) -> None:
    target = output/'hr-data.duckdb'
    require(source.is_file() and not Path(str(source)+'.wal').exists(), '来源未就绪')
    require(not output.is_symlink() and (check or not output.exists()), '拒绝覆盖已有目录')
    sha = digest(source)
    require(sha==(source.parent/'SHA256.txt').read_text(encoding='utf-8').split()[0], '源库摘要错误')
    with duckdb.connect(str(source),read_only=True,config={'enable_external_access':False}) as db:
        declaration = labels(db)
    uid = 'SIM-1.3-ORG-'+hashlib.sha256((sha+VERSION+declaration).encode()).hexdigest()
    with tempfile.TemporaryDirectory(dir=output.parent,prefix='.org-') as temp:
        bundle = Path(temp)/'result'
        bundle.mkdir()
        dest = target if check else bundle/'hr-data.duckdb'
        if check:
            require(not Path(str(target)+'.wal').exists() and
                    digest(dest)==(output/'SHA256.txt').read_text().split()[0], '演示库摘要错误')
        else:
            build(source,dest,declaration,uid)
        with duckdb.connect(str(dest),read_only=True,config=CONFIG) as db:
            open_parent(db,source)
            rows = audit(db,uid)
        export(bundle,rows)
        require(digest(source)==sha,'运行中来源变化')
        if check:
            for f in bundle.iterdir():
                require(digest(f)==digest(output/f.name),'导出物与库不一致 '+f.name)
        else:
            (bundle/'SHA256.txt').write_text(digest(dest)+'  hr-data.duckdb\n',encoding='ascii')
            require(not output.exists(), '目标已存在')
            os.rename(bundle,output)
    print('OK: 95 unchanged relations, 111 nodes, 96 visible, 1532 people, 23 pending.')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--check',action='store_true')
    args = parser.parse_args()
    run(args.source.resolve(strict=True),args.output.absolute(),args.check)
