import test from 'node:test'
import assert from 'node:assert/strict'
import {preset,validateBinding,requestFor,toDraft,valueText,initialSystems,project,sourceDraft,sourcePreset,buildSource,exampleFor} from '../src/tag-mcp.ts'
import {catalogPlans,scopeRows,promptFor,blockers} from '../src/demo-rules.ts'
import {executeNow} from '../src/demo-queue.ts'
import {entries} from '../src/demo-results.ts'
const base=catalogPlans()[1]
test('A single managed system projects two independent tag snapshots by subject, scope and field',()=>{
  const [travel,finance]=initialSystems()
  const org=project(travel,'组织',subjects,['travel_days'])
  const staff=project(travel,'员工',scopeRows(catalogPlans()[0]).map(s=>s.subject),['trips'])
  assert.equal(org.sourceId,staff.sourceId)
  assert.deepEqual(org.fields.map(f=>f.key),['travel_days'])
  assert.ok(staff.rows.length&&staff.rows.every(row=>row.code.startsWith('staff-')))
  assert.match(staff.fields[0].meaning,/出差/)
  assert.throws(()=>project(travel,'组织',[subjects[0]],['travel_days']),/有效值/)
  assert.equal(finance.bindings.length,2)
  const edited=sourceDraft(travel)
  edited.fields[0].meaning='按已审批单据汇总'
  const next=buildSource(edited,travel.id,2)
  assert.notEqual(next.bindings[0].fields[0].meaning,staff.fields[0].meaning)
  assert.equal(staff.revision,1)
  assert.equal(project(next,'组织',subjects,['trips']).revision,2)
  assert.throws(()=>project(next,'组织',subjects,['unknown']))
})
test('Custom system stores only selected values, and refuses missing semantics and wrong audience',()=>{
  const d={...sourcePreset('custom','组织'),name:'采购系统',endpoint:'https://order.example/mcp',tool:'get_orders'}
  d.fields[0].meaning='已登记订单数'
  d.response=d.response.replace('"count": 1','"count": 5, "private": "sensitive"')
  const source=buildSource(d,'custom-1',1)
  assert.doesNotMatch(JSON.stringify(source),/sensitive/)
  const custom={...d,month:'2026-12',fields:[{...d.fields[0],key:'orders'}],selected:['orders']}
  const result=buildSource({...custom,response:exampleFor(custom)},'p',1)
  assert.equal(result.bindings[0].fields[0].key,'orders')
  assert.throws(()=>project(source,'员工',subjects,['count']))
  assert.match(sourceDraft(source).response,/"count": 5/)
  assert.throws(()=>buildSource({...d,fields:[{...d.fields[0],meaning:' '}]},'custom-1',2),/语义/)
})

const subjects=scopeRows(base).map(s=>s.subject)
const draft=preset('travel','组织')
const check=(p=draft)=>validateBinding(p,'组织',subjects)
test('Reopening the built-in example keeps optional fields available without mixing pasted data',()=>{
  const edit=toDraft(check(),'组织')
  const both=check({...edit,selected:['trips','travel_days']})
  assert.match(valueText(both,subjects[0]),/未提供/)
  const user=check({...draft,response:draft.response.replace('287','17')})
  assert.ok(!toDraft(user,'组织').response.includes('travel_days'))
  assert.match(valueText(user,subjects[0]),/17人次/)
})
test('Employee rows require the employee key and custom fields must be numeric',()=>{
  const d={...preset('custom','员工'),name:'采购系统',endpoint:'https://purchase.example/mcp',tool:'get_orders'}
  const names=scopeRows(catalogPlans()[0]).map(s=>s.subject)
  const result=validateBinding(d,'员工',names)
  assert.equal(result.key,'employee_no')
  assert.ok(result.rows.every(row=>row.code.startsWith('staff-')))
  assert.throws(()=>validateBinding({...d,response:d.response.replaceAll('"count": 1','"count": "1"')},'员工',names),/数值/)
})
test('Read-only MCP field selection projects only requested values for the scoped month',()=>{
  const link=check()
  assert.deepEqual(link.fields.map(f=>f.key),['trips'])
  assert.equal(link.rows[0].values[0],287)
  assert.equal(requestFor(link,link.rows[0].code).method,'tools/call')
  assert.ok(!JSON.stringify(link).includes('travel_days'))
  assert.throws(()=>validateBinding(draft,'员工',subjects))
  for(const patch of [{endpoint:'http://a.example/mcp'},{endpoint:'https://a.example/mcp?token=secret'},
    {endpoint:'https://user:pass@a.example/mcp'},{tool:'delete_all'},{tool:''},{selected:[]},{month:'2026-10'},
    {response:'{}'},{response:'bad'},{response:'{"error":{"message":"failed"}}'}]){
    assert.throws(()=>check({...draft,...patch}))
  }
  const data=JSON.parse(draft.response)
  const rows=data.result.structuredContent.rows
  rows.push(rows[0])
  assert.throws(()=>check({...draft,response:JSON.stringify(data)}),/重复/)
  rows.pop()
  rows[0].trips='not a number'
  assert.throws(()=>check({...draft,response:JSON.stringify(data)}))
})
test('Two bindings remain supplementary through verification, publishing and traceability',()=>{
  const travel=check()
  const finance=check(preset('finance','组织'))
  const plan={...base,mcp:[travel,finance]}
  assert.match(promptFor(plan),/差旅系统.*财务系统/s)
  assert.doesNotMatch(promptFor(plan),/https:/)
  const rows=scopeRows(plan)
  assert.deepEqual(rows.map(s=>s.values),scopeRows(base).map(s=>s.values))
  const job=executeNow(plan,85,[plan,...catalogPlans().filter(p=>p.id!==base.id||p.focus!==base.focus)],900)
  const e=entries([job]).find(v=>v.row.subject==='全集团')
  assert.match(e.proofs[1].evidence,/差旅系统.*287.*财务系统/s)
  assert.ok(blockers(plan,catalogPlans()))
  const incomplete={...plan,mcp:[{...travel,rows:travel.rows.slice(0,1)}]}
  assert.match(scopeRows(incomplete)[1].evidence[1],/未匹配/)
  assert.doesNotMatch(scopeRows(base)[0].evidence[1],/MCP/)
})
