import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles}=await build({entryPoints:['src/work-priorities.ts'],platform:'node',format:'esm',bundle:true,write:false})
const {initialPlan,workSummary,workFinding,scopeKey,validatePlan,splitSkills}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const names=['新增算力','算力扩容','模型部署','专项训练','统一人工智能平台','个人工作助手','语料库与知识库','代码知识工程','代码生成','质量监督','智能会议','智能人力','智能监查']
const work={period:'2026年',initiatives:names.map((label,i)=>({label,current:label+'年度目标',kind:i<8?'基础':'应用'}))}
const seed=()=>initialPlan('飞创公司','智能产品部',work)
test('工作关系限定公司、部门和年度，事项取自当前清单，不捏造近期目标',()=>{
  const plan=seed()
  assert.equal(validatePlan(plan),'')
  const r=workSummary(plan,[])
  assert.deepEqual([r.groups.length,r.rows.length,r.applications],[5,13,5])
  assert.equal(r.rows.find(x=>x.name==='智能人力').target,'智能人力年度目标')
  assert.equal(initialPlan('其他公司','智能产品部',work).some(g=>g.goal.includes('智能体')),false)
  assert.equal(initialPlan('飞创公司','智能产品部',{...work,period:'2027年'}).flatMap(g=>g.items).some(x=>x.skills.length),false)
  assert.notEqual(scopeKey('甲','乙','2026'),scopeKey('甲','乙','2027'))
  assert.equal(workSummary([],[]).rows.length,0)
  assert.equal(workSummary([{...plan[0],items:[]}],[]).unlinked,1)
})
test('合并方向和事项的技能要求，按事项去重，区分自评差异与缺少记录',()=>{
  const plan=seed()
  const gap={name:'模型评测',job:'算法岗',total:6,below:3,missing:0,met:3}
  const a=workSummary(plan,[gap])
  assert.equal(a.priority?.name,'模型评测')
  assert.ok(a.priority.tasks.includes('专项训练'))
  assert.ok(a.priority.tasks.includes('智能监查'))
  assert.match(a.advice,/专业评定/)
  assert.doesNotMatch(a.analysis,/不胜任|不能胜任|后备|延期/)
  const b=workSummary(plan,[])
  assert.ok(!b.priority)
  assert.ok(b.unmatched.length)
  assert.deepEqual(splitSkills('模型评测、模型评测, 应用集成'),['模型评测','应用集成'])
  const group=plan[0]
  group.skills=['模型评测']
  group.items[0].skills=['模型评测']
  assert.deepEqual(workSummary([group],[]).rows[0].skills,['模型评测'])
  group.items.push(group.items[0])
  assert.match(validatePlan(plan),/重复/)
})

test('同一技能跨方向时解释业务影响和用人取舍，数量留在依据，随方案收窄判断',()=>{
  const plan=seed()
  const skill={name:'模型评测',job:'算法工程师',total:6,below:3,missing:0,met:3}
  const r=workSummary(plan,[skill])
  assert.match(r.analysis,/专项训练.*智能监查.*上线/)
  assert.match(r.advice,/专业评定.*调配.*培养/)
  assert.doesNotMatch(r.analysis,/\d+ 人|\d+ 项|已造成|无法胜任|缺编/)
  assert.match(r.basis,/4 项工作.*3 人自评/)
  const local=workSummary([{...plan[1],items:[plan[1].items[0]]}],[skill])
  assert.doesNotMatch(local.analysis,/智能监查|专项训练|跨方向/)
  assert.match(local.analysis,/模型部署/)
  assert.notEqual(r.advice,local.advice)
  assert.equal('signal' in r,false)
  const full=workSummary([{...plan[1],items:plan[1].items.map(x=>({...x,skills:['模型评测']}))}],[{...skill,below:0,met:6}])
  assert.match(full.analysis,/沿用|维持/)
  assert.match(full.advice,/再/)
})
test('未登记、未匹配与无近期工作各有不同管理建议，不推断人员不足',()=>{
  const item={name:'智能监查',target:'监查试点',skills:['模型评测']}
  const group={name:'业务应用',kind:'应用',goal:'提升效能',skills:[],items:[item]}
  const ref={name:'模型评测',job:'算法岗',total:3,below:0,missing:1,met:2}
  const noRecord=workSummary([group],[])
  assert.match(noRecord.analysis,/岗位.*招聘|招聘.*岗位/)
  assert.match(noRecord.basis,/同名记录/)
  const incomplete=workSummary([group],[ref])
  assert.match(incomplete.advice,/登记/)
  const noSkill=workSummary([{...group,items:[{...item,skills:[]}]}],[])
  assert.match(noSkill.analysis,/智能监查.*岗位/)
  const future=workSummary([{...group,items:[]}],[])
  assert.match(future.advice,/本期|后续/)
  assert.equal(workSummary([],[]).analysis,'')
})

test('首页只给一项判断，按时有条件通过与真正逾期分开处理',()=>{
  const plan=workSummary(seed(),[{name:'模型评测',job:'算法工程师',total:6,below:3,missing:0,met:3}])
  const base={due:8,met:8,conditions:[]}
  const focus=workFinding(plan,base,0)
  assert.match(focus.analysis,/专项训练.*智能监查.*上线.*半数/)
  assert.doesNotMatch(focus.analysis,/智能人力|代码生成/)
  const conditional=workFinding(plan,{...base,met:7,conditions:['接口验收']},0)
  assert.match(conditional.analysis,/按时.*条件/)
  assert.doesNotMatch(conditional.analysis,/未按期|延期/)
  assert.match(workFinding(plan,{...base,met:6,conditions:['接口验收']},0).analysis,/未按期/)
  assert.match(workFinding(undefined,base,2).analysis,/高负荷/)
  assert.match(workFinding(undefined,{due:0,met:0},0).analysis,/没有到期/)
})
