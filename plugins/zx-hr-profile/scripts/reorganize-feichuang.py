"""Build the Feichuang demonstration release from the original local V1.3 snapshot.

Only the normalized tables change. Original ingest rows stay available for audit.
The destination must be a new file. No employee roster is exported.
"""
import argparse
from collections import Counter
from datetime import date
from graphlib import TopologicalSorter
from pathlib import Path
import re

import duckdb

PARENT = "SIM-1.3-ORG-d9ef64951f0b22488e60f6823ae7b6a7bb35b063acfa58800a3cd58894ebdf2f"
RELEASE = "SIM-1.3-ORG-FC14-20261219-01"
UNIT = "飞创公司"
AI = "智能产品部"
# Use existing direct children to keep the identifiers of continuing teams.
NAMES = {
    "交易产品一部":"交易产品部", "场外产品部":"结算产品部", "业务产品部":"业务产品部",
    "大数据产品部":"数据产品部", "金融产品部":"金融产品部", "上海分公司":"办公产品部",
    "创新实验室":AI, "质控部":"技术平台部", "系统部":"系统部", "纪检办公室":"纪检办公室",
    "审计部":"审计部", "财务部":"财务部", "党委组织部（人力资源部）":"人力部",
    "党委办公室（董事会办公室、总经理办公室）":"办公室",
}
EXTRA = {"开发部":"技术平台部", "北京分公司":"技术平台部", "综合部":"办公室",
         "公司管理层":"办公室", "市场产品运维小组":"系统部", "市场部":"业务产品部", "信息部":"数据产品部"}

def require(value, message):
    if not value:
        raise ValueError(message)

def departments(db):
    rows=db.execute("""SELECT org_id,org_code,display_name,category,seq,unit_name,kind,dept_depth
                       FROM prior.mart.org_directory ORDER BY org_id""").fetchall()
    ids, labels, retired = {}, [], []
    for oid,code,name,category,seq,unit,kind,depth in rows:
        if unit==UNIT and kind!='UNIT':
            if depth!=1 or name not in NAMES:
                retired.append((oid,))
                continue
            seq=list(NAMES).index(name)+1
            name,category=NAMES[name],"部门"
            ids[name]=oid
        labels.append((code,name,category,seq))
    require(len(ids)==14 and len(retired)==8, "Unexpected department tree")
    db.execute("CREATE TEMP TABLE retired(oid VARCHAR)")
    db.executemany("INSERT INTO retired VALUES (?)",retired)
    db.execute("CREATE TEMP TABLE departments(oid VARCHAR, name VARCHAR)")
    db.executemany("INSERT INTO departments VALUES (?,?)",[(oid,k) for k,oid in ids.items()])
    # Regenerate just the local label list. Membership and roll-up SQL stay identical.
    sql=db.execute("""SELECT sql FROM duckdb_views() WHERE database_name='prior'
                    AND schema_name='mart' AND view_name='org_directory'""").fetchone()[0]
    def literal(value):
        return str(value) if isinstance(value,int) else "'"+value.replace("'","''")+"'"
    values=','.join('('+','.join(map(literal,row))+')' for row in labels)
    require(sql.count('VALUES (')==1 and sql.count(') AS valueslist), nodes AS')==1,'Unexpected organization view')
    start=sql.index('VALUES (')+7
    sql=sql[:start]+values+sql[sql.index(') AS valueslist), nodes AS'):]
    db.execute(sql.replace('CREATE VIEW','CREATE OR REPLACE VIEW',1))
    return ids

def team(db,ids):
    db.execute("""create temp table staff as
with first_job as (select person_id,min(from_on) first_on,count(*) n from prior.core.employment group by 1)
select m.person_id,m.unit_id,m.dept_name,m.display_path,m.dept_id,j.title,j.job_id,year(v.birth_date) y,
f.first_on,f.n,e.from_on joined,e.id eid,e.staff_no,a.id aid,a.from_on started,a.lineage_id
from prior.mart.org_membership m join first_job f using(person_id)
join prior.core.person_version v using(person_id) join prior.mart.active_assignment x using(person_id)
join prior.core.employment e on x.employment_id=e.id join prior.core.assignment a on a.id=x.assignment_id
join prior.core.job_version j on j.job_id=a.job_id
where m.unit_name='飞创公司' and a.kind='PRIMARY'""")
    db.execute("""CREATE TEMP TABLE adjustments AS
        SELECT s.person_id, row_number() OVER(ORDER BY y DESC,first_on DESC,staff_no) AS seq
        FROM staff s WHERE title='软件开发工程师' AND n=1 AND first_on<'2023-11-30'
        AND (SELECT count(*) FROM prior.core.assignment a WHERE a.employment_id=s.eid)=1
        AND NOT EXISTS(SELECT 1 FROM prior.core.reporting t WHERE t.manager_id=s.aid)
        AND (SELECT count(DISTINCT review_year) FROM prior.mart.review_history r
              WHERE r.person_id=s.person_id AND review_year BETWEEN 2023 AND 2025)<3
        QUALIFY seq<=5""")
    rows=db.execute("""SELECT s.*,a.seq FROM staff s LEFT JOIN adjustments a USING(person_id)
                       ORDER BY first_on DESC,staff_no""").fetchall()
    cols=[d[0] for d in db.description]
    people=[dict(zip(cols,r)) for r in rows]
    require(len(people)==len({r['person_id'] for r in people})==402,'Roster mismatch')
    for r in people:
        old,t=r['dept_name'],r['title']
        dep=NAMES.get(old,EXTRA.get(old,'办公室'))
        if any(w in t for w in ['人力资源','招聘','人事']): dep='人力部'
        if t in ('出纳','会计','管理会计','主管会计'): dep='财务部'
        if '纪检' in t or '纪委' in t: dep='纪检办公室'
        if t in ('运维工程师','基础设施管理工程师','呼叫中心一线'): dep='系统部'
        if t in ('飞创公司专家','飞创公司资深专家','飞创公司博士后'): dep='技术平台部'
        if r['seq'] or (r['first_on']>=date(2023,11,30) and '副总监' not in t):
            dep=AI
        r['dep']=dep
    # Ten experienced colleagues in product, research, platform engineering and team leadership.
    for old,title,n in [('大数据产品部','人工智能',2),('大数据产品部','研究员',2),
                        ('大数据产品部','软件开发工程师',2),('大数据产品部','大数据产品部副总监3',1),
                        ('上海分公司','产品经理',1),('交易产品一部','业务分析工程师',1),('开发部','软件开发工程师',1)]:
        candidates=[r for r in people if r['dept_name']==old and r['title']==title and r['dep']!=AI
                    and r['joined']<date(2023,11,30)]
        require(len(candidates)>=n,old+title)
        for r in candidates[:n]: r['dep']=AI
    require(Counter(r['dep'] for r in people)[AI]==20,'AI team count')
    chair=next(r for r in people if r['title']=='董事长')
    def leader_rank(r):
        t=r['title']
        return (0 if re.search('(?<!副)(总监|主任)',t) else 1 if re.search('副总监|副主任|副总经理|主管会计',t)
                else 2, r['first_on'],r['staff_no'])
    leads={k:min([r for r in people if r['dep']==k and r['dept_name']!='公司管理层'
                  and r['dept_name'] is not None],key=leader_rank) for k in ids}
    moved=[]
    for r in people:
        dep,t=r['dep'],r['title']
        lead=leads[dep]
        boss=chair if r is lead else lead
        if r is chair: boss=None
        post=None
        if r is lead: post=dep+('主任' if dep.endswith('办公室') else '总监')
        elif any(x in t for x in ['总监','主任','分公司副总经理']): post=dep+('副主任' if dep.endswith('办公室') else '副总监')
        elif t in ('人工智能','区块链研究员','研究员1') and dep==AI: post='算法工程师'
        elif t=='研究员1': post='产品研究员'
        elif t=='区块链研究员': post='结算产品研究员'
        elif t=='研究员' and dep==AI: post='智能产品研究员'
        elif t.startswith('副总经理'): post='副总经理'
        elif t=='总经理助理1': post='总经理助理'
        job='FC14:'+post if post else r['job_id']
        moved.append((r['person_id'],r['eid'],r['aid'],ids[dep],job,post,r['job_id'],
                      boss['aid'] if boss else None,
                      date(2024,1,1) if r['seq'] else None,r['lineage_id']))
    db.execute("""CREATE TEMP TABLE plan(pid VARCHAR,eid VARCHAR,aid VARCHAR,oid VARCHAR,
               jid VARCHAR,post VARCHAR,old_job VARCHAR,boss VARCHAR,hire DATE,origin VARCHAR)""")
    db.executemany("INSERT INTO plan VALUES (?,?,?,?,?,?,?,?,?,?)",moved)
    db.execute("""CREATE TEMP VIEW hires AS SELECT * FROM plan WHERE hire IS NOT NULL;
       CREATE TEMP VIEW posts AS SELECT * FROM plan WHERE post IS NOT NULL
       QUALIFY row_number() OVER(PARTITION BY jid ORDER BY pid)=1""")
def populate(db):
    # Rebuild in foreign key order so historical assignments and evidence stay addressable.
    graph={(s,t):set() for s,t in db.execute("""SELECT schema_name,table_name FROM duckdb_tables()
          WHERE database_name='prior'""").fetchall()}
    for s,t,ref in db.execute("""SELECT schema_name,table_name,referenced_table FROM duckdb_constraints()
               WHERE database_name='prior' AND constraint_type='FOREIGN KEY'""").fetchall():
        if t!=ref: graph[s,t].add((s,ref))
    extra={
      'ingest.release':f"SELECT * REPLACE ('{RELEASE}' AS id,id AS prev_id,now() AS built_at) FROM prior.ingest.release",
      'ingest.batch':f"SELECT * REPLACE ('{RELEASE}' AS release_id) FROM prior.ingest.batch",
      'ingest.identity_map':"""SELECT * FROM prior.ingest.identity_map WHERE NOT
           (source='HR_DEMO' AND namespace='ORG_ID' AND target_id IN (SELECT oid FROM retired))""",
      'core.org_version':"""SELECT x.* REPLACE (coalesce(d.name,x.name) AS name)
          FROM prior.core.org_version x LEFT JOIN departments d ON x.org_id=d.oid""",
      'core.admin_affiliation':"""SELECT x.* REPLACE (coalesce(p.oid,x.org_id) AS org_id)
         FROM prior.core.admin_affiliation x LEFT JOIN plan p ON x.employment_id=p.eid
         UNION ALL SELECT 'FC14-A:'||p.eid,p.eid,p.oid,DATE '2026-12-19',NULL,p.origin
         FROM plan p ANTI JOIN prior.core.admin_affiliation x ON x.employment_id=p.eid""",
      'core.employment':"""SELECT x.* REPLACE (coalesce(p.hire,x.from_on) AS from_on)
          FROM prior.core.employment x LEFT JOIN hires p ON x.id=p.eid""",
      'core.assignment':"""SELECT x.* REPLACE (coalesce(p.oid,x.org_id) AS org_id,
         coalesce(p.jid,x.job_id) AS job_id,coalesce(p.hire,x.from_on) AS from_on)
         FROM prior.core.assignment x LEFT JOIN plan p ON x.id=p.aid""",
      'core.job':"""SELECT * FROM prior.core.job UNION ALL SELECT jid,jid,origin FROM posts""",
      'core.job_version':"""SELECT * FROM prior.core.job_version UNION ALL
         SELECT 'V:'||jid, jid,post,j.family,j.track,DATE '2000-01-01',NULL,p.origin
         FROM posts p JOIN prior.core.job_version j ON j.job_id=p.old_job""",
      'core.reporting':"""SELECT x.* REPLACE (coalesce(p.boss,x.manager_id) AS manager_id)
         FROM prior.core.reporting x LEFT JOIN plan p ON x.member_id=p.aid""",
      'core.grade_history':"""SELECT x.* REPLACE (greatest(x.from_on,h.hire) AS from_on)
         FROM prior.core.grade_history x LEFT JOIN hires h ON x.person_id=h.pid
         WHERE h.pid IS NULL OR x.until_on IS NULL OR x.until_on>h.hire""",
      'core.training_skill':"""SELECT s.* FROM prior.core.training_skill s SEMI JOIN core.training t
         ON s.training_id=t.id""",
      'core.practice_link':"""SELECT l.* FROM prior.core.practice_link l SEMI JOIN core.practice t
         ON l.practice_id=t.id SEMI JOIN core.training_skill s ON l.training_skill_id=s.id""",
      'core.contributor':"""SELECT x.* FROM prior.core.contributor x ANTI JOIN
         (SELECT pid,id FROM hires h JOIN prior.core.deliverable d ON d.delivered_on<h.hire) z
         ON z.pid=x.person_id AND z.id=x.deliverable_id""",
    }
    for table,col in {'review':'make_date(x.review_year,12,31)','work_month':'x.month_on',
        'trip':'x.from_at','training':'x.learned_on','attendance':'x.work_on','movement':'x.effective_on',
        'project_effort':'x.month_on','practice':'x.practiced_on','recognition':'x.occurred_on',
        'assessment':'x.assessed_on','task_role':'x.from_on'}.items():
        extra['core.'+table]=f"SELECT x.* FROM prior.core.{table} x ANTI JOIN hires h ON x.person_id=h.pid AND {col}<h.hire"
    graph['core','training_skill'].add(('core','training'))
    graph['core','practice_link'].update([('core','practice'),('core','training_skill')])
    for schema,table in TopologicalSorter(graph).static_order():
        require(schema in ('ingest','core') and table.isidentifier(),table)
        name=schema+'.'+table
        query=extra.get(name,'SELECT * FROM prior.'+name)
        db.execute('INSERT INTO '+name+' '+query)

def build(source:Path,destination:Path):
    require(source.is_file() and not destination.exists() and not destination.is_symlink(),'Expected existing input and new output')
    temp=destination.with_name(destination.name+'.building')
    require(not temp.exists() and not temp.is_symlink(),'Build already exists')
    done=False
    try:
        with duckdb.connect(str(temp),config={'threads':3}) as db:
            db.execute("ATTACH '"+str(source.resolve()).replace("'","''")+"' AS prior (READ_ONLY)")
            require(db.execute('SELECT id,scope FROM prior.ingest.release').fetchall()==[(PARENT,'SIMULATION_ONLY')],
                    'Requires the original demonstration release')
            target=db.execute("SELECT current_database()").fetchone()[0].replace('"','""')
            db.execute(f'COPY FROM DATABASE prior TO "{target}" (SCHEMA)')
            db.execute("BEGIN")
            team(db,departments(db))
            populate(db)
            require(db.execute("""SELECT count(*),count(DISTINCT person_id),countif(pending)
                FROM mart.org_membership WHERE unit_name='飞创公司'""").fetchone()==(402,402,0),'Unit mismatch')
            require(db.execute("""SELECT count(*) FROM ((SELECT * FROM prior.mart.org_membership WHERE unit_name<>'飞创公司')
                EXCEPT ALL (SELECT * FROM mart.org_membership))""").fetchone()[0]==0,'Another unit changed')
            require(db.execute("""SELECT count(*) FROM mart.org_membership""").fetchone()[0]==1532,'Group mismatch')
            db.execute('COMMIT')
            db.execute('CHECKPOINT')
        temp.rename(destination)
        done=True
    finally:
        if not done:
            temp.unlink(missing_ok=True)
            Path(str(temp)+'.wal').unlink(missing_ok=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    build(args.source,args.destination)
