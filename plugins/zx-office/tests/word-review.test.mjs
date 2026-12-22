import {OfficeRun} from '../src/office-run.ts'
import {selectionIntent} from '../src/word-selection.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as draft from '../src/word-draft.ts'
import * as policy from '../src/office-policy.ts'
import {validateCatalog} from '../src/office-skills.ts'
import {wordTemplates} from '../src/word-templates.ts'

const items=[{purpose:'申请',pieces:[{location:'第 6 段',text:'项目组申请在 5 个系统试用。'}]}]
test('answering only from attached material excludes the selected decision',()=>{
  assert.equal(draft.attachmentsOnly('只回答当前附件中的项目组申请涉及几个系统，不改正文。'),true)
  assert.equal(draft.attachmentsOnly('对照附件和选区说明差异'),false)
  const valid='材料1第6段“项目组申请在5个系统试用。”'
  assert.equal(draft.checkedReply(valid,items),valid)
  for(const wrong of ['附件中会议决定（第 6 段）同意 2 个系统。','材料1第6段“同意2个系统”','材料1第5段“项目组申请在5个系统试用。”']){
    assert.match(draft.checkedReply(wrong,items),/未能核实/)
  }
})
test('the response can stop after a successful document transaction',()=>{
  const original={},after={}
  assert.match(draft.interruptedWrite(after,after,original),/已写入.*回复中断/)
  assert.match(draft.interruptedWrite(after,{},original),/又有变化/)
  assert.equal(draft.interruptedWrite(null,original,original),'')
  assert.equal(draft.interruptedWrite(original,original,original),'')
})
test('a brief cannot invent a deadline, change trial status or omit a requested deadline',()=>{
  const materials=[{purpose:'待确认',pieces:[{text:'计划在一组试用。运维组应在11月20日前开通权限。业务组于11月22日前核对。'}]}]
  const opts=draft.briefEvidence(materials,'写一段，保留全部期限')
  const html=text=>draft.paragraphHtml(text,opts)
  assert.throws(()=>html('正在一组试用，11月20日前开通权限，11月22日前核对。'),/试用/)
  assert.throws(()=>html('计划试用，11月20日前开通权限。'),/期限/)
  assert.throws(()=>html('计划试用，11月20日前开通权限，11月22日前核对，本周难以齐备。'),/推断/)
  assert.throws(()=>html('计划试用，11月20日前开通权限，11月22日前核对，另有30个系统。'),/数字/)
  assert.match(html('计划在一组试用，11 月 20 日前开通权限，11月22日前核对。'),/^<p>/)
})
test('only explicitly registered templates share a tool regardless of registration order',()=>{
  const pair=['alpha','beta'].map(template=>({template,tool:'fill'}))
  for(const rules of [pair,[...pair].reverse()]){
    assert.equal(policy.permitsTool('docs','beta','fill',rules),true)
    assert.equal(policy.permitsTool('docs','alpha','fill',rules),true)
    assert.equal(policy.permitsTool('sheets','alpha','fill',rules),false)
    assert.equal(policy.permitsTool('docs','other','fill',rules),false)
    assert.equal(policy.permitsTool('docs',undefined,'fill',rules),false)
  }
})

test('a professional template needs an unambiguous entry and a matching skill',()=>{
  validateCatalog(wordTemplates)
  assert.throws(()=>validateCatalog([...wordTemplates,wordTemplates[0]]),/重复/)
  assert.throws(()=>validateCatalog(wordTemplates.slice(1)),/缺少/)
  assert.throws(()=>validateCatalog([...wordTemplates,{id:'unknown',title:'合成稿'}]),/绑定/)
})

test('a clearly labelled application is independent of model paraphrase and excludes review instructions',()=>{
  const material={...items[0],pieces:['南江试点申请报告','一、申请事项','项目组申请在 5 个系统试点，并申请接入生产环境。请会议审议试点数量。','二、实施安排','拟先在测试环境验证。'].map(text=>({text}))}
  const plan=()=>draft.planMinutes([material],'只填汇报情况',{'汇报情况':[1]})
  assert.equal(plan().local,true)
  assert.equal(plan().values({}).get('汇报情况'),'项目组申请在 5 个系统试点，并申请接入生产环境。拟先在测试环境验证。')
  material.pieces.push({text:'补充申请调整为 8 个系统。'})
  assert.equal(plan().local,false)
})

test('English ribbon actions keep the same selection boundary',()=>{
  assert.equal(selectionIntent('Translate the selected content into English, keeping the paragraph structure unchanged.'),'edit')
  assert.equal(selectionIntent('Can you translate the selected text?'),'answer')
})

test('a short draft corrected before insertion gets one final document receipt',()=>{
  const run=new OfficeRun({kind:'docs',valid:async()=>true,rules:''},'写一段汇报')
  run.record({isError:true,mutated:false})
  run.record({mutated:true})
  assert.equal(run.finish('已写入','done',true),'正文已写入，请核对后保存。')
  const denied=new OfficeRun({kind:'docs',valid:async()=>true,rules:''},'写一段汇报')
  denied.record({isError:true,mutated:false})
  assert.doesNotMatch(denied.finish('已写入','done',true),/^正文已写入/)
})
test('a bad attribution cannot suppress independent checked findings or label body paragraphs as attachments',()=>{
  const answer='材料1第6段“项目组申请在5个系统试用。”\n附件中会议决定（第6段）批准2个系统。'
  assert.match(draft.checkedReply(answer,items),/申请在5个系统/)
  assert.doesNotMatch(draft.checkedReply(answer,items),/批准/)
  assert.equal(draft.checkedReply('正文第6段缺主语。',items),'正文第6段缺主语。')
})

test('a question to be written in a report does not override explicit selection replacement',()=>{
  const task='根据附件把选中文字替换成一段例会汇报，直接写入。写作说明：先提请领导决定能否增加一周验证时间。'
  assert.equal(selectionIntent(task),'edit')
  assert.equal(selectionIntent(task+'先不要改正文。'),'answer')
  assert.equal(selectionIntent('能否把选中文字替换成汇报？写作说明：列出日期。'),'answer')
  assert.equal(selectionIntent('写作说明：把选中文字替换成汇报。'),'answer')
  assert.equal(selectionIntent('将选中文字替换为请示。写作说明：改写全文。'),'document')
})

test('an explicit slot replacement writes only its content and keeps the short brief evidence checks',()=>{
  const materials=[{pieces:[{text:'计划在两组试用。服务二组的权限还没办。'}]}]
  const brief=draft.briefEvidence(materials,'替换选区')
  const replace=text=>draft.slotText('【正文】',text,brief)
  assert.equal(replace('【正文】计划在两组试用。'),'计划在两组试用。')
  assert.equal(replace('计划在两组试用。'),'计划在两组试用。')
  assert.equal(draft.slotText('原文','原文保留。',brief),'原文保留。')
  assert.throws(()=>replace('【正文】'),/占位/)
  assert.throws(()=>replace('已在两组试用。'),/计划/)
  assert.throws(()=>draft.paragraphHtml('权限还没办，验证无法完成。',brief),/推断/)
  assert.equal(draft.paragraphHtml('验证无法完成。',{source:'验证无法完成。'}),'<p>验证无法完成。</p>')
})

test('a prohibited wording in a brief differs from prohibiting an edit',()=>{
  const task='把选中文字替换成一段汇报，直接写入。写作说明：计划不能写成“目前按计划在”。'
  assert.equal(selectionIntent(task),'edit')
  assert.equal(selectionIntent(task+'不能改正文。'),'answer')
  assert.equal(selectionIntent(task+'不要写。'),'answer')
  assert.equal(selectionIntent('不能写成“汇报”。'),'answer')
  assert.equal(selectionIntent('只解释选中文字。写作说明：不能写成“批准”。'),'answer')
  assert.equal(selectionIntent('把选中文字替换成一段汇报。写作说明：不能写成正文。'),'answer')
})

test('a minutes question confined to the proposal excludes a selected decision',()=>{
  const question='只回答当前上会报告的申请数量，不改正文。'
  assert.equal(draft.attachmentsOnly(question,true),true)
  assert.equal(draft.attachmentsOnly(question,false),false)
  assert.equal(draft.attachmentsOnly('对照当前上会报告和正文的数量。',true),false)
})
