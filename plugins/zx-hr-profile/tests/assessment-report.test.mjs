import test from 'node:test'
import assert from 'node:assert/strict'
import {assessment,axisNames,motiveNames,topMotives} from '../src/assessment-report.ts'
import {behaviorLabel,healthTopic,workFindings} from '../src/assessment-language.ts'

test('心理健康始终单列，分值和原始分档均不把健康量表项变成优势或不足',()=>{
  const {raw}=sample()
  const health=raw.points.slice(14)
  assert.deepEqual(health.map(p=>healthTopic(p.name)),['人际信任','情绪状态','压力反应'])
  for(const grade of ['待发展','中等','优势']){
    health.forEach(p=>{p.grade=grade;p.application='原始释义'})
    for(const group of ['优势','待发展']){
      assert.deepEqual(workFindings(raw.points,group).map(p=>p.name),group==='优势'?['责任感']:[])
    }
  }
})

test('工作能力及十项个性特质按报告分档表达行为，不把同一名称放在相反方向',()=>{
  for(const name of axisNames.slice(0,14)){
    const high=behaviorLabel(name,'优势'),low=behaviorLabel(name,'待发展')
    assert.ok(high&&low&&high!==low&&name!==low&&name!==high,name)
    assert.equal(behaviorLabel(name,'中等'),undefined)
  }
  assert.equal(behaviorLabel('积极主动','待发展'),'常等明确安排')
  assert.equal(behaviorLabel('严谨细致','待发展'),'有时遗漏细节')
  for(const name of axisNames.slice(14))assert.equal(behaviorLabel(name,'优势'),undefined)
})

function sample(){
  const points=axisNames.map((name,i)=>({name,score:i===4?8:5,grade:i===4?'优势':'中等',description:'分项解读',application:i===4?'岗位选择':''}))
  const values=motiveNames.map((name,i)=>({name,score:[77,73,73,62,55,41][i],detail:'完整评价',brief:'偏好说明',actions:['行动一','行动二']}))
  const raw={number:'T001',project:'岗位测评',day:'2026-11-05',overall:5.45,stars:3,answered:177,total:177,seconds:1700,limit:3480,points,values}
  const traits={day:raw.day,axes:points.slice(4,14).map(p=>({name:p.name,value:p.score,tag:p.grade}))}
  const scores={overall:raw.overall,aptitude:points.slice(0,4).map(p=>p.score),values:values.map(p=>p.score)}
  return {raw,traits,scores}
}
test('完整报告保留十七项解释、岗位建议、六项动力及并列顺序',()=>{
  const {raw,traits,scores}=sample()
  const result=assessment(raw,traits,scores)
  assert.ok(result)
  assert.equal(result.points.length,17)
  assert.equal(result.points[4].application,'岗位选择')
  assert.deepEqual(topMotives(result).map(m=>m.name),['学习成长','人际和谐','条件待遇'])
  assert.equal(result.values.length,6)
})
test('不将另一日期、评级、量表或不完整报告与当前员工拼接',()=>{
  const {raw,traits,scores}=sample()
  for(const value of [null,{}, {...raw,day:'2026-10-14'}, {...raw,overall:2.1}, {...raw,stars:0},
    {...raw,points:raw.points.slice(0,14)}, {...raw,values:[null]}, {...raw,seconds:-1},
    {...raw,points:raw.points.map(p=>({...p,description:''}))},
    {...raw,values:raw.values.map(v=>({...v,actions:[]}))}]){
    assert.equal(assessment(value,traits,scores),undefined)
  }
  assert.equal(assessment(raw,{...traits,axes:traits.axes.toReversed()},scores),undefined)
  assert.equal(assessment(raw,traits,{...scores,aptitude:[3,4,4,4]}),undefined)
  assert.equal(assessment(raw,traits,{...scores,values:[1]}),undefined)
})
