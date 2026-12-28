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
test('grade totals cover one current post per employee and keep the middle band visible',()=>{
  const p=input()
  p.insights.team.levels=[1,2,7,5,5]
  p.insights.team.ladder=[{label:'评测',count:2,levels:[0,0,1,0,1]}]
  const g=assess(p).groups[0]
  assert.equal(g.label,'职级')
  assert.deepEqual(g.values,[['部门管理',1],['专家',2],['高级',7],['中级',5],['初级',5]])
  assert.match(g.judgment,/评测.*中级/)
  assert.match(organizationReply(p,'各职级人数',2).join(''),/中级 5 人/)
  assert.match(organizationReply(p,'评测有多少高级人员',2).join(''),/高级 1 人/)
  p.insights.team.levels[0]=0
  assert.ok(!assess(p).groups.some(r=>r.label==='职级'))
})
test('annual work uses the named department and remains separate from hiring plans',()=>{
  const p=input()
  p.insights.work={annual:[{label:'技术平台部',current:'云平台建设与上线',next:'业务系统上云'},
    {label:'质控部',current:'质量效能提升',next:'研发质量度量与缺陷预防'}]}
  const reply=q=>organizationReply(p,q,0).join('')
  assert.match(reply('技术平台部2027年重点工作'),/业务系统上云/)
  assert.doesNotMatch(reply('技术平台部2027年重点工作'),/质量效能|招聘|规划.*人/)
  assert.match(reply('技术平台部2026年重点工作'),/云平台建设与上线/)
  assert.doesNotMatch(reply('2028年重点工作'),/业务系统上云|50 人/)
  assert.match(reply('2028 年规划多少人？'),/50 人/)
})
test('approved changes, hires and leave stay separate from the action plan',()=>{
  const p=input([role('产品',4,4,1),role('应用',10,10,6),role('算法',6,6,4),role('评测',2,2,1)])
  p.insights.team.capacity={original:20,increase:2,hires:2,leave:1,available:21,
    roles:[{label:'产品经理',hires:1},{label:'应用工程师',count:10,leave:1,available:9},{label:'大模型算法工程师',hires:1}]}
  const a=assess(p)
  assert.equal(a.balance,0)
  assert.match(a.structure.evidence,/18 人/)
  assert.match(a.structure.action,/算法.*6 人.*5 人/)
  assert.match(assess(p,2026).structure.judgment,/增编 2 人/)
  assert.match(organizationReply(p,'目前有几人休产假',0).join(''),/产假 1 人.*21 人/)
  assert.match(organizationReply(p,'本月入职',2).join(''),/产品经理.*1 人.*算法工程师.*1 人/)
})
test('empty organization has no artificial denominator or planned posts',()=>{
  const p=input([],[])
  const a=assess(p)
  assert.equal(a.groups.length,0)
  assert.equal(a.target,null)
  assert.doesNotMatch(JSON.stringify(a),/NaN|Infinity|100%/)
})
