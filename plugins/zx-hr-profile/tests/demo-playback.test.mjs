import assert from 'node:assert/strict'
import test from 'node:test'
import { playDemo } from '../src/demo-playback.ts'
import { generationDelay } from '../src/insight-generation.ts'

function playback(t, text, mode = 'chat', delay = generationDelay.question) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  const events = []
  const record = value => events.push({ at: Date.now(), value })
  const cancel = playDemo(text, delay, record, () => record(text), mode)
  const advance = ms => {
    for (let i = 0; i < ms; i++) t.mock.timers.tick(1)
  }
  return { events, advance, cancel }
}

test('左侧回答先显示生成状态，常规答复分段显示，句末停顿', t => {
  const text = '本月在岗人数较上月增加。新增人员主要分布在交易和研发两个团队，轮岗人员不计入净增人数。'
  const { events, advance } = playback(t, text)
  advance(900)
  assert.equal(events.length, 0)
  advance(250)
  assert.ok(events.length > 0)
  advance(600)
  assert.ok(events.at(-1).value.length < text.length)
  advance(1100)
  assert.equal(events.at(-1).value, text)
  assert.equal(events.filter(event => event.value === text).length, 1)
  const sentence = events.findIndex(event => event.value.endsWith('。'))
  assert.ok(sentence > 0 && sentence < events.length - 1)
  const gap = index => events[index + 1].at - events[index].at
  assert.ok(gap(sentence) > gap(0))
})

test('百字答复比短答慢，显示过程中可以立即停止，不补发余文', t => {
  const text = '轮岗计划和交接安排。'.repeat(12)
  const { events, advance, cancel } = playback(t, text)
  advance(2700)
  const visible = events.at(-1).value
  assert.ok(visible.length > 0 && visible.length < text.length)
  assert.ok(events.every(event => text.startsWith(event.value)))
  cancel()
  advance(5000)
  assert.equal(events.at(-1).value, visible)
})

test('长答设时间上限，不截断字符或重复完成', t => {
  const text = '按月比较📈，查看人员变化。'.repeat(45)
  const { events, advance } = playback(t, text)
  advance(4600)
  assert.ok(events.at(-1).at >= 4000)
  assert.equal(events.at(-1).value, text)
  assert.ok(events.every(({ value }, i) => value.isWellFormed() && (!i || value.length > events[i - 1].value.length)))
})

test('打开侧栏下钻仍按画布时长结束，进入页面不播放空回答', t => {
  const { events, advance } = playback(t, '下钻分析'.repeat(40), 'canvas', generationDelay.drill)
  let loaded = false
  playDemo('', generationDelay.entry, () => assert.fail('不应输出空消息'), () => { loaded = true })
  advance(generationDelay.entry - 1)
  assert.equal(loaded, false)
  advance(1)
  assert.equal(loaded, true)
  advance(generationDelay.drill - generationDelay.entry)
  assert.equal(events.at(-1).at, generationDelay.drill)
  assert.equal(events.at(-1).value, '下钻分析'.repeat(40))
})
