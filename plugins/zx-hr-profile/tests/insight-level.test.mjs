import assert from 'node:assert/strict'
import test from 'node:test'
import {diagnose} from '../src/org-reading.ts'
import {organizationReply} from '../src/focus-reading.ts'
const role=(label,n,slots,high=0)=>({label,n,slots,short:Math.max(0,slots-n),over:Math.max(0,n-slots),high,verified:n,critical:true,fresh:0,young:1,senior:0,sustained:0,frequent:0})
const profile=(roles,children)=>{
  const count=roles.reduce((a,r)=>a+r.n,0)
  const facts={roles,slots:count,short:0,over:0,high:0,frozen:0,conflicts:2,ages:[4,12,4],fresh:0,men:10,women:10}
  for(const k of ['short','over','high'])facts[k]=roles.reduce((sum,r)=>sum+r[k],0)
  return {count,sections:[{title:'组织结构',tables:[]},{title:'人员配置',tables:[]}],insights:{facts,children,team:{last:count,year:count},run:{trend:[]},work:{due:8,met:8,upcoming:2,gap:1,owner:'个人姓名'}}}
}
test('balanced totals do not hide simultaneous role deficits and surpluses',()=>{
  const p=profile([role('功能测试工程师',10,9),role('非功能测试工程师',4,5)])
  const a=diagnose(p.insights,p.count)
  assert.match(a.teamNote,/非功能测试.*缺编 1 人.*功能测试.*超编 1 人/)
  assert.doesNotMatch(a.reading+a.teamNote+a.workNote+a.action,/排期|经办|个人姓名|时间重叠|满编/)
  assert.match(organizationReply(p,'哪些岗位缺编或超编？',0).join(''),/缺编 1 人.*超编 1 人/)
})
test('a legacy application matrix and headcounts cannot establish review duties',()=>{
  const roles=[role('人工智能应用工程师',13,13,4),role('大模型算法工程师',5,5,3),role('人工智能评测工程师',2,2)]
  const p=profile(roles)
  p.sections[0].tables.push({title:'应用分工',columns:['年度应用','主责岗位','复核岗位'],rows: [2,2,2,1,1].map((i,j)=>({values:['任务'+j,roles[0].label,roles[i].label]}))})
  p.insights.work.direction='代码生成双系统试点'
  roles[0].sustained=1
  const a=diagnose(p.insights,20)
  assert.equal(a.teamNote,'3 类岗位均满编')
  assert.match(a.highNote,/算法岗.*3.*5.*60%/)
  assert.match(a.workNote,/代码生成双系统试点/)
  assert.match(a.reading,/8 项.*按期.*算法岗.*25 个百分点/)
  assert.match(a.action,/算法岗/)
  assert.doesNotMatch(a.reading+a.action,/排期|经办|缺编|个人姓名/)
  assert.doesNotMatch(a.teamNote+a.workNote+a.action+a.reading,/复核|评测岗/)
  assert.match(organizationReply(p,'重点工作由哪些岗位复核？',0).join(''),/无法确认/)
  assert.doesNotMatch(organizationReply(p,'综合洞察',0).join(''),/复核|评测岗/)
})
test('a parent points to its own immediate children only',()=>{
  const child=(label,short,over,high,met)=>({label,count:20,met,due:5,upcoming:4,facts:{short,over,high,ages:[5,12,3],critical:short,sustained:0,frequent:0}})
  const p=profile([role('不应越级的岗位',40,40)], [child('甲公司',2,1,2,5),child('乙公司',0,0,8,4)])
  const a=diagnose(p.insights,40)
  assert.match(a.teamNote,/甲公司.*缺编 2 人.*超编 1 人/)
  assert.match(a.highNote,/乙公司/)
  assert.match(a.workNote,/乙公司.*1 项/)
  assert.doesNotMatch(a.reading+a.action+a.teamNote,/不应越级|排期|经办|个人姓名/)
})
test('missing role evidence cannot create a recommendation to recruit',()=>{
  const p=profile([])
  const a=diagnose(p.insights,0)
  assert.doesNotMatch(a.teamNote+a.action+a.reading,/满编|补员|增编|招聘|NaN|Infinity/)
})

test('two independent signals stay visible, including green and green',()=>{
  const p=profile([role('应用工程师',10,10),role('算法工程师',10,10)])
  const s=p.insights
  s.team.hires=2;s.team.exits=2;s.team.transfers=0
  const a=diagnose(s,20)
  assert.equal(a.roleConcern,false)
  assert.equal(a.config.alert,false)
  assert.match(a.teamNote,/2 类岗位均满编/)
  assert.match(a.config.text,/年龄/)
  assert.match(a.flow,/入职 2.*离职 2/)
  assert.equal(a.change,0)
  s.team.ladder=[{label:'应用工程师',count:10,levels:[0,0,4,0,6]},{label:'算法工程师',count:10,levels:[0,0,4,3,3]}]
  s.team.levels=[0,0,8,3,9]
  const b=diagnose(s,20)
  assert.equal(b.roleConcern,false)
  assert.equal(b.config.alert,true)
  assert.match(b.config.text,/应用岗.*中级/)
  assert.equal(b.config.topic,'职级')
  assert.match(organizationReply(p,'人员配置是否合理？',0).join(''),/应用.*中级/)
})
test('unoccupied active roles come first while freezes and part vacancies differ',()=>{
  const p=profile([role('风控工程师',0,1),role('研发工程师',12,14),role('开发工程师',8,8)])
  const s=p.insights
  s.facts.slots=23
  const a=diagnose(s,20)
  assert.match(a.teamNote,/风控岗.*无人/)
  assert.equal(a.roleConcern,true)
  assert.equal(a.config.alert,false)
  const r=s.facts.roles[0]
  r.frozen=1;r.short=0;s.facts.frozen=1;s.facts.short=2
  s.facts.roles[1].young=0;s.facts.roles[1].senior=6
  const b=diagnose(s,20)
  assert.match(b.teamNote,/研发岗缺编 2 人/)
  assert.doesNotMatch(b.teamNote,/无人|风控/)
  assert.equal(b.config.alert,false)
  assert.equal(b.config.topic,'年龄')
  assert.match(b.config.text,/研发岗.*35 岁以下/)
})
test('an active parent only diagnoses its own units, incomplete evidence stays pending',()=>{
  const p=profile([role('越级岗',20,20)],[{label:'业务部',count:20,facts:{ages:[1,7,12],short:0,over:0,high:0},due:0,met:0}])
  const s=p.insights
  s.team.ladder=[{label:'隐藏岗位',count:20,levels:[0,0,5,0,15]}]
  s.team.levels=[0,0,5,0,15]
  const a=diagnose(s,20)
  assert.equal(a.config.alert,false)
  assert.match(a.config.text,/业务部.*45 岁/)
  assert.doesNotMatch(a.config.text,/隐藏|越级/)
  const empty=diagnose(profile([]).insights,0)
  assert.equal(empty.config.alert,true)
  assert.doesNotMatch(empty.config.text,/正常|均有|齐全/)
})
