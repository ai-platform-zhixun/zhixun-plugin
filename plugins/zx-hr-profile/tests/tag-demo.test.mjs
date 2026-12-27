import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scenario,topics} from '../src/demo-catalog.ts'
import {blockers,chain,focusPlan,fork,initialPlans,scopeRows} from '../src/demo-rules.ts'

test('Portrait demonstration keeps field requirements and upstream rules attached to each example',()=>{
  const plans=initialPlans()
  assert.equal(plans.length,topics.length)
  assert.equal(plans.flatMap(p=>p.names).length,15)
  for(const p of plans){
    const {stages,stories}=scenario(p.topic)
    for(const [i,s] of stages.entries()){
      assert.ok(s.fields.length>0&&s.refs.every(ref=>ref>=0&&ref<i))
      for(const row of scopeRows(focusPlan(p,i)))assert.ok(row.values[i]&&row.evidence[i])
    }
    for(const story of stories){
      assert.equal(story.evidence.length,story.values.length)
      assert.equal(chain(p,story).length,story.values.length)
    }
  }
  const performance=plans.find(p=>p.topic==='performance')
  const dept=scopeRows(performance).find(r=>r.subject==='信息科技二部')
  assert.deepEqual(dept.values,['5 人','3 人','2 人','66.7%'])
  assert.equal(scopeRows(performance).find(r=>r.subject==='张晨').values[0],'资料不足')
})

test('A task keeps its version and scope when an operator makes another tag or disables a dependency',()=>{
  const base=initialPlans()[0]
  const copy={...fork(base,0,'doctor'),degree:'仅博士',scope:'全集团'}
  assert.deepEqual(scopeRows(copy)[0].values,['70 人','4.6%'])
  assert.equal(scopeRows(copy).length,1)
  assert.deepEqual(scopeRows(base)[0].values,['593 人','38.7%'])
  assert.match(blockers(base,[{...base,enabled:[false,true]}]),/请先启用/)
  assert.match(blockers(base,[{...base,version:2}]),/版本已更新/)
  assert.equal(blockers(base,[base]),'')
})
