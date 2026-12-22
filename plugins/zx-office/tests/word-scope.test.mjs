import test from 'node:test'
import assert from 'node:assert/strict'
import * as selection from '../src/word-selection.ts'
import * as draft from '../src/word-draft.ts'
import {selectionIntent} from '../src/word-selection.ts'

test('05 distinguishes the exclusion from a veto and never expands a lost selection',()=>{
  for(const prompt of ['只改这句，让文字符合会上最后的决定，不改其他段落','按最后的决定修改选中的这句话','只改这句，不要修改其他段落']){
    assert.equal(selectionIntent(prompt),'edit',prompt)
    assert.equal(draft.requiresSelection(prompt),true,prompt)
  }
  for(const prompt of ['只审不改','只改这句，先不要修改正文','不改其他段落','这句怎么改？'])assert.equal(selectionIntent(prompt),'answer',prompt)
})

test('21 inline chat must not flatten multiple fonts to the first run',()=>{
  const run=(eastAsiaFont,font='Calibri')=>({isText:true,marks:[{type:{name:'docTextStyle'},attrs:{eastAsiaFont,font}}]})
  assert.equal(selection.mixedFonts([run('仿宋'),run('仿宋')]),false)
  assert.equal(selection.mixedFonts([run('黑体'),run('仿宋')]),true)
  assert.equal(selection.mixedFonts([run('仿宋'),run('仿宋','Arial')]),true)
  assert.equal(selection.mixedFonts([run('仿宋'),{isText:true,marks:[]}]),true)
})
test('05 internal markup is not a user-facing reply',()=>{
  assert.doesNotMatch(draft.safeReply('执行中<tool_call>replace_selection</tool_call>'),/tool_call|replace_selection/)
  assert.equal(draft.safeReply('原文保留。'),'原文保留。')
})

test('03 explicit attachment-only questions exclude the manuscript even after removal',()=>{
  for(const prompt of ['只根据现在还在的附件，会上到底批准了什么？','仅依据当前附件核对','只看附件','仅凭上传材料回答','仅按附件回答','仅参考附件作答']){
    assert.equal(draft.attachmentsOnly(prompt),true)
    assert.equal(draft.writingMode(prompt,true,false),'answer')
  }
  assert.equal(selection.selectionReadScope('只看选区','nearby'),'selected')
  assert.equal(selection.selectionReadScope('仅看选区','document'),'selected')
  assert.equal(selection.selectionReadScope('读全文只改一句','nearby'),'document')
  assert.equal(selectionIntent('读全文只改一句'),'edit')
  assert.equal(draft.requiresSelection('读全文只改一句'),true)
  assert.equal(draft.attachmentsOnly('对照附件审阅全文，先不修改'),false)
})

test('04 intersect requested fields with live slots, forbid fallback to a broader tool',()=>{
  const slots={'议题':[1],'汇报情况':[2],'会议结论及意见':[3],'单位':[4]}
  for(const [prompt,expected] of [
    ['请填写汇报情况，其他留空',['汇报情况']],
    ['我前面写好了，请帮我补全会议结论，前面保留',['会议结论及意见']],
    ['请只补意见',['会议结论及意见']],
    ['请分议题写入决定、责任人和期限',['会议结论及意见']],
    ['填入议题、汇报和决定，不改其他字段',['议题','汇报情况','会议结论及意见']],
    ['起草完整纪要，不要填写议题',['单位','汇报情况','会议结论及意见']],
  ]){
    assert.equal(draft.writingMode(prompt,true,false),'minutes',prompt)
    assert.deepEqual(Object.keys(draft.minutesSlots(prompt,slots)),expected,prompt)
  }
  assert.deepEqual(draft.minutesSlots('请给纪要填写会议日期',slots),{})
  assert.equal(draft.writingMode('只补意见',false,false),'unlocated')
  assert.equal(draft.writingMode('补全会议结论，前面保留',false,false),'unlocated')
  for(const prompt of ['只填日期','只填写会议结论','只补意见，不写结论'])assert.deepEqual(draft.minutesSlots(prompt,{议题:[1]}),{})
  for(const prompt of ['补写会议意见','只写会议结论','将会议决定写进纪要','请直接写会议结论','根据转录整理纪要'])assert.equal(draft.writingMode(prompt,true,false),'minutes')
  for(const prompt of ['不改其他段落','只审阅全文','不要填写议题'])assert.equal(draft.writingMode(prompt,true,false),'answer')
  assert.equal(draft.writingMode('对照材料审阅全文，先不修改',true,false),'answer')
})
