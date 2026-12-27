import test from 'node:test'
import assert from 'node:assert/strict'
import {review360, summarizeReview} from '../src/review360.ts'
import {scopeRelease} from '../src/scope-insights.ts'
import {signalFor} from '../src/insight-signals.ts'

test('360评价逐项按人数加权，隐藏不足三人的组，分歧与高分各有解释',()=>{
  const groups=[{label:'上级',count:3,scores:[94,84,76,90,89,86]},{label:'同级',count:6,scores:[91,84,76,78,89,86]}]
  const result=summarizeReview([...groups,{label:'学员',count:2,scores:[100,100,100,100,100,100]}],'本轮')
  assert.equal(result.count,9)
  assert.deepEqual(result.scores,[92,84,76,82,89,86])
  assert.equal(result.gap,12)
  assert.equal(result.signals[0].meaning,'达标')
  assert.ok(result.signals.some(v=>v.meaning==='关注'))
  assert.equal(summarizeReview(groups.slice(0,1),'本轮').gap,0)
  assert.equal(summarizeReview([{...groups[0],scores:[101]}],'本轮'),undefined)
  assert.equal(summarizeReview([],'本轮'),undefined)
})
test('合成评分只用于完整固定批次，换学历或绩效不能改变评价结果',()=>{
  const x={person:{基本信息:{工号:'sample',司龄整月:42},能力素质:{}},release:scopeRelease,tags:[]}
  const a=review360(x)
  assert.equal(a.scores.length,6)
  x.person.基本信息.最高学历='博士'
  x.person.成就信息={考核:'优秀'}
  assert.deepEqual(review360(x),a)
  assert.equal(review360({...x,tags:[1]}),undefined)
  assert.equal(review360({...x,release:'other'}),undefined)
  assert.equal(review360({...x,person:null}),undefined)
  const r={name:'员工',review:a,dimensions:[{name:'360评价',tags:a.signals.map(s=>s.label)}]}
  for(const s of a.signals)assert.equal(signalFor(r,undefined,s.label).meaning,s.meaning)
})
