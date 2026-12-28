import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, organizationReply } from '../src/focus-reading.ts'

const role=(label,n,slots,fresh)=>({label,n,slots,fresh,frozen:0,short:Math.max(0,slots-n),over:Math.max(0,n-slots)})
const roles=[role('产品',3,3,0),role('应用',10,10,6),role('算法',5,5,3),role('评测',2,2,1)]
const plan=[['产品',3,5,2,5],['应用',10,20,10,25],['算法',5,5,0,10],['评测',2,10,8,10]]
function input(rows=roles,annual=plan){
  const count=rows.reduce((n,r)=>n+r.n,0)
  const facts={roles:rows,jobs:rows.length,ages:[12,6,2],men:11,women:9,party:8}
  for(const key of ['slots','fresh','short','over','frozen']) facts[key]=rows.reduce((n,r)=>n+r[key],0)
  return {title:'示例',count,sections:[{title:'组织结构',tables:[]},{title:'人员配置',tables:[{
    title:'年度规划',columns:['岗位','2026年','2027年','目标增量','2028年'],rows:annual.map(values=>({values}))}]}],
    insights:{facts,team:{outside:5}}}
}
test('a future target is separate from an approved current vacancy',()=>{
  const p=input()
  const a=assess(p,2027)
  assert.deepEqual(a.years,[2026,2027,2028])
  assert.equal(a.target,40)
  assert.equal(a.balance,0)
  assert.match(a.structure.judgment,/评测/)
  assert.match(a.structure.evidence,/2 人.*10 人/)
  assert.match(a.people.evidence,/6 人/)
  assert.equal(assess(p,2028).target,50)
  assert.equal(assess(p,2026).target,20)
  assert.match(organizationReply(p,'2028 年规划多少人？',0).join(''),/50 人/)
  assert.doesNotMatch(organizationReply(p,'编制合理吗',0).join(''),/缺编 20/)
})
test('balanced total may hide a role mismatch without any planning table',()=>{
  const a=assess(input([role('功能',10,9,0),role('非功能',4,5,0)],[]))
  assert.equal(a.balance,0)
  assert.equal(a.target,null)
  assert.match(a.structure.judgment,/错配/)
  assert.match(a.structure.evidence,/非功能.*1 人/)
  assert.doesNotMatch(a.structure.evidence,/2027/)
})
test('a missing planned role takes priority and a sparse cohort stays private',()=>{
  const p=input(roles.slice(0,3))
  assert.match(assess(p).structure.judgment,/评测/)
  p.insights.facts.party=2
  assert.equal(assess(p).groups.some(g=>g.label==='党员分布'),false)
  assert.doesNotMatch(organizationReply(p,'党员分布',0).join(''),/2 人/)
  p.insights.facts.ages=[2,7,8]
  assert.match(assess(p).groups.find(g=>g.label==='年龄').judgment,/45 岁/)
})
test('empty organization has no artificial denominator or planned posts',()=>{
  const p=input([],[])
  const a=assess(p)
  assert.equal(a.groups.length,0)
  assert.equal(a.target,null)
  assert.doesNotMatch(JSON.stringify(a),/NaN|Infinity|100%/)
})
