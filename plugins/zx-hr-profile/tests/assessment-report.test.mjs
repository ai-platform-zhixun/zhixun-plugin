import test from 'node:test'
import assert from 'node:assert/strict'
import {assessment,axisNames,motiveNames,topMotives} from '../src/assessment-report.ts'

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
