"""Use the supplied P1 file read-only. No identifiable values in test output."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb

root = Path('runtime')
context = {'__name__': 'tests'}
for module in ['profile_metrics','profile_queries','analysis_catalog','tag_workflow','read_profile']:
    exec((root / (module + '.py')).read_text(encoding='utf8'), context)
source = Path('data/hr-profile.duckdb').resolve()
sys.argv = ['test', str(source)]
with TemporaryDirectory() as folder, duckdb.connect(str(source), read_only=True) as db:
    os.environ['ZHIXUN_HR_TAG_HOME'] = folder
    def call(action, **kwargs):
        return context['read_profile'](db, dict(op='tag', action=action, **kwargs))['work']
    state = call('list')
    assert len(state['tags']) >= 4
    assert len(state['groups'])==4 and len({t['group'] for t in state['tags']})==4
    assert call('groupAdd',name='  ').get('error')
    assert call('groupAdd',name='未分组').get('error')
    assert call('groupAdd',name=state['groups'][0]['name']).get('error')
    created=call('groupAdd',name='测试分类')['groupId']
    assert call('groupRename',id=created,previous='旧名',name='更名').get('error')
    changed=call('groupRename',id=created,previous='测试分类',name='更名')
    assert any(g['id']==created and g['name']=='更名' for g in changed['groups'])
    def ref(row):
        return dict(id=row['id'], stamp=row['stamp'])
    seed = next(t for t in state['tags'] if t['draft']['kind']=='education')
    draft = dict(seed['draft'], name='new test')
    row = call('save', id='', stamp=0, config=draft)['current']
    assert call('save', **ref(row), config=seed['draft']).get('error')
    assert call('publish', **ref(row), scope='', approved=[]).get('error')
    def validate(item):
        options=call('pick',subject=item['draft']['subject'],query='')['options']
        return call('validate',**ref(item),keys=[r['key'] for r in options[:3]])
    assert call('validate', **ref(row), keys=[]).get('error')
    check = validate(row)
    assert len(check['sample'])==3
    keys=[x['key'] for x in check['sample']]
    assert call('publish', **ref(row), scope='', approved=keys).get('error')
    passed=check['current']
    assert call('publish', **ref(passed), scope='', approved=keys[:1]).get('error')
    published=call('publish', **ref(passed), scope='', approved=keys)
    assert published['task']['count']==1532 and published['task']['missing']==10
    assert published['task']['hits']==594
    assert call('results', task=published['task']['id'], offset=0)['rows']
    live=published['current']
    assert live['version']==1 and not live['draft']
    edited=call('save', **ref(live), config=dict(draft, name='new v2'))['current']
    assert edited['live']['name']=='new test' and edited['version']==1
    assert call('publish',**ref(edited),scope='',approved=keys).get('error')
    rerun=call('run',**ref(edited))
    assert rerun['task']['hits']==594
    assert call('validate',**ref(edited),keys=keys).get('error')
    second=call('validate',**ref(rerun['current']),keys=keys)['current']
    old_revision=context['tag_workflow'](db,'0'*32,dict(action='publish',**ref(second),scope='',approved=keys))
    assert old_revision.get('error')
    assert call('publish',**ref(second),scope='nonexistent',approved=keys).get('error')
    v2=call('publish',**ref(second),scope=state['units'][0],approved=keys)
    assert v2['current']['version']==2 and v2['current']['history'][0]['config']==draft
    assert 0<v2['task']['count']<1532
    off=call('toggle',**ref(v2['current']))['current']
    assert call('run',**ref(off)).get('error')
    assert call('toggle',**ref(off))['current']['enabled']
    prompt=call('save',id='',stamp=0,config=dict(draft,name='prompt',kind='ai',option='',text='test'))['current']
    assert call('validate',**ref(prompt),keys=keys).get('error')
    mapped=call('save',id='',stamp=0,config=dict(draft,name='mapped',kind='field',option='post'))['current']
    assert len(call('validate',**ref(mapped),keys=keys)['sample'])==len(keys)
    for item in state['tags']:
        if item['draft']['kind']=='education': continue
        check = validate(item)
        assert check['sample']
        result = call('publish', **ref(check['current']), scope='',approved=[x['key'] for x in check['sample']])
        if item['draft']['kind']=='reviews':
            assert result['task']['hits']==168 and result['task']['missing']==250
        if item['draft']['kind']=='ratio':
            assert result['task']['count']==82
        assert result['task']['count']>0
    before=call('list')
    chosen=[t for t in before['tags'] if t['live']][:2]
    pairs=[[t['id'],t['stamp']] for t in chosen]
    assert call('move',group=created,items=[pairs[0],[pairs[1][0],0]]).get('error')
    assert call('list')['tags']==before['tags']
    moved=call('move',group=created,items=pairs)
    assert sum(t['group']==created for t in moved['tags'])==2
    assert call('groupRemove',id=created,previous='更名').get('error')
    again=call('list')
    assert again['tasks']==before['tasks']
    tagged=[t for t in again['tags'] if t['group']==created]
    for a,b in zip(tagged,chosen):
        assert a['version']==b['version'] and a['live']==b['live'] and a['draft']==b['draft']
    call('move',group='',items=[[t['id'],t['stamp']] for t in tagged])
    assert not call('groupRemove',id=created,previous='更名').get('error')
    assert not any(g['id']==created for g in call('list')['groups'])
    assert call('save',id='',stamp=0,config=dict(draft,name='missing group'),group=created).get('error')
print('PASS draft persistence, stale writes, approval, releases, three-year denominator and DuckDB result retrieval')
