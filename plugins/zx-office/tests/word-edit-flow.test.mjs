import test from 'node:test'
import assert from 'node:assert/strict'
import * as selection from '../src/word-selection.ts'
import {requiresSelection,planMinutes,minutesTurn} from '../src/word-draft.ts'

import {writingFailure} from '../src/writing.ts'

import {rewriteWarning} from '../src/word-language.ts'

test('polishing must not move an action to before or after its scheduled date',()=>{
  for(const when of ['周五','星期一','12月18日','三月十日']){
    const source='请于'+when+'将核对的结果进行上报。'
    assert.equal(rewriteWarning(source,'请于'+when+'上报核对结果。',false),'')
    for(const suffix of ['前','后','之前','以后']){
      assert.match(rewriteWarning(source,'请于'+when+suffix+'上报核对结果。',false),/限定条件/)
      assert.match(rewriteWarning('请于'+when+suffix+'将核对的结果进行上报。','请于'+when+'上报核对结果。',false),/限定条件/)
    }
  }
})

const rewrite='现在写的太复杂了，能概括一些么？按照一、二、这种模式改下'
test('a subsequent explicit instruction can follow a question',()=>{
  for(const task of [rewrite,'合成一段','合并成一段','把这段概括成三点','直接改到选区'])
    assert.equal(selection.selectionIntent(task),'edit',task)
  for(const task of ['怎么改？','先不要改。'+rewrite,'能否合成一段？','只给建议，合成一段','写的不深刻','这是要求么？写作说明：合成一段'])
    assert.equal(selection.selectionIntent(task),'answer',task)
  for(const task of ['直接改到选区','合成一段'])assert.ok(requiresSelection(task))
})
test('short follow-ups reuse only an unchanged scoped request',()=>{
  const doc={},binding={},range={eq:other=>other===range}
  const previous={doc,binding,selection:range,task:rewrite,read:'selected'}
  for(const task of ['直接改到选区','继续']){
    assert.equal(selection.resumeEdit(task,previous,doc,range,binding),previous)
    assert.equal(selection.resumeEdit(task,previous,{},range,binding),null)
    assert.equal(selection.resumeEdit(task,previous,doc,{},binding),null)
    assert.equal(selection.resumeEdit(task,previous,doc,range,{}),null)
    assert.equal(selection.resumeEdit(task,{...previous,task:''},doc,range,binding),null)
  }
  assert.equal(selection.resumeEdit('继续润色下一句',previous,doc,range,binding),undefined)
})
test('failure history keeps actionable categories and drops transport data',()=>{
  for(const [input,category] of [['HTTP 401','权限'],['HTTP 429','受限'],['timeout','超时'],['模型返回的操作格式不完整','格式不完整'],['模型或服务地址不可用','重新选择']]){
    const shown=writingFailure(input+' private_detail')
    assert.ok(shown.includes(category))
    assert.ok(!shown.includes('private_detail'))
  }
})

test('missing minutes input identifies what to provide without inventing content',()=>{
  const plan=planMinutes([],'根据材料起草纪要，填入当前模板',{'议题':[{}],'汇报情况':[{}]})
  assert.deepEqual(plan.keys,[])
  assert.match(minutesTurn(plan).end(),/添加.*上会报告.*会议记录/)
})
