import test from 'node:test'
import assert from 'node:assert/strict'
import { deriveStructure } from '../src/structure-review.ts'
import { diagnose } from '../src/org-reading.ts'
import { organizationReply } from '../src/focus-reading.ts'

function example() {
  const posts=['智能应用岗','大模型算法工程师','人工智能产品经理','人工智能评测工程师'].map((label,i)=>({
    label,levels:[[7,1,2],[3,2,1],[1,1,0],[1,0,1]][i],recent:[6,4,1,1][i],on:[9,6,4,2][i]
  }))
  const roles=posts.map((p,i)=>({label:p.label,n:[10,6,4,2][i],slots:[10,6,4,2][i],short:0,over:0,
    frozen:0,high:[3,3,1,0][i],sustained:i?0:1,verified:2,critical:true}))
  const staffing={posts,label:'智能产品部',bands:[4,4,12],activeBands:[4,4,11],reference:[20,30,50],departments:[],
    count:22,onDuty:21,managerCap:2,expected:1,planned:1,heads:1,deputies:1,leave:1}
  return {facts:{roles,ages:[13,7,2],slots:22,frozen:0,short:0,over:0,high:7,sustained:1},
    team:{staffing,last:22,year:null},work:{due:8,met:8,upcoming:0},run:{trend:[]}}
}
test('a single qualified change satisfies both ranges, distinct from hitting the target',()=>{
  const s=example(),d=deriveStructure(s)
  assert.deepEqual(d.scenario.after,[11,5,4])
  assert.equal(d.scenario.moves,1)
  assert.equal(d.scenario.toTarget,2)
  assert.equal(d.count,2)
  assert.equal(d.staffCount,0)
  assert.match(d.grades.advice,/若.*1 人.*25%/)
  assert.match(d.grades.analysis,/智能应用岗/)
  assert.doesNotMatch(d.structureOnly.analysis,/中级/)
  assert.match(d.seats.analysis,/休产假/)
  assert.match(d.staff.analysis,/12 人.*60%/)
  assert.match(diagnose(s,22).reading,/智能应用岗/)
  assert.match(organizationReply({title:'智能产品部',count:22,insights:s,sections:[]},'中级少 2 人，要招 2 人吗？',0).join(''),/25%/)
  assert.deepEqual(s,example())
  const adjusted=example()
  adjusted.team.staffing.posts[0].levels=[6,2,2]
  adjusted.team.staffing.bands=[4,5,11]
  adjusted.team.staffing.activeBands=[4,5,10]
  assert.equal(deriveStructure(adjusted).count,0)
  assert.equal(deriveStructure(adjusted).scenario,undefined)
})
test('no forced promotion or spurious staffing advice on a normal or infeasible mix',()=>{
  const s=example(),p=s.team.staffing
  p.bands=[4,5,11];p.posts[0].levels=[6,2,2]
  const d=deriveStructure(s)
  assert.equal(d.count,0)
  assert.equal(d.scenario,undefined)
  assert.ok(d.grades.analysis&&d.grades.advice)
  p.reference=[40,30,30]
  assert.equal(deriveStructure(s).scenario,undefined)
  p.reference=null
  assert.equal(deriveStructure(s).scenario,undefined)
  assert.doesNotMatch(deriveStructure(s).grades.analysis,/均在目标/)
})
test('vacancies, workload and missed delivery take precedence over a normal total',()=>{
  const s=example()
  s.facts.roles[1].short=1;s.facts.roles[1].slots++;s.facts.slots++;s.facts.short=1
  s.work.met=6
  const d=deriveStructure(s)
  assert.match(d.summary.analysis,/算法工程师/)
  assert.match(diagnose(s,22).reading,/2 项未按期/)
  assert.doesNotMatch(diagnose(s,22).reading,/均按期|全部按期|满编/)
})
test('each department uses its own target and only immediate children are named at company level',()=>{
  const s=example();s.team.staffing.label='其他部门'
  const d=deriveStructure(s)
  assert.equal(d.scenario,undefined)
  assert.doesNotMatch(d.grades.advice,/智能应用岗/)
  const child={label:'甲部',count:22,facts:{...s.facts,short:1},due:5,met:4}
  s.children=[child];s.work.met=7
  assert.equal(deriveStructure(s),undefined)
  const a=diagnose(s,22)
  assert.equal(a.reading.split('甲部').length,2)
  assert.doesNotMatch(a.reading+a.action,/应用岗|导致|造成/)
})

test('full staffing with an application grade gap prioritizes capability before headcount',()=>{
  const s=example()
  s.review={allocation:[['研发',2121,1890]],project:['跨模块代码联调',817]}
  const p={title:'智能产品部',count:22,insights:s,sections:[]}
  const {reading,action}=diagnose(s,22)
  assert.match(reading,/满编.*应用岗.*中级.*1 人.*2 人.*连续三个月高负荷/)
  assert.match(action,/任职评估.*若.*1 人.*25%.*调配.*长期.*增编/)
  for(const q of ['推广代码知识工程是否需要增编？','是否需要增编？','综合洞察']){
    const text=organizationReply(p,q,0).join('')
    assert.ok(text.includes(reading)&&text.includes(action),q)
    assert.doesNotMatch(text,/试接|联调|支援人天|试做|接续|排期|按期交付|推广范围/)
  }
  s.work.met=7
  assert.match(diagnose(s,22).reading,/未按期/)
  s.work.met=8
  s.team.staffing.reference=null
  assert.doesNotMatch(diagnose(s,22).action,/25%|达标/)
  s.facts.roles[0].sustained=0
  assert.doesNotMatch(diagnose(s,22).reading,/连续三个月/)
})

test('能力按登记水平判断，区分高级职级与精通技能，缺失记录不推断能力不足',async()=>{
  const {skillRows,skillDecision}=await import('../src/review-evidence.ts')
  const s=example(),job=s.team.staffing.posts[0]
  for(const [bins,warn] of [[[0,1,1,0],true],[[0,0,1,1],false],[[0,1,0,0],false]]){
    job.register=[['智能应用开发',2,2,...bins]]
    const item=skillRows(s)[0]
    assert.equal(item.advancedGap,warn)
    const result=skillDecision(item)
    assert.equal(!!result.title?.includes('缺少高级能力'),warn)
    if(warn)assert.match(result.advice,/核心骨干/)
  }
  job.register=[['模型评测',1,2,0,2,0,0]]
  const r=skillDecision(skillRows(s)[0])
  assert.match(r.title,/模型评测能力仍不完善/)
  assert.doesNotMatch(r.analysis,/优先验证|建议|核对/)
})
