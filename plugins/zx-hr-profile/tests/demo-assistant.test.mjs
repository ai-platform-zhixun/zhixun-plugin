import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalogPlans,flow,scopeRows,signalFor} from '../src/demo-rules.ts'
import {examples,colorAdvice,propose,pickSamples,reviewAdvice,preflight} from '../src/demo-assistant.ts'

const plans=catalogPlans()
test('Five guided examples and the fifteen tag names route to corresponding editable drafts',()=>{
  for (const {topic,text} of examples) {
    const {plan}=propose(text,plans)
    assert.equal(plan.topic,topic)
    assert.ok(plan.prompt.includes(plan.names[plan.focus]))
    assert.deepEqual(plan.inputs,flow(plan)[plan.focus].fields)
  }
  for(const p of plans){
    const {plan}=propose(p.names[p.focus],plans)
    assert.equal(plan.topic,p.topic)
    assert.equal(plan.focus,p.focus)
  }
})
test('Degree, unit, threshold and mode follow the request. Unknown cases do not invent a rule',()=>{
  const {plan}=propose('只看博士学历，手动刷新',plans)
  assert.equal(plan.degree,'仅博士')
  assert.equal(plan.frequency,'手动')
  assert.equal(scopeRows(plan)[0].values[0],'70 人')
  const {plan:rate}=propose('成果应用率达到60%标绿',plans)
  assert.equal(signalFor(rate,scopeRows(rate)[1],rate.focus),'达标')
  assert.equal(signalFor(rate,scopeRows(rate)[0],rate.focus),null)
  assert.equal(colorAdvice(rate).kind,'达标')
  assert.equal(colorAdvice(propose('成果应用率不超过50%标黄',plans).plan).kind,'关注')
  for (const text of ['','薪资低于中位数','连续13个月工时预警','连续两年优秀','连续三个月日均工时18.5小时','成果应用率达到120%标绿','连续六个月日均工时达到9小时']){
    assert.ok(propose(text,plans).error)
  }
})
test('Sampling preserves scope, includes incomplete evidence and does not approve it',()=>{
  const {plan}=propose('持续高绩效',plans)
  assert.ok(pickSamples(plan).includes('张晨'))
  assert.deepEqual(pickSamples({...plan,scope:'周远航'}),['周远航'])
  assert.match(reviewAdvice(plan,scopeRows(plan)),/张晨/)
  assert.match(preflight({...plan,inputs:[]},0,1).join(' '),/字段/)
  assert.match(preflight({...plan,enabled:plan.enabled.map(()=>false)},1,1).join(' '),/停用/)
})
