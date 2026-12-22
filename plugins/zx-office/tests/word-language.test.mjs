import {test} from 'node:test'
import assert from 'node:assert/strict'
import {languageRequest,resolveLanguage} from '../src/word-language.ts'
import {answerOnly,requiresSelection,writingMode} from '../src/word-draft.ts'

const original='项目组必须在 5 个系统开展验证工作，未经批准不得接入生产环境。'
const shorter='项目组必须在 5 个系统验证，未经批准不得接入生产环境。'
const parse=(text,action='压缩')=>resolveLanguage(JSON.stringify({text}),original,action)

test('language suggestions contain only supplied text and authorized rules',()=>{
  const {system,user}=languageRequest('润色',original,[])
  assert.deepEqual(JSON.parse(user),{原句:original})
  assert.doesNotMatch(system,/委员会|测试环境|审阅修改/)
  assert.equal(parse(shorter).replacement,shorter)
  assert.equal(parse(shorter,'润色').replacement,shorter)
  assert.equal(parse(original).replacement,undefined)
})

test('reject changes to numbers, actors, permissions, polarity, conditions and format',()=>{
  for(const text of [
    shorter.replace('5','6'),shorter.replace('不得','可以'),shorter.replace('未经','经'),
    shorter.replace('项目组','承包方'),shorter.replace('生产环境','测试环境'),
    shorter.replace('必须','建议'),shorter.replace('验证','<b>验证</b>'),shorter+'\n完成',
    '公司批准在 5 个系统上线。',original+'请遵照执行。'
  ])assert.equal(parse(text).replacement,undefined,text)
  for(const raw of [null,'{}','{"text":"','{"text":"验证","from":1}',JSON.stringify({text:shorter,tool:'replace_selection'})]){
    assert.equal(resolveLanguage(String(raw),original,'润色').replacement,undefined)
  }
})

test('requests with no permission to write stay read-only, local edits require a target',()=>{
  for(const prompt of ['仅回答','只给建议','只检查，不要修改原文','仅分析，勿改正文。']){
    assert.ok(answerOnly(prompt))
    assert.equal(writingMode(prompt,true,true),'answer')
    assert.equal(writingMode(prompt,false,false),'answer')
  }
  for(const prompt of ['润色','请压缩这段话','帮我改写所选文字'])assert.ok(requiresSelection(prompt))
  for(const prompt of ['请润色全文','起草会议纪要','校对全文'])assert.ok(!requiresSelection(prompt))
})

test('a short decision keeps its actor, weekday, negative and quantity',()=>{
  const text='暂不同意甲组于周五上线 3 个系统'
  for(const [before,after] of [['甲组','乙组'],['周五','周六'],['暂不',''],['3','4']]){
    const result=resolveLanguage(JSON.stringify({text:text.replace(before,after)}),text,'润色')
    assert.equal(result.replacement,undefined)
  }
  assert.ok(requiresSelection('请局部润色这段话。'))
})

test('spacing between a number and its unit is optional, the unit is not',()=>{
  for(const value of ['5个','5　个','5 个']){
    const text=shorter.replace('5 个',value)
    assert.equal(parse(text).replacement,text)
  }
  for(const value of ['5 套','5套','5 台','5','50 个','5 万个']){
    assert.equal(parse(shorter.replace('5 个',value)).replacement,undefined)
  }
})
