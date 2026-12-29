import test from 'node:test'
import assert from 'node:assert/strict'
import {peerReviews,departmentReviews,resolveOrg} from '../src/organization-review.ts'

const peer=(label,i,n,extra={})=>({label,path:[i],count:20,groups_n:1,young:4,older:2,slots:20,available:2000,hours_n:2400,covered:20,high_n:n,sustained:n,...extra})
test('pressure and shortage are not conflated across units, and recommendations follow changing facts',()=>{
 const rows=[peer('本部',0,3),peer('飞创公司',1,0,{slots:22})]
 const list=peerReviews(rows)
 assert.match(list[0].question,/本部/)
 assert.match(list.find(v=>v.key==='seats').question,/飞创公司/)
 assert.ok(!JSON.stringify(list).includes('智能产品部'))
 assert.equal(resolveOrg('智能产品部的负荷如何？',list),undefined)
 assert.equal(resolveOrg('依据是什么？',list,list[0]).table,true)
 const updated=peerReviews([peer('本部',0,0),peer('飞创公司',1,2)])
 assert.notEqual(updated[0].question,list[0].question)
 assert.doesNotMatch(updated.map(v=>v.question).join(''),/缺编|空缺/)
})
test('company compares direct departments and excludes missing comparisons',()=>{
 const rows=[peer('智能产品部',0,1),peer('交易产品部',1,0,{available:undefined})].map(r=>({...r,path:[1,...r.path]}))
 const list=peerReviews(rows)
 assert.ok(list.every(v=>v.tier==='部门'))
 assert.equal(list[0].charts[0].rows.length,1)
 assert.equal(resolveOrg('谁的负荷最高？',list),undefined)
 assert.deepEqual(peerReviews([]),[])
})
test('department questions use current evidence without inventing staff shortages',()=>{
 const s={team:{},facts:{},run:{trend:[['2026-11',97]]},work:{due:0,met:0,upcoming:2}}
 const result=departmentReviews(s)
 assert.ok(result.length)
 assert.ok(result.every(v=>v.tier==='岗位'&&v.charts.length))
 assert.doesNotMatch(JSON.stringify(result),/智能应用岗|持续高负荷/)
})
