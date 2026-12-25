import test from 'node:test'
import assert from 'node:assert/strict'
import { chatReply, appendTurn } from '../src/portrait-chat.ts'

test('模型身份按当前画像选择回答，目录加载和本地统计不冒充模型', () => {
  const selected = {label:'测试模型', group:'开发目录'}
  for (const question of ['你是什么模型？','现在用的是哪个大模型？','当前模型','请问，你用的是什么模型？']) {
    assert.match(chatReply(question, selected, true).join(''), /测试模型.*开发目录/)
  }
  assert.match(chatReply('你是什么模型？', undefined, false)[0], /读取/)
  assert.match(chatReply('你是什么模型？', undefined, true)[0], /本地统计/)
})
test('范围引导保留画像分析、追问和图表指令', () => {
  for (const q of ['帮我写一段Python代码','明天天气怎么样','你好','你可以做什么？']) {
    assert.match(chatReply(q, undefined, true).join(''), /画像/)
  }
  for (const q of ['能力模型的测评表现如何','这个人的主要优势是什么？','怎么看工时？','换成表格','为什么？','对比人员状态占比']) {
    assert.equal(chatReply(q, undefined, true), undefined)
  }
})
test('主动重复提问保留两轮，重试只替换本轮，历史上限 40', () => {
  let rows = []
  for(let i=0;i<45;i++) rows = appendTurn(rows,{question:'同一个问题',lines:[String(i)]},false)
  assert.equal(rows.length,40)
  assert.equal(rows[0].lines[0],'5')
  const next = appendTurn(rows,{question:'同一个问题',lines:['成功']},true)
  assert.equal(next.at(-2).lines[0],'43')
  assert.equal(next.at(-1).lines[0],'成功')
})
