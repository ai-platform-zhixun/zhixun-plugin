"""Read-only source, isolated result store. Run from the plugin root with the bundled Python."""
from pathlib import Path
import os
import sys
from tempfile import TemporaryDirectory

import duckdb

ctx = {'__name__': 'tests'}
for name in ['profile_metrics', 'roster_cases', 'portrait_source', 'profile_queries', 'standard_semantics',
             'standard_catalog', 'profile_store', 'tag_workflow', 'field_rules', 'read_profile']:
    f = Path('runtime') / (name + '.py')
    exec(f.read_text(encoding='utf8'), ctx)

source = Path('data/engine/hr-data.duckdb').resolve()
sys.argv = ['test', str(source)]
with TemporaryDirectory() as tmp, duckdb.connect(str(source), read_only=True) as db:
    os.environ['ZHIXUN_HR_TAG_HOME'] = tmp

    def call(action, **args):
        return ctx['read_profile'](db, dict(op='tag', action=action, **args))['work']

    def ref(row):
        return dict(id=row['id'], stamp=row['stamp'])

    def save(name, path, op, other='', month='', cmp='', value='', subject='person'):
        opt = dict(path=path, op=op, other=other, period=month, cmp=cmp, value=value)
        config = dict(kind='source', name=name, description='', subject=subject, option=opt, fields=[], text='')
        return call('save', id='', stamp=0, config=config)

    def run(saved):
        assert 'current' in saved, saved.get('error')
        row = saved['current']
        keys = [r['key'] for r in call('pick', subject=row['draft']['subject'], query='')['options'][:3]]
        checked = call('validate', **ref(row), keys=keys)
        assert len(checked['sample']) == 3 and all(r['evidence'] for r in checked['sample'])
        pub = call('publish', **ref(checked['current']), approved=keys, scope='')
        assert 0 <= pub['task']['missing'] <= pub['task']['count'] and pub['task']['count'] > 0
        return pub

    fields = call('list')['bindings']
    assert len(fields) == 912 and all('rule' in b for b in fields)
    print('Fields',len(fields),'executable',sum(bool(b['rule']['ops']) for b in fields))
    for name in ('from_at', 'until_at'):
        field = next(b for b in fields if b['source']=='core.trip' and b['column']==name)
        result = run(save('出差'+name, 'core.trip.'+name, 'distinct', month=field['rule']['periods'][0]))
        assert result['task']['missing'] < result['task']['count']
    level = next(b for b in fields if b['source']=='core.credential' and b['column']=='level_code')
    assert level['rule']['count']==2 and not level['rule']['ops'] and '发证日期' in level['rule']['reason']
    assert save('证书等级','core.credential.level_code','distinct').get('error')
    sex = 'core.person_version.sex_code'
    birth = 'core.person_version.birth_date'
    work = 'core.work_month.'
    for path in ('ingest.row_ref.row_no', work+'standard_hours', sex+';', 'core.person.person_no'):
        assert save('blocked', path, 'raw').get('error')
    assert save('bad', work+'hours', 'percent', work+'workdays','2026-11').get('error')
    assert save('bad', work+'hours', 'percent', 'core.training.hours','2026-11').get('error')
    assert save('bad', work+'hours', 'sum', month='2099-12').get('error')
    assert save('bad', sex, 'raw', subject='unit').get('error')
    expected = db.execute("""SELECT countif(sex_code='女'),countif(date_sub('year',birth_date,basis)<35)
        FROM mart.org_membership m JOIN core.person_version v USING(person_id)
        WHERE v.from_on<=basis AND (v.until_on IS NULL OR basis<v.until_on)""").fetchone()
    for item, count in zip([save('女性',sex,'raw',cmp='eq',value='女'),
                            save('未满35',birth,'years',cmp='lt',value='35')], expected):
        task = run(item)['task']
        assert (task['hits'],task['missing']) == (count,0)
    for col, threshold in [('project_hours',20),('study_hours',5)]:
        task = run(save(col,work+col,'percent',work+'hours','2026-11','ge',str(threshold)))['task']
        exact = db.execute(f"""SELECT countif({col}*100>=hours*{threshold}) FROM core.work_month
           JOIN mart.org_membership USING(person_id) WHERE month_on='2026-11-01' AND closed AND hours>0""").fetchone()
        assert task['hits'] == exact[0] and task['missing']==0
        print(col,task['hits'])
    value = run(save('任职时长', 'core.employment.from_on','years'))['current']
    child = dict(name='任职十年',kind='condition',fields=[],subject='person',description='',text='',
                 option=dict(refs=[[value['id'],1]],op='ge',value='10'))
    assert run(call('save',id='',stamp=0,config=child))['task']['hits']==575
    assert run(save('按部门',work+'project_hours','percent',work+'hours','2026-11',subject='department'))['task']['count']==88
    base=dict(name='实际饱和度',kind='ratio',fields=[],subject='person',description='',text='',option=[11,7])
    item=run(call('save',id='',stamp=0,config=base))['current']
    child.update(name='达到120%',option=dict(refs=[[item['id'],1]],op='ge',value='120'))
    result=run(call('save',id='',stamp=0,config=child))['task']
    expected_rate=db.execute("""SELECT countif(hours*100 >= workdays*7*120) FROM core.work_month
        JOIN mart.org_membership USING(person_id) WHERE month_on='2026-11-01' AND closed AND workdays>0""").fetchone()[0]
    assert result['hits']==expected_rate, (result['hits'],expected_rate)
    print('PASS exact saturation',expected_rate)
    print('PASS field rules, protected fields, direct predicates, organization aggregation and downstream references', expected)
