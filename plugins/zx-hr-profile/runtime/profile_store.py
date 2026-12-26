"""Second database. The installer ships an empty schema and no published facts."""
import os
import shutil
import tempfile
import time as clock
from pathlib import Path

PROFILE_SCHEMA = '3d80a1e2796235410a2df52df34712a0b351e4161ed5a0174d8d48a3e2435856'
PROFILE_CONFIG = {'enable_external_access':False,'autoinstall_known_extensions':False,
                  'autoload_known_extensions':False,'threads':2}


def profile_path(source):
    root=Path(os.environ.get('ZHIXUN_HR_TAG_HOME') or os.environ['LOCALAPPDATA'])
    require_tag(root.is_absolute())
    # A packaged preview extracts into a different directory at each launch.
    identity='desktop-zx-hr-profile' if os.environ.get('ZHIXUN_HR_BUNDLED')=='1' else str(source).casefold()
    home=root/'Zhixun'/'hr-profile'/hashlib.sha256(identity.encode()).hexdigest()[:24]
    home.mkdir(parents=True,exist_ok=True)
    target=home/'hr-profile.duckdb'
    require_tag(not target.is_symlink(),'标签库路径异常')
    if not target.exists():
        template=source.with_name(target.name)
        require_tag(template.is_file() and not template.is_symlink() and not Path(str(target)+'.wal').exists(),
                    '标签库初始文件不可用')
        with tempfile.TemporaryDirectory(dir=home) as tmp:
            copy=Path(tmp)/target.name
            shutil.copyfile(template,copy)
            with duckdb.connect(str(copy),read_only=True,config=PROFILE_CONFIG) as conn:
                verify_profile(conn,empty=True)
            try:
                os.link(copy,target)
            except FileExistsError:
                pass
    return target


def verify_profile(conn,empty=False):
    cols=standard_schema(conn)
    keys=[r for r in cols if r[0] in ('feature','insight')]
    require_tag(hashlib.sha256(repr(keys).encode()).hexdigest()==PROFILE_SCHEMA and
                all(r[0] in ('feature','insight','app') for r in cols),'标签库结构不匹配')
    if empty:
        require_tag(len(cols)==len(keys) and all(not conn.execute(f'SELECT 1 FROM {s}.{t} LIMIT 1').fetchone()
                       for s,t in {(r[0],r[1]) for r in keys}),'标签库模板必须为空')


def open_store(target):
    for attempt in range(30):
        try:
            return duckdb.connect(str(target),config=PROFILE_CONFIG)
        except duckdb.IOException:
            if attempt==29:
                raise
            clock.sleep(0.1)


def binding_key(table,column):
    return uuid.uuid5(uuid.NAMESPACE_URL,f'zx-hr-profile/field/{table}/{column}').hex


def semantic_record(name,column,label,unit,note,stamp,grain):
    key=binding_key(name,column)
    path=name+'.'+column
    join_rule = {
        'mart.org_membership':'person_id → mart.roster.person_id；unit_id 和 dept_id → mart.org_directory.org_id',
        'mart.org_directory':'org_id → parent_id，向上追溯行政隶属关系',
        'mart.org_headcount':'org_id → mart.org_directory.org_id，按同一基准日关联',
        'core.work_month':'person_id、month_on、scheme 对齐人月和工时制度',
        'mart.review_history':'person_id、review_year、scheme 对齐人员年度考核方案',
    }.get(name,'按 '+name+' 的业务主键和有效期间关联，禁止按名称直接连接')
    return [key+':'+str(stamp),path,'v13.'+str(stamp),name,column,label,grain,unit,
            '按记录期间或基准日 2026-12-19',join_rule,
            '空值为未登记或资料不足，不作零值。'+note,
            'TRACE_ONLY' if name.startswith('ingest.') else 'LOCAL_HR']


def initialize_store(db,state):
    verify_profile(state)
    state.execute("CREATE SCHEMA IF NOT EXISTS app")
    state.execute("SET schema='app'")
    state.execute("""CREATE TABLE IF NOT EXISTS tags(id VARCHAR PRIMARY KEY,payload VARCHAR NOT NULL);
        CREATE TABLE IF NOT EXISTS tasks(id VARCHAR PRIMARY KEY,payload VARCHAR NOT NULL);
        CREATE TABLE IF NOT EXISTS tag_results(task VARCHAR,position INTEGER,object_key VARCHAR,
            result VARCHAR,evidence JSON,PRIMARY KEY(task,position));
        CREATE TABLE IF NOT EXISTS field_bindings(id VARCHAR PRIMARY KEY,source VARCHAR,field VARCHAR,
            kind VARCHAR,label VARCHAR,unit VARCHAR,note VARCHAR,stamp INTEGER,UNIQUE(source,field));""")
    if not state.execute("SELECT 1 FROM feature.semantic_field WHERE revision='v13.0' LIMIT 1").fetchone():
        tables,fields=dictionary(db)
        payload=[semantic_record(s,c,label,unit,note,0,tables[s]['grain'])
                 for (s,c),(_,label,unit,note) in fields.items()]
        state.execute("""INSERT INTO feature.semantic_field SELECT r[1],r[2],r[3],r[4],r[5],r[6],
            r[7],r[8],r[9],r[10],r[11],r[12] FROM unnest(?::VARCHAR[][]) AS t(r)""",[payload])
    require_tag(state.execute("SELECT count(*) FROM feature.semantic_field WHERE revision='v13.0'").fetchone()[0]==912,
                '标签库字段语义不完整')
    if not state.execute('SELECT 1 FROM tags LIMIT 1').fetchone():
        for config in reversed(list(tag_seeds())):
            row=tag_row(config)
            state.execute("INSERT INTO tags VALUES (?,?)",(row["id"],json.dumps(row)))
    init_tag_groups(state)


FEATURE_PATHS = {
    'unit':['mart.org_membership.unit_name'], 'department':['mart.org_membership.dept_name'],
    'orgPath':['mart.org_membership.display_path'], 'post':['core.job_version.title'],
    'education':['core.education.education_level','core.education.degree','core.education.finish_on'],
    'tenure':['core.employment.from_on'], 'reviews':['mart.review_history.grade','mart.review_history.review_year'],
    'hours':['core.work_month.hours','core.work_month.workdays','core.work_month.month_on'],
    'outputs':['core.acceptance.state','core.acceptance.occurred_at'],
}


def publish_features(db,state,row,task,results):
    config=row['live']
    kind=config['kind']
    identifier=row['id']+':'+str(row['version'])
    release,basis=db.execute('SELECT id,basis FROM ingest.release').fetchone()
    encoded=json.dumps(config,ensure_ascii=False,sort_keys=True)
    metric=is_numeric(config)
    if task['action']=='publish':
        state.execute("INSERT INTO feature.definition VALUES (?,?,?,?,?,?,?,?,?)",
            [identifier,row['id'],str(row['version']),'METRIC' if metric else 'TAG',config['name'],
             config['subject'],encoded,hashlib.sha256(encoded.encode()).hexdigest(),'LOCAL_HR'])
        fields=config['fields'] if kind=='insight' else [config['option'] if kind=='field'
                else 'hours' if kind=='ratio' else kind]
        paths={p for f in fields for p in FEATURE_PATHS.get(f,[])}
        if kind=='source':
            paths.update(field_paths(config['option']))
        if config['subject'] in ('unit','department'):
            paths.add('mart.org_membership.'+('unit_id' if config['subject']=='unit' else 'dept_id'))
        for path in sorted(paths):
            field=state.execute("""SELECT id FROM feature.semantic_field WHERE semantic_key=?
                AND revision LIKE 'v13.%' ORDER BY CAST(split_part(revision,'.',2) AS INTEGER) DESC LIMIT 1""",
                [path]).fetchone()
            require_tag(field,'找不到规则字段')
            state.execute('INSERT INTO feature.dependency VALUES (?,?,?,NULL)',[uuid.uuid4().hex,identifier,field[0]])
        for key,ver in tag_links(config):
            state.execute('INSERT INTO feature.dependency VALUES (?,?,NULL,?)',
                          [uuid.uuid4().hex,identifier,key+':'+str(ver)])
    state.execute("""INSERT INTO tag_results SELECT ?,ordinality,item->>'key',item->>'value',item
        FROM unnest(?::JSON[]) WITH ORDINALITY AS t(item,ordinality)""",
        [task['id'],[json.dumps(r,ensure_ascii=False) for r in results]])
    # One observation per definition, source, scope, object and as-of date.
    # The task log separately retains every run, including repeated evaluations.
    if not state.execute("""SELECT 1 FROM feature.observation
            WHERE source_release_id=? AND definition_id=? AND scope_key=? LIMIT 1""",
            [release,identifier,task['scope'] or 'ALL']).fetchone():
        state.execute("""INSERT INTO feature.observation
            SELECT task||':'||position,?,?,?,evidence->>'subjectId',?::DATE,?::DATE+1,
              IF(?,(evidence->>'numeric')::DECIMAL(28,8),NULL),
              IF(NOT ? AND NOT ? AND NOT missing,result,NULL),
              IF(? AND NOT missing,result='命中',NULL),
              IF(missing,'UNKNOWN','KNOWN'),NULL,NULL,current_timestamp,task
            FROM (SELECT *, (evidence->>'missing')::BOOLEAN AS missing FROM tag_results WHERE task=?)""",
            [release,identifier,task['scope'] or 'ALL',basis,basis,metric,metric,is_boolean(config),
             is_boolean(config),task['id']])
        state.execute("""INSERT INTO feature.support SELECT id,id,'app.tag_results',id,'EVIDENCE',run_ref
            FROM feature.observation WHERE run_ref=?""",[task['id']])
    task['sourceReleaseId']=release
    state.execute('INSERT INTO tasks VALUES (?,?)',[task['id'],json.dumps(task)])


def published_portrait(db,body,result,release,basis):
    """Only return the enabled live version for the selected object and release."""
    if body.get('tags'):
        return []
    path=body.get("path",[])
    if 'employee' in body:
        kind='person'
        row=db.execute("SELECT person_id FROM members WHERE emp=?",[body['employee']]).fetchone()
    elif not path:
        kind='group'
        row=db.execute("SELECT org_id FROM mart.org_directory WHERE kind='GROUP'").fetchone()
    else:
        unit=result['units'][path[0]]['label']
        if len(path)==1:
            kind='unit'
            row=db.execute("SELECT DISTINCT unit_id FROM members WHERE unit=?",[unit]).fetchone()
        else:
            kind='department'
            dept=result['depts'][path[1]]['label']
            row=db.execute("SELECT DISTINCT dept_id FROM members WHERE unit=? AND dept=?",[unit,dept]).fetchone()
    if not row or not row[0]:
        return []
    target=profile_path(Path(sys.argv[1]).resolve())
    with open_store(target) as state:
        verify_profile(state)
        if not state.execute("SELECT 1 FROM information_schema.tables WHERE table_schema='app' AND table_name='tags'").fetchone():
            return []
        tags=[json.loads(r[0]) for r in state.execute("SELECT payload FROM app.tags").fetchall()]
        active={}
        for tag in tags:
            if not tag['enabled'] or not tag['live']:
                continue
            try:
                tag_dependencies(tag['live'],tag['id'],tags)
            except TagError:
                continue
            active[tag['id']]=tag['live']
        if not active:
            return []
        tables=""" FROM feature.observation o JOIN feature.definition d ON d.id=o.definition_id
            JOIN app.tags t ON t.id=d.definition_key AND (t.payload->>'version')=d.revision"""
        current=""" WHERE (t.payload->>'enabled')='true' AND o.source_release_id=? AND o.from_on<=? AND ?<o.until_on
              AND o.scope_key=coalesce(nullif(t.payload->>'scope',''),'ALL')
              AND d.definition_key IN (SELECT unnest(?::VARCHAR[]))"""
        params=[release,basis,basis,list(active)]
        personal=state.execute("""SELECT d.title,d.revision,r.result,r.evidence """+
            tables+" JOIN app.tag_results r ON r.task=o.run_ref AND o.id=r.task||':'||r.position"+current+
            " AND d.target_type=? AND o.subject_id=? ORDER BY d.title,d.id",params+[kind,row[0]]).fetchall()
        if kind!='person':
            rules=[k for k,c in active.items() if c['subject']=='person' and is_boolean(c)]
            if rules:
                records=state.execute("SELECT d.definition_key,d.title,d.revision,o.subject_id,o.value_bool "+
                    tables+current+" AND d.target_type='person' ORDER BY d.title,d.id",params[:-1]+[rules]).fetchall()
                result['tagAnalysis']=tag_breakdown(db,path,records,active,result)
        return [dict(label=name,version=rev,value=value,evidence=json.loads(data)['evidence'])
                for name,rev,value,data in personal]


def tag_breakdown(db,path,records,active,result):
    """Denominators follow roster membership, including people outside the run."""
    if not records:
        return []
    query="SELECT person_id,unit,dept,emp,alias FROM members"
    args=[]
    if path:
        args.append(result['units'][path[0]]['label'])
        query+=" WHERE unit=?"
    if len(path)==2:
        args.append(result['depts'][path[1]]['label'])
        query+=" AND dept=?"
    members=db.execute(query+" ORDER BY emp",args).fetchall()
    values={}
    for key,label,version,pid,value in records:
        values.setdefault((key,label,version),{})[pid]=value

    def counts(label):
        return dict(label=label,hits=0,known=0,unknown=0,total=0,uncovered=0)

    summaries=[]
    for (key,label,version),mapping in values.items():
        summary=counts(label)
        groups={}
        people=[]
        for pid,unit,dept,emp,name in members:
            value=mapping.get(pid)
            missing=pid not in mapping
            targets=[summary]
            if len(path)<2:
                group=unit if not path else dept or '部门待核'
                targets.append(groups.setdefault(group,counts(group)))
            else:
                status='未覆盖' if missing else '资料不足' if value is None else '命中' if value else '未命中'
                people.append(dict(code=emp,name=name,status=status))
            for item in targets:
                item['total']+=1
                item['uncovered']+=int(missing)
                item['unknown']+=int(not missing and value is None)
                item['known']+=int(value is not None)
                item['hits']+=int(value is True)
        summaries.append(dict(**summary,id=key,version=version,description=active[key]['description'],
                              groups=list(groups.values()),people=people))
    return summaries
