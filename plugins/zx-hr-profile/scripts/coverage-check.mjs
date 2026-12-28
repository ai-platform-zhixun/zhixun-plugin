// Reads one aggregate or one employee profile at a time. No local records are saved.
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import { selectedExample, exampleReading, liveReading } from '../src/executive-reading.ts'
import { cityPoint, destinations } from '../src/destinations.ts'
import { monthlyProfile } from '../src/reading-basis.ts'
import { signalsFor } from '../src/insight-signals.ts'
import { hasCoverage, scopeAnswer, sum } from '../src/scope-insights.ts'

const names = new Set()
const totals = {group:0,units:0,departments:0,employees:0,dimensions:0}
for await (const line of createInterface({input:process.stdin})) {
  const value = JSON.parse(line)
  const id=selectedExample(value)
  const x=monthlyProfile(value,id)
  const name=x.person?'当前员工':x.path.length===2?x.depts[x.path[1]].label:x.units[x.path[0]]?.label??'全集团'
  const r=id?exampleReading(id,false,x):liveReading(x,name)
  assert.ok(hasCoverage(x)&&r.coverage)
  const trips=destinations(x)
  const annual=destinations(x,true)
  assert.ok(annual.every(a=>cityPoint[a.city]&&a.visits>0&&a.days>=a.visits))
  assert.equal(trips.reduce((n,a)=>n+a.visits,0),sum(x.facts.tripPurpose??[],'人次'))
  if(trips.length){
    assert.ok(scopeAnswer(r,'本月出差目的地有哪些？').includes(trips[0].city))
    assert.ok(r.dimensions.at(-1).proof.some(p=>p.includes(trips[0].city)))
  }
  if(!x.person)assert.match(scopeAnswer(r,'统计人员状态'),/在岗率/)
  if(id==='group')assert.equal(trips.length,15)
  assert.ok(r.rotation)
  assert.equal(scopeAnswer(r,r.rotation.question),r.rotation.answer)
  if(!x.person){
    assert.equal(r.rotation.done,x.transfers)
    assert.equal(r.rotation.plan,x.org[1].快照次日至次年末计划轮岗人数)
    assert.equal(r.rotation.overlap,x.org[1].轮岗与预计退休交集)
  }else if(r.rotation.plan){
    assert.ok(r.dimensions[1].summary.includes(r.rotation.summary))
    assert.ok(r.dimensions[1].tags.includes(r.rotation.label))
  }
  assert.ok(!hasCoverage({...x,tags:[2]})&&!hasCoverage({...x,release:'unmatched'}))
  assert.deepEqual(r.dimensions.map(d=>d.name),x.person?['基本信息','关键历练','能力素质','成就信息','工作投入']:['组织结构','人员配置','组织能力','工时投入'])
  assert.ok(r.lead.length>=4)
  assert.ok(signalsFor(r,id).length<=6)
  const content=JSON.stringify([r.lead,r.tags,r.dimensions,r.coverage])
  assert.doesNotMatch(content,/NaN|undefined|本人|Infinity|比较前先核实|备份是否到位|分角色反馈未登记/)
  for (const [i,d] of r.dimensions.entries()){
    assert.ok(d.summary&&d.proof.length&&d.tags.length)
    assert.ok(signalsFor(r,id,d.tags).every(s=>s.source&&s.fact&&s.rule))
    assert.ok(r.coverage.panels[i].length>=2,'tags for '+d.name)
    totals.dimensions++
  }
  if(x.person){
    const v=r.review
    assert.equal(v.scores.length,6)
    assert.doesNotMatch(JSON.stringify(r.employee.performance.rows),/缺记录|等级待核/)
    assert.equal(v.groups[0].label,'上级')
    assert.ok(v.groups[0].original)
    assert.ok(v.groups.slice(1).every(t=>!t.original&&t.summary))
    assert.ok(!v.groups.some(t=>t.label==='协作方'))
    assert.ok(signalsFor(r,id).some(s=>s.meaning==='达标'&&s.dimension==='能力素质'))
    assert.ok(scopeAnswer(r,'360评价的主要表现').includes(v.overall+' 分'))
    assert.ok(r.dimensions[2].proof.some(line=>line.includes(v.records[0][1])))
    assert.ok(v.groups.every(group=>group.count>=3&&group.scores.every(n=>n>=0&&n<=100)))
    const task=x.person.成就信息.个人贡献[0]
    assert.ok(r.dimensions[3].summary.includes(task.事项))
    assert.ok(scopeAnswer(r,'最近承担了什么工作？').includes(task.个人贡献))
    names.add(task.事项)
    totals.employees++
  }else{
    const data=x.facts.coverage
    assert.equal(sum(data,'人数'),x.count)
    assert.equal(sum(data,'党员'),x.facts.summary[0].党员含预备)
    assert.equal(sum(data,'男')+sum(data,'女'),x.count)
    assert.ok(scopeAnswer(r,'男女构成如何？').includes('女 '+sum(data,'女')+' 人'))
    assert.ok(scopeAnswer(r,'党员多少？').includes(sum(data,'党员')+' 人'))
    assert.ok(!signalsFor(r,id).some(t=>/党员|男性|女性/.test(t.label)))
    if(x.path.length===2)totals.departments++
    else if(x.path.length)totals.units++
    else totals.group++
  }
}
assert.deepEqual(totals,{group:1,units:7,departments:81,employees:20,dimensions:456})
assert.equal(names.size,20)
console.log('PASS',JSON.stringify(totals))
