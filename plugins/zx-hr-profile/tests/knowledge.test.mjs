import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {management,skillChecks} from '../src/knowledge/notices.mjs'
import {proposed,defaultTags} from '../src/knowledge/rules.mjs'
import {preset,facts,withOrg} from '../src/knowledge/config.mjs'

const jobs=['应用工程师','算法工程师','产品经理','评测工程师'].map((name,i)=>{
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
 assert.equal(f.topics[0].alerts.length,0)
 assert.equal(f.topics[1].alerts.length,2)
 assert.equal(facts(dept,{...c,fresh:61}).topics[1].alerts.length,3)
 assert.equal(facts(dept,{...c,fresh:60}).topics[1].alerts.length,2)
 assert.equal(facts(dept,{...c,min:1,tolerance:10}).topics[1].alerts.length,0)
 assert.equal(facts(dept,{...c,required:[...c.required,'新岗位']}).topics[0].alerts.length,1)
 assert.equal(facts(dept,{...c,seats:[9,7,4,2]}).topics[0].alerts.length,2)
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
  const standard={应用工程师:[1,2,3]}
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
