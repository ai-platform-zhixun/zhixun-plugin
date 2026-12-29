import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gradeSignal,matchSkills,workSignal,comparison,topicOrder} from '../src/employee-cards.ts'
test('图表与导航保留持久维度编号，三年波动与回落分开',()=>{
  assert.deepEqual(topicOrder,[0,1,2,5,6,3,4,7])
  assert.equal(gradeSignal([2,1,2]),'绩效起伏')
  assert.equal(gradeSignal([2,1,0]),'绩效回落')
  assert.equal(gradeSignal([0,1,2]),'绩效提升')
  assert.equal(gradeSignal([0,0,0]),'持续高绩效')
  assert.equal(gradeSignal([-1,0,0]),'')
  assert.equal(gradeSignal([0,-1,1]),'')
})
test('匹配覆盖同岗位族必需项，去重且不据优先项推断胜任',()=>{
  const catalog=[['开发','技术岗','Python','必需'],['开发','技术岗','SQL','优先'],['运营','技术岗','文案','必需']]
  const match=skills=>matchSkills(catalog,'开发','技术岗',skills)
  assert.deepEqual(match(['SQL','SQL']).missing,['Python'])
  assert.equal(match(['Python']).matched,1)
  assert.equal(match(['Python','SQL']).extra,1)
  assert.equal(matchSkills([],'开发','技术岗',[]).required,0)
})
test('饱和度环比按相邻自然月，缺月不判连续；缺少同口径样本不落名次',()=>{
  const row=(month,rate)=>({month:'2026-'+month,rate})
  assert.equal(workSignal([row('09',106),row('10',106.5),row('11',108.9)]).delta,2.4)
  assert.equal(workSignal([row('08',106),row('10',106.5),row('11',108.9)]).high,false)
  assert.equal(workSignal([row('09',106),row('11',108.9)]).delta,null)
  assert.equal(comparison({position:1,count:4}),null)
  assert.equal(comparison({position:6,count:5}),null)
  assert.equal(comparison({position:2,count:20}),'第 2 / 20 名')
})
