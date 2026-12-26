"""Use the supplied P1 file read-only. No identifiable values in test output."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb

root = Path('runtime')
context = {'__name__': 'tests'}
for module in ['profile_metrics','profile_queries','field_semantics','analysis_catalog','tag_workflow','read_profile']:
    exec((root / (module + '.py')).read_text(encoding='utf8'), context)
source = Path('data/hr-profile.duckdb').resolve()
sys.argv = ['test', str(source)]
with TemporaryDirectory() as folder, duckdb.connect(str(source), read_only=True) as db:
    os.environ['ZHIXUN_HR_TAG_HOME'] = folder
    def call(action, **kwargs):
        return context['read_profile'](db, dict(op='tag', action=action, **kwargs))['work']
    state = call('list')
    def by_path(items):
        return {(item['source'],item['column']):item for item in items}
    catalog=context['read_profile'](db,dict(op='analysis'))['sources']
    assert len(catalog)==len(context['TABLE_MEANINGS'])==29
    schema={(t['name'],col):kind for t in catalog for col,kind in t['fields']}
    assert set(schema)==set(context['FIELD_MEANINGS'])
    assert all(t['grain'] and t['label'] and t['topic'] for t in catalog)
    assert sum(n==0 for t in catalog for n in t['populated'].values())==6
    assert all(0<=n<=t['rows'] for t in catalog for n in t['populated'].values())
    original=by_path(state['bindings'])
    assert len({b['label'] for b in original.values()})==239
    assert all(b['note'] and b['label'] and b['kind']==schema[path] for path,b in original.items())
    assert len({b['label'] for b in original.values() if b['column']=='hours'})==4
    assert original['sim36.training','hours']['unit']=='学时'
    assert original['profile_v1.display_facts','edu']['label']!=original['hr.people','最高学历']['label']
    assert len(original)==239 and len({b['id'] for b in original.values()})==239
    assert all(b['valid'] and b['stamp']==0 for b in original.values())
    key=('hr_plus.monthly','hours')
    assert original[key]['label']=='月度实际工时'
    assert original[key]['unit']=='小时'
    assert original[key]['id']==by_path(call('list')['bindings'])[key]['id']
    # A pre-dictionary workspace may already have a custom ID referenced by a saved draft.
    import sqlite3
    from contextlib import closing
    with closing(sqlite3.connect(':memory:')) as legacy:
        legacy.execute('CREATE TABLE field_bindings(id,source,field,kind,label,unit,note,stamp)')
        legacy.execute("INSERT INTO field_bindings VALUES (?,?,?,?,?,?,?,?)",
                       ('a'*32,key[0],key[1],schema[key],'原有工时','小时','原有口径',8))
        before=by_path(context['field_bindings'](db,legacy))
        assert len(before)==239 and before[key]['id']=='a'*32 and before[key]['label']=='原有工时'
        assert before[key]['stamp']==8 and before[key]['valid']
        with duckdb.connect(':memory:') as changed:
            changed.execute('CREATE SCHEMA hr_plus; CREATE TABLE hr_plus.monthly(hours VARCHAR, month DATE, new_col INT)')
            after=by_path(context['field_bindings'](changed,legacy))
            assert not after[key]['valid'] and after['hr_plus.monthly','month']['valid']
            assert ('hr_plus.monthly','new_col') not in after
    params=dict(source='hr_plus.monthly',column='hours',label='月实际工时',unit='小时',note='每人每月的工时合计',stamp=0)
    assert call('define',**dict(params,source='hr.unlisted')).get('error')
    assert call('define',**dict(params,column='absent')).get('error')
    first=by_path(call('define',**params)['bindings'])[key]
    assert first['id']==original[key]['id']
    assert first['label']==params['label'] and first['stamp']==1
    assert call('define',**params).get('error')
    assert call('define',**dict(params,column='workdays')).get('error')
    new=by_path(call('define',**dict(params,stamp=1,label='月度实际工时'))['bindings'])[key]
    assert new['id']==first['id'] and new['stamp']==2 and new['valid']
    assert by_path(call('list')['bindings'])=={**original,key:new}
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
    assert call('list')['tags'][0]['id']==row['id']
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
    def pins(*items, op='all', value=''):
        return dict(refs=[[t['id'],t['version']] for t in items],op=op,value=value)

    def configured(kind, name, option, subject='person', text=''):
        return dict(draft, kind=kind, name=name, option=option, subject=subject, text=text, fields=[])

    def make(config):
        response=call('save',id='',stamp=0,config=config)
        assert 'current' in response, response.get('error')
        return response['current']

    def release(item, scope=''):
        checked=validate(item)
        assert 'current' in checked, checked.get('error')
        result=call('publish', **ref(checked['current']), scope=scope,
                    approved=[r['key'] for r in checked['sample']])
        assert 'task' in result, result.get('error')
        return result['current']

    def rejected(config, item=None):
        result=call('save',**(ref(item) if item else dict(id='',stamp=0)),config=config)
        assert result.get('error')
        return result['error']

    prompt=configured('ai','semantic prompt',pins(op=''),text='read assigned fields')
    rejected(dict(prompt,bindings=['0'*32]))
    rejected(dict(prompt,bindings=[new['id'],new['id']]))
    rejected(dict(draft,bindings=[new['id']],name='invalid output'))
    bound=make(dict(prompt,bindings=[new['id']]))
    assert bound['draft']['bindings']==[new['id']]
    assert validate(bound).get('error')
    print('PASS schema-bound definitions, stale writes, invalid references and AI drafts')
    metric=release(make(configured('ratio','load metric',[11,7],'department')))
    def rule(name, threshold, op='ge'):
        return configured('condition',name,pins(metric,op=op,value=threshold),'department')

    high=release(make(rule('high','100')))
    low=release(make(rule('low','100','lt')))
    combination=make(configured('combine','either',pins(high,low,op='any'),'department'))
    checked=validate(combination)
    assert all(r['missing'] or r['value']=='命中' for r in checked['sample'])
    assert all('v1' in r['evidence'][0] for r in checked['sample'])
    combined=release(checked['current'])
    hits=call('run',**ref(combined))['task']
    assert hits['hits']+hits['missing']==hits['count']
    assert '循环' in rejected(configured('condition','high',pins(combined,op='eq',value='命中'),'department'),high)
    rejected(configured('condition','self',pins(low,op='eq',value='命中'),'department'),low)
    rejected(configured('condition','scope',pins(metric,op='ge',value='10')))
    rejected(configured('condition','invalid',pins(metric,op='ge',value='abc'),'department'))
    rejected(configured('combine','dup',pins(low,low),'department'))
    rejected(configured('condition','forged',dict(refs=[['0'*32,1]],op='ge',value='2')))
    arithmetic=make(configured('formula','factor',pins(metric,op='mul',value='2'),'department'))
    pending=validate(arithmetic)
    assert pending['sample'][0]['evidence']
    disabled=call('toggle',**ref(metric))['current']
    assert call('run',**ref(high)).get('error')
    metric=call('toggle',**ref(disabled))['current']
    metric=release(call('save',**ref(metric),config=dict(metric['live'],option=[10,7]))['current'])
    assert call('publish',**ref(pending['current']),scope='',approved=[r['key'] for r in pending['sample']]).get('error')
    assert call('run',**ref(high)).get('error')
    manual=release(make(configured('manual','approved',['+'+keys[0],'-'+keys[1]],text='verified')))
    flag=make(configured('condition','approved flag',pins(manual,op='eq',value='命中')))
    assert [r['value'] for r in validate(flag)['sample']]==['命中','未命中','资料不足']
    scoped=release(make(configured('field','tenure','tenure')),state['units'][0])
    derived=make(configured('condition','years flag',pins(scoped,op='ge',value='1')))
    local,remote=state['units'][:2]
    inside,outside=[call('pick',subject='person',query='',scope=u)['options'][0] for u in [local,remote]]
    assert inside['unit']==local and outside['unit']==remote
    assert call('validate',**ref(derived),keys=[outside['key']]).get('error')
    valid=call('validate',**ref(derived),keys=[inside['key']])
    assert not valid.get('error')
    assert call('publish',**ref(valid['current']),scope='',approved=[inside['key']]).get('error')
    assert call('publish',**ref(valid['current']),scope=local,approved=[inside['key']])['task']['scope']==local
    print('PASS references, units, conditions, combinations, manual decisions, cycles and stale versions')
print('PASS draft persistence, stale writes, approval, releases, three-year denominator and DuckDB result retrieval')
