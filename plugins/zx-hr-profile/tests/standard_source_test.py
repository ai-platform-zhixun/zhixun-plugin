"""Exercise the packaged reader against the local release, without logging staff records."""
from pathlib import Path
import os
import sys
import tempfile

import duckdb

reader = {'__name__':'tests'}
for module in ('profile_metrics','roster_cases', 'portrait_source','profile_queries','standard_semantics','standard_catalog','profile_store','tag_workflow','field_rules','read_profile'):
    exec(Path('runtime',module+'.py').read_text(encoding='utf-8'),reader)
source = Path('data/engine/hr-data.duckdb').resolve()
sys.argv = ['test',str(source)]
with tempfile.TemporaryDirectory() as tmp, duckdb.connect(str(source),read_only=True,
        config={'enable_external_access':False,'threads':2}) as db:
    os.environ['ZHIXUN_HR_TAG_HOME'] = tmp
    def call(action, **params):
        return reader['read_profile'](db,dict(op='tag',action=action,**params))['work']
    report = reader['read_profile'](db,dict(op='analysis'))
    assert report['model']=='1.3' and report['file']=='hr-data.duckdb'
    tables = {t['name']:t for t in report['sources']}
    assert len(tables)==109 and sum(t['view'] for t in tables.values())==20
    work = call('list')
    fields = {(b['source'],b['column']):b for b in work['bindings']}
    assert len(fields)==len(set(b['id'] for b in fields.values()))==912
    assert all(b['label'] and b['note'] and b['valid'] for b in fields.values())
    assert all(t['label'] and t['grain'] and t['note'] for t in tables.values())
    assert report['checks']['missingOrg']==13 and report['datasets']['staff']==[1532,1532]
    assert tables['mart.org_membership']['populated']['dept_id']==1519
    assert tables['mart.org_headcount']['rows']==103
    assert fields['core.work_month','hours']['unit']=='小时'
    assert len(work['units'])==7 and '飞创公司' in work['units']
    assert len(call('pick',subject='department',query='业务创新部')['options'])==2
    assert not call('pick',subject='department',query='部门待核')['options']
    blocked = fields['ingest.source_detail','payload']
    config = dict(name='单位测试',subject='person',kind='ai',description='',option='',fields=[],text='')
    assert call('save',id='',stamp=0,config=dict(config,bindings=[blocked['id']])).get('error')
    allowed = fields['mart.org_membership','unit_name']
    assert call('save',id='',stamp=0,config=dict(config,bindings=[allowed['id']]))['current']['draft']['bindings']==[allowed['id']]
    keys=[v['key'] for v in call('pick',subject='person',query='')['options'][:3]]
    row=call('save',id='',stamp=0,config=dict(config,kind='field',option='unit',name='单位映射'))['current']
    check=call('validate',id=row['id'],stamp=row['stamp'],keys=keys)
    assert len(check['sample'])==3 and all(r['value'] in work['units'] for r in check['sample'])
    assert all('hr_plus' not in name for name in tables)
    assert len(work['profile'])==9
    assert {r['name']:r['rows'] for r in work['profile']}['feature.semantic_field']==912
    assert not any(r['rows'] for r in work['profile'] if r['name']!='feature.semantic_field')
    assert call('define',source='ingest.source_detail',column='payload',stamp=0,
                label='错误输入',unit='',note='').get('error')
    with duckdb.connect(':memory:') as old:
        old.execute('CREATE TABLE snapshot_meta (schema_version INTEGER)')
        try:
            reader['verify_profile'](old)
        except reader['TagError']:
            pass
        else:
            raise AssertionError('Legacy portrait file was accepted as the new feature database')
    with duckdb.connect(str(source.with_name('hr-profile.duckdb')),read_only=True) as template:
        reader['verify_profile'](template,empty=True)
        try:
            reader['dictionary'](template)
        except ValueError:
            pass
        else:
            raise AssertionError('Label template was accepted as a business source')
print('PASS: standard source metadata, aggregate checks, field protections, tag selection and calculation')
