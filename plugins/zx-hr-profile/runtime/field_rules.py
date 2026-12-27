"""Approved V1.3 employee facts. Only identifiers from this registry reach SQL."""
from decimal import Decimal

# Grain, effective date or reporting period column, permitted business values.
FIELD_SOURCES = {
    'core.person_version': ('current', '', 'sex_code birth_date work_start'),
    'core.employment': ('employer', '', 'relation_type from_on'),
    'core.job_version': ('job', '', 'title family track'),
    'core.grade_history': ('current', '', 'track grade from_on'),
    'mart.org_membership': ('one', '', 'unit_name dept_name category display_path pending'),
    'mart.roster': ('one', '', 'primary_count admin_count'),
    'mart.active_assignment': ('many', '', 'kind'),
    'core.work_month': ('closed', 'month_on', 'workdays hours project_hours study_hours trip_hours'),
    'mart.work_by_month': ('month', 'month_on', 'workdays hours daily_hours'),
    'mart.project_by_month': ('month', 'month_on', 'projects roles project_hours'),
    'core.project_effort': ('monthly_rows', 'month_on', 'role_code hours'),
    'mart.review_history': ('annual', 'review_year', 'scheme grade score state'),
    'core.review': ('annual', 'review_year', 'scheme grade score state'),
    'core.training': ('events', 'learned_on', 'course learned_on hours'),
    'core.practice': ('events', 'practiced_on', 'practiced_on role_code'),
    'core.recognition': ('events', 'occurred_on', 'kind occurred_on'),
    'core.trip': ('events', 'from_at', 'trip_key from_at until_at state purpose_code'),
    'core.attendance': ('monthly_rows', 'work_on', 'hours state work_on'),
    'core.movement': ('events', 'effective_on', 'kind effective_on reason state'),
    'core.education': ('finished', 'finish_on', 'education_level degree school major finish_on'),
    'core.credential': ('finished', 'issued_on', 'credential_type level_code issued_on'),
    'core.experience': ('finished', 'from_on', 'employer title specialty from_on until_on'),
    'core.assessment': ('many', '', 'indicator scale grade'),
}
FIELD_PATHS = {table+'.'+column:(table,column)
               for table,(_,_,columns) in FIELD_SOURCES.items() for column in columns.split()}
FIELD_OPS = {'raw':'字段值','number':'数值','years':'截至基准日满年数','sum':'合计',
             'avg':'平均值','min':'最小值','max':'最大值','distinct':'去重计数','percent':'占比'}
FIELD_MONTHS = ('closed','month','monthly_rows')
FIELD_MANY = ('events','monthly_rows','many','finished')


def field_paths(opt):
    table, _ = FIELD_PATHS[opt['path']]
    mode, period, _ = FIELD_SOURCES[table]
    paths = {opt['path']}
    if opt['other']:
        paths.add(opt['other'])
    if period:
        paths.add(table+'.'+period)
    if mode in ('current','job','employer'):
        paths.update((table+'.from_on',table+'.until_on'))
    if mode == 'closed':
        paths.add(table+'.closed')
    if table=='core.trip':
        paths.update(('core.trip.until_at','core.trip.state'))
    if mode == 'employer':
        paths.update(('core.employment.employer_id','mart.org_membership.unit_id'))
    if mode == 'job':
        paths.update(('mart.roster.job_id','core.job_version.job_id'))
    return paths


def field_periods(db, table):
    mode, period, _ = FIELD_SOURCES[table]
    if mode not in (*FIELD_MONTHS, 'annual','events'):
        return []
    if mode == 'annual':
        expr, clause = period, f'{period}<={ASOF.year}'
    else:
        expr = f"strftime({period},'%Y-%m')" if mode in FIELD_MONTHS else f"year({period})"
        clause = f"{period}::date<=DATE '{ASOF}'"
        if mode == 'closed':
            clause += ' AND closed'
    return [str(r[0]) for r in db.execute(
        f'SELECT DISTINCT {expr} FROM {table} WHERE {clause} ORDER BY 1 DESC').fetchall()]


def field_ops(path, kind):
    table, col = FIELD_PATHS[path]
    mode = FIELD_SOURCES[table][0]
    if col == 'trip_key':
        return ['distinct']
    number = kind.startswith(('DECIMAL','DOUBLE','INTEGER','BIGINT','HUGEINT','FLOAT','SMALLINT'))
    ops = [] if mode in FIELD_MANY else ['number' if number else 'raw']
    if kind == 'DATE' and mode not in FIELD_MANY:
        ops.append('years')
    if number:
        ops.extend(['sum','avg','min','max'])
    if table == 'core.work_month' and col in ('project_hours','study_hours','trip_hours'):
        ops.append('percent')
    return ops + ['distinct']


def dated_field_issue(db, table, col):
    mode, date_col, _ = FIELD_SOURCES[table]
    if mode != 'finished':
        return ''
    if db.execute(f'SELECT 1 FROM {table} WHERE "{col}" IS NOT NULL AND {date_col}<=? LIMIT 1',
                  [ASOF]).fetchone():
        return ''
    label = {'finish_on':'毕业日期', 'issued_on':'发证日期', 'from_on':'开始日期'}[date_col]
    return f'{label}缺失或晚于基准日'


def describe_fields(db, bindings):
    counts = {t['name']+'.'+k:n for t in analysis_catalog(db)['sources']
              for k,n in t['populated'].items()}
    periods = {table:field_periods(db,table) for table in FIELD_SOURCES}
    for b in bindings:
        table, col = b['source'], b['column']
        path = table+'.'+col
        rule = dict(count=counts.get(path,0), ops=[], periods=[], reason='')
        b['rule'] = rule
        if table.startswith('ingest.'):
            rule['reason'] = '仅供追溯'
        elif not b['valid']:
            rule['reason'] = '字段类型待复核'
        elif not rule['count']:
            rule['reason'] = '本批全空'
        elif path not in FIELD_PATHS:
            rule['reason'] = '未开放取值或缺少对象关联'
        elif issue := dated_field_issue(db,table,col):
            rule['reason'] = issue
        else:
            rule.update(ops=field_ops(path,b['kind']),periods=periods[table])
    return bindings


def check_source_option(opt, subject):
    require_tag(isinstance(opt,dict) and set(opt)=={'path','op','other','period','cmp','value'}
                and all(isinstance(v,str) and len(v)<=128 for v in opt.values()))
    require_tag(opt['path'] in FIELD_PATHS,'请选择已开放取值的业务字段')
    require_tag(opt['op'] in FIELD_OPS)
    require_tag(subject=='person' or opt['op'] not in ('years','raw','number'),'组织标签应先选择汇总方式')
    require_tag(opt['cmp'] in ('',*COMPARISONS) and (opt['cmp'] or not opt['value']))
    if opt['op']=='raw':
        require_tag(opt['cmp'] in ('','eq','ne'),'文本仅支持等于或不等于')
    if opt['op']=='percent':
        require_tag(opt['other']=='core.work_month.hours','工时占比的分母必须是同月实际工时')
    else:
        require_tag(not opt['other'])


def validate_source_option(db,opt):
    table, col = FIELD_PATHS[opt['path']]
    mode = FIELD_SOURCES[table][0]
    issue = dated_field_issue(db,table,col)
    require_tag(not issue,issue)
    kind = dictionary(db)[1][table,col][0]
    require_tag(opt['op'] in field_ops(opt['path'],kind),'取值方式不适用于当前字段')
    periods = field_periods(db,table)
    require_tag((opt['period'] in periods) if mode in (*FIELD_MONTHS,'annual','events')
                else not opt['period'],'请选择有记录的统计期间')
    require_tag(db.execute(f'SELECT count("{col}") FROM {table}').fetchone()[0],'本批字段全部为空')


def source_rows(db,opt):
    table,col = FIELD_PATHS[opt['path']]
    mode,period,_ = FIELD_SOURCES[table]
    value = f't."{col}"'
    # Distinct timestamps need only their instant. Keep timezone handling inside DuckDB.
    if table=='core.trip' and col in ('from_at','until_at'):
        value = f'epoch_us({value})'
    if opt['op']=='years':
        value = f"CASE WHEN {value}<=m.basis THEN date_sub('year',{value},m.basis) END"
    other = 't.hours' if opt['op']=='percent' else 'NULL'
    join = 'mart.org_membership m'
    match = 't.person_id=m.person_id'
    if mode == 'job':
        join += ' JOIN mart.roster r USING(person_id)'
        match = 't.job_id=r.job_id'
    if mode == 'employer':
        match += ' AND t.employer_id=m.unit_id'
    args = []
    if mode in ('job','current','employer'):
        match += ' AND t.from_on<=m.basis AND (t.until_on IS NULL OR t.until_on>m.basis)'
    if mode in FIELD_MONTHS:
        match += f" AND strftime(t.{period},'%Y-%m')=? AND t.{period}::date<=m.basis"
        args.append(opt['period'])
        if mode=='closed':
            match += ' AND t.closed'
    if mode in ('events','finished'):
        match += f' AND t.{period}::date<=m.basis'
    if table=='core.trip':
        match += " AND t.until_at::date<=m.basis AND t.from_at<=t.until_at AND t.state='RECORDED'"
    if mode=='events':
        match += f' AND year(t.{period})=?'
        args.append(int(opt['period']))
    if mode=='annual':
        match += f' AND t.{period}=?'
        args.append(int(opt['period']))
    rows = defaultdict(list)
    for pid,x,y in db.execute(f'SELECT m.person_id,{value},{other} FROM {join} JOIN {table} t ON {match}',args).fetchall():
        rows[pid].append((x,y))
    return rows


def source_stat(op, records):
    values = [r[1] for r in records]
    if op=='distinct':
        return len({(pid,x) for pid,x,_ in records}), '按人员及字段值去重'
    if op=='raw':
        v = values[0]
        return ('是' if v else '否') if isinstance(v,bool) else str(v), '基准范围内唯一取值'
    if op=='percent':
        numerator = sum(values)
        denominator = sum(r[2] for r in records)
        return Decimal(numerator)*100/Decimal(denominator), f'{numerator} ÷ {denominator} × 100%'
    if op=='avg':
        return Decimal(sum(values))/len(values), f'{sum(values)} ÷ {len(values)}'
    if op=='min':
        return min(values), '最小值'
    if op=='max':
        return max(values), '最大值'
    return sum(values), FIELD_OPS[op]


def source_calculate(db,config,groups):
    opt = config['option']
    validate_source_option(db,opt)
    table,col = FIELD_PATHS[opt['path']]
    mode = FIELD_SOURCES[table][0]
    label = dictionary(db)[1][table,col][1]
    rows = source_rows(db,opt)
    op,cmp = opt['op'],opt['cmp']
    results = []
    for info,members in groups.values():
        records,covered = [],0
        rejected = Counter()
        for member in members:
            pid = member[0]
            pairs = rows.get(pid,[])
            if not pairs:
                rejected['无记录'] += 1
                continue
            if mode not in FIELD_MANY and len(pairs)!=1:
                rejected['记录重复'] += 1
                continue
            valid = []
            for x,y in pairs:
                if x is None or (isinstance(x,str) and not x.strip()):
                    rejected['字段缺失'] += 1
                elif op=='percent' and (y is None or y<=0 or x<0 or x>y):
                    rejected['工时异常或分母无效'] += 1
                else:
                    valid.append((pid,x,y))
            covered += bool(valid)
            records.extend(valid)
        evidence = [f"{label} · {opt['path']} · {opt['period'] or ASOF}",
                    f"基准日在册 · 有效 {covered} / {len(members)} 人 · {len(records)} 条"]
        evidence.extend(f'{why} {n}' for why,n in rejected.items())
        row = dict(**info,value='资料不足',missing=not records,evidence=evidence)
        if records:
            x,detail = source_stat(op,records)
            text = x if op=='raw' else format(Decimal(x).normalize(),'f')
            evidence.append(detail+' · '+text+('%' if op=='percent' else ''))
            if cmp:
                bound = opt['value'].strip() if op=='raw' else tag_number(opt['value'])
                hit = {'eq':x==bound,'ne':x!=bound,'lt':x<bound,'le':x<=bound,
                       'gt':x>bound,'ge':x>=bound}[cmp]
                evidence.append(COMPARISONS[cmp]+' '+opt['value'])
                row['value'] = '命中' if hit else '未命中'
            elif op=='raw':
                row['value'] = text
            else:
                row['numeric'] = text
                row['value'] = f'{x:.2f}%' if op=='percent' else text
        results.append(row)
    return results
