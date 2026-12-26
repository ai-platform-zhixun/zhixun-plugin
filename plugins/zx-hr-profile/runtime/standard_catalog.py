"""Business data only. All SQL targets belong to the pinned local HR release."""
def analysis_catalog(db):
    tables, bindings = dictionary(db)
    grouped = defaultdict(list)
    for (table,field), (kind,*_) in bindings.items():
        grouped[table].append((field,kind))
    sources = []
    for name, meta in tables.items():
        cols = grouped[name]
        # The identifiers come only from the pinned schema. Never project staff values.
        counts = ','.join('count("'+col.replace('"','""')+'")' for col,_ in cols)
        row = db.execute('SELECT count(*),'+counts+' FROM '+name).fetchone()
        sources.append(dict(name=name,**meta,fields=cols,rows=row[0],
                            populated={c[0]:n for c,n in zip(cols,row[1:],strict=True)}))
    people,unique,names,depts,pending = db.execute("""
        SELECT count(*),count(DISTINCT person_id),count(DISTINCT dept_name),
               count(DISTINCT dept_id),count(*) FILTER (WHERE pending)
        FROM mart.org_membership""").fetchone()
    if not people or people!=unique or people!=db.execute('SELECT count(*) FROM mart.roster').fetchone()[0]:
        raise ValueError('Invalid staff mapping')
    datasets = {'staff':[people,people]}
    for key, query in {
        'hours':"SELECT person_id FROM mart.work_by_month WHERE year(month_on)=2026",
        'projects':"SELECT person_id FROM core.project_effort WHERE month_on>='2026-01-01' AND month_on<'2026-12-01'",
        'reviews':"SELECT person_id FROM mart.review_history WHERE review_year BETWEEN 2023 AND 2025",
        'trips':"""SELECT DISTINCT person_id,trip_key FROM core.trip WHERE from_at>=TIMESTAMPTZ '2026-01-01 00:00:00+08'
                 AND until_at<=TIMESTAMPTZ '2026-12-20 00:00:00+08' AND until_at>from_at""",
        'outputs':"SELECT person_id FROM core.contributor",
    }.items():
        datasets[key]=db.execute('SELECT count(*),count(DISTINCT person_id) FROM ('+query+
                                ') q SEMI JOIN mart.roster USING(person_id)').fetchone()
    invalid,histogram = db.execute("""
        WITH yr AS (
          SELECT person_id,review_year,count(*) AS n,count(nullif(trim(grade),'')) AS known,
                 count(*) FILTER (WHERE trim(grade)='优秀') AS hits
          FROM mart.review_history SEMI JOIN mart.roster USING(person_id)
          WHERE review_year BETWEEN 2023 AND 2025 GROUP BY 1,2
        ), totals AS (
          SELECT person_id,bool_or(n<>1 OR known<>1) AS bad,
                 IF(count(*)=3 AND NOT bad,sum(hits),NULL) AS n_hits FROM yr GROUP BY 1
        ) SELECT count(*) FILTER (WHERE bad),
         [count(*) FILTER(WHERE n_hits=0),count(*) FILTER(WHERE n_hits=1),
          count(*) FILTER(WHERE n_hits=2),count(*) FILTER(WHERE n_hits=3)] FROM totals""").fetchone()
    mismatch = db.execute("""
       WITH m AS (SELECT person_id,month_on,project_hours FROM core.work_month WHERE closed)
       SELECT count(*) FROM m FULL JOIN mart.project_by_month p USING(person_id,month_on)
       WHERE month_on>='2026-01-01' AND month_on<'2026-12-01' AND person_id IN (SELECT person_id FROM mart.roster)
       AND m.project_hours IS DISTINCT FROM coalesce(p.project_hours,0)""").fetchone()[0]
    issues = db.execute("SELECT count(*) FROM mart.foundation_issues").fetchone()[0]
    empty = sum(not s['rows'] for s in sources if s['name'].startswith('core.'))
    return dict(datasets=datasets,sources=sources,histogram=histogram,
                checks=dict(departments=names,pairs=depts,missingOrg=pending,invalid=invalid,
                            monthDiff=mismatch,issues=issues,emptyTables=empty))


def tag_subjects(db, subject):
    # Key by canonical IDs, not names. Only a person's direct department participates in that group.
    rows=db.execute("""
        WITH schools AS (
          SELECT person_id,max(CASE WHEN degree LIKE '%博士%' THEN 4 WHEN degree LIKE '%硕士%' THEN 3
              WHEN degree LIKE '%学士%' OR education_level='大学' THEN 2
              WHEN education_level IN ('中专','高中','初中','大专') THEN 1 END) AS level
          FROM core.education WHERE finish_on<='2026-12-19' GROUP BY 1
        )
        SELECT m.person_id,v.display_name,m.unit_id,m.unit_name,m.dept_id,m.dept_name,m.display_path,
               j.title,s.level,date_sub('year',e.from_on,m.basis),g.org_id
        FROM mart.org_membership m JOIN mart.roster r USING(person_id)
        JOIN core.person_version v ON v.person_id=m.person_id AND v.from_on<=m.basis
             AND (v.until_on IS NULL OR m.basis<v.until_on)
        LEFT JOIN core.job_version j ON j.job_id=r.job_id AND j.from_on<=m.basis
             AND (j.until_on IS NULL OR m.basis<j.until_on)
        LEFT JOIN core.employment e ON e.person_id=m.person_id AND e.employer_id=m.unit_id
             AND e.from_on<=m.basis AND (e.until_on IS NULL OR m.basis<e.until_on)
        LEFT JOIN schools s ON s.person_id=m.person_id
        CROSS JOIN (SELECT org_id FROM mart.org_directory WHERE kind='GROUP') g
        ORDER BY m.person_id""").fetchall()
    require_tag(len(rows)==len({r[0] for r in rows})==db.execute("SELECT count(*) FROM mart.roster").fetchone()[0],
                '人员、任职或组织映射不唯一')
    groups={}
    for person,name,unit_id,unit,dept_id,dept,path,post,level,years,root in rows:
        if subject=='department' and dept_id is None:
            continue
        identity={'person':person,'group':root,'unit':unit_id,'department':dept_id}[subject]
        key=hashlib.sha256((subject+'/'+identity).encode()).hexdigest()[:24]
        label={'person':name,'group':'集团','unit':unit,'department':dept}[subject]
        detail={'person':path+(' · 部门待核' if not dept_id else ''),'group':'全部在册',
                'department':path.rsplit(' / ',1)[0],'unit':'单位'}[subject]
        info=dict(key=key,name=label,detail=detail,unit=unit if subject!='group' else '',subjectId=identity)
        edu={4:'博士',3:'硕士',2:'本科',1:'其他'}.get(level)
        groups.setdefault(key,(info,[]))[1].append((person,post,edu,years,unit,dept,path))
    return groups
