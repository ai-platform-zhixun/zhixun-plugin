import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {management,skillChecks} from '../src/knowledge/notices.mjs'
import {proposed,defaultTags} from '../src/knowledge/rules.mjs'
import {preset,facts,withOrg} from '../src/knowledge/config.mjs'

const jobs=['智能应用岗','算法工程师','产品经理','评测工程师'].map((name,i)=>{
  const grades=[[7,1,2],[3,2,1],[1,1,0],[1,0,1]][i]
  const n=grades.reduce((a,b)=>a+b)+(i===2?2:0)
  return {name,grades,n,quota:n,mg:i===2?2:0,hours:[0,0,null],absence:[0,0],skills:[]}
})
const dept={name:'智能产品部',n:22,on:21,jobs,mgPlan:[1,1],incumbents:[1,1],new:12,goals:[45,35,20],tasks:[]}
test('knowledge management opens live organization standards alongside tag rules',()=>{
 const s=readFileSync('src/AnalysisDemo.tsx','utf8')
 assert.match(s,/知识管理/)
 assert.doesNotMatch(s,/标签管理/)
 assert.match(s,/组织洞察标准/)
 assert.match(s,/标签规则/)
})
test('standards keep a single professional denominator and distinct role and team gaps',()=>{
 const c=preset(dept)
 assert.deepEqual(proposed(defaultTags).ratio,[50,30,20])
 const f=facts(dept,c)
 assert.deepEqual(f.goal,[10,6,4])
 assert.equal(f.prof,20)
 assert.equal(f.topics[0].alerts.length,2)
 assert.equal(f.topics[1].alerts.length,0)
 assert.equal(facts(dept,{...c,fresh:61}).topics[1].alerts.length,1)
 assert.equal(facts(dept,{...c,fresh:60}).topics[1].alerts.length,0)
 assert.equal(facts(dept,{...c,min:1,tolerance:10}).topics[0].alerts.length,0)
 assert.equal(facts(dept,{...c,required:[...c.required,'新岗位']}).topics[0].alerts.length,3)
 assert.equal(facts(dept,{...c,seats:[9,7,4,2]}).topics[0].alerts.length,4)
 assert.deepEqual(facts(dept,c).topics,f.topics)
})
test('manager bands and separate planned roles',()=>{
 const c=preset(dept)
 for(const [n,limit] of [[30,2],[31,3],[45,3],[46,4],[60,4],[61,5]]){
   const m=management({...dept,n},c)
   assert.equal(m.limit,limit)
   assert.equal(m.warn,false)
 }
 assert.ok(management(dept,{...c,chief:2,deputy:0}).warn)
})
test('skill thresholds retain missing registrations separately',()=>{
 const j={name:'开发',skills:['Python'],register:[['Python',1,3,0,1,1,0]]}
 const [row]=skillChecks(j,{standard:{开发:[1,2,3]}})
 assert.equal(row.warn,true)
 assert.match(row.proof,/未登记/)
})
test('changing a template keeps verified posts, JD, manager and explicit exceptions',()=>{
  const c=preset(dept)
  const standard={智能应用岗:[1,2,3]}
  const current={...c,standard,load:118,tolerance:6,chief:2,seats:[11,6,4,2]}
  const expert=withOrg(preset(dept,1),current)
  assert.equal(expert.expert,true)
  assert.deepEqual(expert.ratio,[35,35,30])
  assert.equal(expert.fresh,15)
  assert.deepEqual(expert.standard,standard)
  assert.equal(expert.load,118)
  assert.equal(expert.tolerance,6)
  assert.equal(expert.chief,2)
  assert.deepEqual(expert.seats,current.seats)
  assert.deepEqual(current.ratio,[50,30,20])
})
test('age is descriptive and workload checks keep missing attendance distinct from real zeros',()=>{
 const d={...dept,ages:[13,7,2],day:{present:null,travel:0,leave:null},jobs:jobs.map((j,i)=>({...j,hours:[2,1,i?110:111],absence:[0,100]}))}
 const c=preset(d),a=facts(d,c)
 assert.equal(a.profile.age,'年轻型组织')
 assert.equal(a.topics[4].status,'当日记录不全')
 assert.equal(a.topics[4].alerts.length,0)
 assert.equal(a.topics[3].alerts.length,1)
 const b=facts({...d,day:{present:21,leave:0,travel:0}},{...c,young:60,load:111})
 assert.equal(b.topics[4].status,'正常')
 assert.equal(b.profile.age,'未达标签条件')
 assert.equal(b.topics[1].alerts.length,a.topics[1].alerts.length)
 assert.equal(b.topics[3].alerts.length,0)
 assert.equal(facts({...d,ages:[11,10,1]},c).profile.age,'未达标签条件')
 assert.equal(facts({...d,ages:[13,0,0]},c).profile.age,'年龄资料不全')
 assert.equal(facts({...d,ages:[13,7,2]},withOrg(preset(d,1),{...c,young:60})).profile.age,'未达标签条件')
})
test('skill trial counts registrations and never reuses headcount or training totals after a change',()=>{
 const j={...jobs[0],skills:['集成'],register:[['集成',0,3,1,1,0,0]]}
 const d={...dept,jobs:[j,...jobs.slice(1)],review:{skills:[2,1,0,1,1,0]}}
 const c=preset(d),p=facts(d,c).profile
 assert.deepEqual([p.below,p.missing,p.skills[1]],[1,1,1])
 const q=facts(d,{...c,standard:{[j.name]:[2,2,2]}}).profile
 assert.deepEqual([q.below,q.missing,q.skills],[2,1,null])
 assert.equal(facts(dept,c).profile.below,null)
 assert.equal(facts(dept,c).topics[3].status,'暂无记录')
})
test('persistent individual pressure remains visible when the job average is under a trial threshold',()=>{
 const d={...dept,jobs:jobs.map((j,i)=>i?j:{...j,hours:[10,1,101]}),review:{pressure:[['智能应用岗',1]]}}
 const c={...preset(d),load:120}
 const t=facts(d,c).topics[3]
 assert.equal(t.alerts.length,1)
 assert.match(t.alerts[0].proof,/连续三个月/)
 assert.doesNotMatch(t.alerts[0].title,/平均.*超/)
 const both=facts(d,{...c,load:100}).topics[3]
 assert.equal(both.alerts.length,1)
})

test('智能应用开发按高级人员精通覆盖判断，未登记不推定能力缺失',()=>{
 const check=(total,bins)=>skillChecks({name:'智能应用岗',skills:['智能应用开发'],register:[['智能应用开发',2,total,...bins]]},{})[0]
 const gap=check(2,[0,0,2,0])
 assert.equal(gap.warn,true)
 assert.match(gap.proof,/精通/)
 assert.equal(check(2,[0,0,1,1]).warn,false)
 assert.doesNotMatch(check(2,[0,0,1,0]).proof,/无人/)
})
