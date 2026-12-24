import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, legal, fields, displayRows, answerFor, safeWords, modelPlan } from '../src/canvas.ts'
test('natural language binds one card and contextual followups retain that target', () => {
  const first = parse('把学历结构换成环形图', 'ages')
  assert.deepEqual(first, { id: 'education', op: 'ring' })
  assert.deepEqual(parse('再换成表格', first.id), { id: 'education', op: 'table' })
  assert.deepEqual(parse('按人数从多到少排', 'ages'), { id: 'ages', op: 'sort' })
  assert.deepEqual(parse('再加一张下班时间趋势图', 'hours'), { id: 'end', op: 'line' })
  assert.deepEqual(parse('看看在岗占比', 'hours'), { id: 'status', op: 'read' })
  assert.deepEqual(parse('把每日工时换成热力图', 'status'), { id: 'hours', op: 'heat' })
  assert.equal(parse('去年薪酬按员工列出', 'status'), undefined)
})
test('closed allowed actions and safe model input', () => {
  assert.ok(Object.keys(fields).length >= 10)
  assert.ok(legal('status', 'ring'))
  assert.ok(!legal('moves', 'ring'))
  assert.ok(!legal('coverage', 'ring'))
  assert.equal(modelPlan('{"id":"ages","op":"bar","sql":"x"}'), undefined)
  assert.equal(modelPlan('{"id":"ages","op":"delete"}'), undefined)
  assert.equal(modelPlan('{"id":"__proto__","op":"read"}'), undefined)
  assert.doesNotMatch(JSON.stringify(safeWords('某某公司周某工号91012的学历换成圆环图')), /某|公司|91012/)
})
test('counts are scoped to current data, totals and denominators are never invented', () => {
  const org = {
    count: 40,
    masters: 12,
    education: { 本科: 28, 硕士: 12 },
    status: { 在岗: 28, 休假: 12 },
    qualified: 18,
    reviews: 9,
  }
  assert.deepEqual(displayRows(org, 'education'), [
    ['本科', 28],
    ['硕士', 12],
  ])
  assert.match(answerFor(org, 'education', '硕士及以上有多少人')[0], /12 人.*30/)
  assert.match(answerFor(org, 'status', '在岗占比')[0], /28 人.*70/)
  assert.match(answerFor(org, 'coverage', '测评')[0], /9 人/)
})
