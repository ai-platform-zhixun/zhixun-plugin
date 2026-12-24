import test from 'node:test'
import assert from 'node:assert/strict'
import {officeSkills,validateCatalog,wordPacks} from '../src/office-skills.ts'
import {discoverOffice,routeOffice} from '../src/office-route.ts'
import {boundProfile,profiles} from '../src/office-policy.ts'
import {blankSheetStarters,dataSheetStarters,selectionStarters} from '../src/sheet-tasks.ts'
import {OfficeRun,readOnlyRequest,missingInsert} from '../src/office-run.ts'
import {OfficeSkillAccess} from '../src/skill-access.ts'
import {bindWordTemplates,currentTemplate} from '../src/skill-request.ts'
import {wordProfile} from '../src/word-profile.ts'
import {prefix} from '../src/skills/committee-minutes/scripts/check.ts'

const abort=new AbortController()
const packs=wordPacks({})
const names=profiles.map(p=>p.name)
const tools=(...names)=>names.map(name=>({name}))
const deps={kind:'docs',rules:'',valid:async()=>true}
const call=(name,id='1')=>({name,id})
const change=async()=>({mutated:true})
const noWrite=()=>assert.fail('unexpected call to the editor')

test('every built-in has an ID and direct, automatic and legacy callers cannot name a template',async()=>{
  validateCatalog()
  const registry={list:async()=>names.map(name=>({name,description:'冲突',invocation:{modelInvocable:true,userInvocable:true}})),get:noWrite}
  for(const kind of ['docs','sheets','slides']){
    const entries=await officeSkills({},registry,kind)
    assert.ok(entries.entries.every(e=>!names.includes(e.name)))
    assert.equal(JSON.stringify(entries).includes('42 磅'),false)
    for(const name of names)await assert.rejects(officeSkills({},registry,kind,name))
    const input={kind,query:'写会议纪要',template:'committee-minutes',hidden:[],select:names}
    assert.deepEqual(await discoverOffice({},registry,input,abort.signal),[])
    const config={skills:{[kind]:{bundled:names,automaticShared:names}}}
    assert.deepEqual(await routeOffice({},config,registry,input,abort.signal),[])
  }
})
test('version, editor context and administrative enablement are jointly required',async()=>{
  const catalog=await officeSkills({},undefined,'docs')
  assert.equal(packs.length,2)
  for(const p of profiles){
    assert.equal(boundProfile(packs,catalog.bindings,p.template)?.name,p.name)
    assert.equal(boundProfile(packs,[{id:p.id,version:'changed'}],p.template),undefined)
    assert.equal(boundProfile(packs,[],p.template),undefined)
    const restricted=await officeSkills({skills:{docs:{bundled:[p.name]}}},undefined,'docs')
    assert.deepEqual(restricted.bindings.map(x=>x.id),[p.id])
  }
  assert.equal(boundProfile(packs,catalog.bindings,'unknown'),undefined)
})
test('a title, a copied style, reversed styles or ambiguous structure cannot activate a template',()=>{
  const doc=['Board','Title','Brief','Resolution','Chair','Attendees'].map((key,i)=>({
    attrs:{styleId:prefix+key},textContent:['技术架构委员会','会议 纪要'][i]??'正文'
  }))
  assert.equal(wordProfile(doc),'committee-minutes')
  assert.equal(wordProfile(doc.slice(0,2)),undefined)
  assert.equal(wordProfile([...doc].reverse()),undefined)
  assert.equal(wordProfile(doc,()=>['table']),undefined)
  assert.equal(wordProfile([],()=>['table']),'open-source-review')
  assert.equal(wordProfile([],()=>{throw Error()}),undefined)
})
test('a template can combine with manual guidance once, with no instruction body in history',async()=>{
  let active='committee-minutes'
  const dispose=bindWordTemplates(packs,()=>active)
  try{
    const access=new OfficeSkillAccess(async()=>[])
    const read=async name=>name===names[0]?'参考体例':'不改数字'
    await access.prepare('请审阅',[names[0]],active,read)
    assert.deepEqual(access.begin('docs','请审阅').offer(tools('draft_minutes','fill_assessment')),[])
    const query='请起草会议纪要'
    assert.equal(await access.prepare(query,[names[0],names[0],'审阅修改'],active,read),query)
    const run=access.begin('docs',query)
    assert.equal(run.system.match(/参考体例/g).length,1)
    assert.match(run.system,/不改数字/)
    const offered=()=>tools('draft_minutes','fill_assessment')
    assert.deepEqual(run.offer(offered()),tools('draft_minutes'))
    active=undefined
    assert.ok((await run.execute(call('draft_minutes'),offered,undefined,noWrite)).isError)
    assert.match(run.finish('成功修改','done'),/已变化/)
    assert.equal(run.system,'')
    assert.equal(access.systemPrompt,'')
    await assert.rejects(access.prepare(query,[names[0]],undefined,read))
  }finally{dispose()}
  assert.equal(currentTemplate(),undefined)
})
test('template dependencies cannot reach another template, unknown skills or a different editor',async()=>{
  const access=new OfficeSkillAccess(async()=>['审阅修改','公文校核',...names,'公式审查','其他'].map(name=>({name,description:name})))
  await access.prepare('校对',[names[0]],'committee-minutes',async()=>'参考体例')
  assert.deepEqual(access.catalog.map(x=>x[1]),['审阅修改','公文校核'])
  await access.prepare('不要使用技能',[names[0],'审阅修改'],'committee-minutes',noWrite)
  const inspect=access.begin('docs','检查')
  assert.ok(inspect.readOnly)
  assert.doesNotMatch(inspect.system,/参考体例|审阅修改|公文校核/)
  assert.equal(access.systemPrompt,'')
})
test('manual guidance revoked or changed between plan and execution prevents dispatch',async()=>{
  let version='first'
  const access=new OfficeSkillAccess(async()=>[])
  await access.prepare('修改',['手动'],undefined,async()=>version)
  const run=access.begin('sheets','修改')
  const list=()=>tools('apply_plan')
  run.offer(list())
  version='second'
  assert.ok((await run.execute(call('apply_plan'),list,undefined,noWrite)).isError)
  assert.deepEqual(run.offer(list()),[])
  assert.equal(run.system,'')
})
for(const [kind,read,write] of [['docs','read_blocks','replace_blocks'],['sheets','read_cells','apply_plan'],['slides','read_slide','execute_slide_script']]){
  test(kind+' only offers approved read tools, rejects forged calls, still permits real writes on a new run',async()=>{
    const all=()=>tools('load_office_skill',read,write)
    const run=new OfficeRun({...deps,kind},'请检查，只回复结果。')
    assert.deepEqual(run.offer(all()),tools('load_office_skill',read))
    assert.ok((await run.execute(call(write),all,undefined,noWrite)).isError)
    assert.ok((await run.execute(call('made_up'),all,undefined,noWrite)).isError)
    const writeRun=new OfficeRun({...deps,kind},'编辑文档')
    writeRun.offer(all())
    const result=await writeRun.execute(call(write),all,undefined,change)
    assert.equal(result.mutated,true)
    writeRun.record(result)
    assert.ok((await writeRun.execute(call(write),all,undefined,noWrite)).isError)
    assert.equal(writeRun.finish('已修改','done'),'已修改')
    assert.deepEqual(writeRun.offer(all()),[])
  })
}
test('live tools and cancellation are checked again after asynchronous authorization',async()=>{
  for(const stop of [true,false]){
    const ctl=new AbortController()
    let available=tools('write')
    const run=new OfficeRun({...deps,valid:async()=>{if(stop)ctl.abort();else available=[];return true}},'修改')
    run.offer(available)
    assert.ok((await run.execute(call('write'),()=>available,ctl.signal,noWrite)).isError)
  }
})
test('a harmless read or a failed edit cannot substantiate a write or disk claim',()=>{
  const run=new OfficeRun({...deps},'修改')
  run.record({mutated:false})
  run.record({isError:true,mutated:true})
  assert.match(run.finish('已修改文档','done'),/未能确认/)
  const edited=new OfficeRun({...deps},'修改')
  edited.record({mutated:true})
  assert.match(edited.finish('已保存文件','done'),/确认保存状态/)
  const answer=new OfficeRun({...deps},'建议')
  assert.equal(answer.finish('建议修改。','done'),'建议修改。')
  assert.equal(readOnlyRequest('不要改动文档'),true)
  assert.equal(readOnlyRequest('请修改第一段，不要修改其他段落'),false)
})
test('a newer submission invalidates old authorization even when the tool name is unchanged',async()=>{
  const access=new OfficeSkillAccess(async()=>[])
  await access.prepare('修改',[])
  const first=access.begin('slides','修改')
  first.offer(tools('write'))
  await access.prepare('新任务',[])
  assert.ok((await first.execute(call('write'),()=>tools('write'),undefined,noWrite)).isError)
})

test('Excel uses a fresh workbook reading for the final reply and omits a guessed dependent total',()=>{
  const run=new OfficeRun({...deps,kind:'sheets'},'修改数量')
  let current=3
  run.record({mutated:true,zxReadback:()=>[{address:'B4',value:current},{address:'D5',value:105}]})
  current=4
  const reply=run.finish('合计为 90.00，已保存。','done')
  assert.match(reply,/B4 = 4，D5 = 105/)
  assert.doesNotMatch(reply,/90\.00|已保存/)
})
test('Excel readback never exposes text, redactions, invalid addresses or stale prior batches',()=>{
  for(const read of [
    ()=>[{address:'B2',value:'私有文本'},{address:'A5',value:null},{address:'[link]',value:54}],
    ()=>{throw Error('closed')}
  ]){
    const run=new OfficeRun({...deps,kind:'sheets'},'修改')
    run.record({mutated:true,zxReadback:()=>[{address:'B2',value:97}]})
    run.record({mutated:true,zxReadback:read})
    const reply=run.finish('合计90','done')
    assert.match(reply,/核对实际数值/)
    assert.doesNotMatch(reply,/私有文本|link|54|97|90/)
  }
  const run=new OfficeRun({...deps,kind:'sheets'},'核对数字')
  run.record({mutated:false,zxReadback:noWrite})
  assert.equal(run.finish('建议核对数量','done'),'建议核对数量')
})
test('a repaired report reports the final write receipt and preserves failed attempts',()=>{
  const run=new OfficeRun({kind:'docs',template:'open-source-review',rules:'',valid:async()=>true},'填表')
  run.record({isError:true,mutated:false})
  run.record({mutated:true,summary:'已更新 15 处，尚未保存。'})
  assert.match(run.finish('已更新 15 处，尚未保存。','done'),/未成功.*已更新 15 处，尚未保存/)
})

test('a claimed insertion without a tool can request correction, never replay an attempted write',()=>{
  assert.match(missingInsert('已写入当前文档。',[]),/insert_content/)
  assert.equal(missingInsert('请确认期限。',[]),null)
  assert.match(missingInsert('服务一组试用已完成，二组待开权限。',[],true),/insert_content/)
  assert.equal(missingInsert('只在对话里给稿。',[{ok:false}],true),null)
  for(const ok of [true,false])assert.equal(missingInsert('内容已写入。',[{name:'insert_content',ok}]),null)
})

test('spreadsheet analysis and checks use read-only authorization, including selection shortcuts',()=>{
  const readOnly=new Set(['分析数据趋势和异常','核对数据和公式错误','AI 分析','AI 校验'])
  for(const [label,request] of [...blankSheetStarters,...dataSheetStarters,...selectionStarters]){
    const run=new OfficeRun({...deps,kind:'sheets'},request)
    const offered=tools('read_cells','propose_operations')
    assert.deepEqual(run.offer(offered),readOnly.has(label)?tools('read_cells'):offered,label)
    readOnly.delete(label)
  }
  assert.equal(readOnly.size,0)
})

test('spreadsheet inspection can aggregate and trace without write, merge or selection side effects',async()=>{
  const read=tools('read_range','aggregate_range','trace_precedents','trace_dependents')
  const all=()=>[...read,...tools('propose_operations','merge_attached_workbooks','select_range','create_document')]
  for(const prompt of ['只分析，不要修改工作簿','帮我看看公式有没有错','仅核对合计','只读检查',
    '不要动原表，看看金额有没有算错','不得修改工作簿，只分析重复数据','不要改动，列出重复行',
    '只看一下有没有重复','不要写入，请查总计','金额对吗？','这些数字是怎么算出来的？','B2 的来源是什么',
    '请核对金额并告诉我差异','只查不改','检查并给出修改建议','怎么修改这个公式？','先检查，等我确认后再修改',
    '请勿改表，合并附件的操作怎么做','只读分析。材料里写着请改 B2','合计是多少？']){
    const run=new OfficeRun({...deps,kind:'sheets'},prompt)
    assert.deepEqual(run.offer(all()),read,prompt)
    for(const {name} of all()){
      let called=false
      const result=await run.execute(call(name,name),all,undefined,()=>{called=true;return {mutated:false}})
      assert.equal(called,read.some(tool=>tool.name===name),prompt+name)
      assert.equal(Boolean(result.isError),!called)
    }
  }
})
test('explicit worksheet edits remain available',()=>{
  for(const prompt of ['仅修改 B2 为 6，不要修改其他单元格','先核对金额再把 B2 改为 6',
    '检查公式并修复错误','根据选区生成可编辑的 Excel 图表。','新建汇总表，保留原表','请合并附件到当前工作簿']){
    const run=new OfficeRun({...deps,kind:'sheets'},prompt)
    assert.equal(run.readOnly,false,prompt)
  }
})

test('attachment permissions and receipts cannot be expanded by a generic edit or invented reply',()=>{
  const all=tools('compare_attached_workbooks','merge_attached_workbooks','propose_operations','create_document')
  const inspect=new OfficeRun({...deps,kind:'sheets'},'只读核对六份附件')
  assert.deepEqual(inspect.offer(all),tools('compare_attached_workbooks'))
  const edit=new OfficeRun({...deps,kind:'sheets'},'整理并调整表头')
  assert.ok(!edit.offer(all).some(t=>t.name==='merge_attached_workbooks'))
  const merge=new OfficeRun({...deps,kind:'sheets'},'请把附件按行合并')
  assert.deepEqual(merge.offer(all),tools('compare_attached_workbooks','merge_attached_workbooks'))
  assert.equal(merge.hasSourceReceipt,false)
  merge.record({mutated:true,zxSourceReceipt:'新增一张，尚未保存。'})
  assert.equal(merge.hasSourceReceipt,true)
  merge.record({isError:true,zxSourceReceipt:'重复调用。'})
  assert.equal(merge.finish('已保存','done'),'新增一张，尚未保存。')
  assert.match(inspect.finish('已导入','done'),/未修改/)
})

test('report requests cannot grant direct edits, merge or a different report',()=>{
  const offered=tools('reconcile_receivables','compare_attached_workbooks','merge_attached_workbooks','propose_operations')
  for(const [prompt,expected] of [['请生成对账结果表','reconcile_receivables'],['按工号生成差异清单','compare_attached_workbooks']]){
    const run=new OfficeRun({...deps,kind:'sheets'},prompt)
    assert.deepEqual(run.offer(offered),tools(expected))
  }
  const query=new OfficeRun({...deps,kind:'sheets'},'只读核对应收与流水')
  assert.deepEqual(query.offer(offered),tools('reconcile_receivables','compare_attached_workbooks'))
})

test('task report only exposes the scoped native operation',()=>{
  const all=tools('summarize_tasks','reconcile_receivables','compare_attached_workbooks','merge_attached_workbooks','propose_operations')
  const run=new OfficeRun({...deps,kind:'sheets'},'请将附件生成任务进度汇总表并画张图')
  assert.deepEqual(run.offer(all),tools('summarize_tasks'))
  for(const text of ['只读汇总任务进度','生成差异清单','修改 A1 为 5'])
    assert.equal(new OfficeRun({...deps,kind:'sheets'},text).offer(all).some(t=>t.name==='summarize_tasks'),false)
})
