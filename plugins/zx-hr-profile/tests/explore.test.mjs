import test from 'node:test'
import assert from 'node:assert/strict'
import { compute, available, validSpec, expose } from '../src/explore.ts'
import { restore, standard } from '../src/studio.ts'
const x = {
  path: [],
  tags: [],
  units: [],
  days: [
    { date: '2026-12-14', n: 8, hours: 9, start: null },
    { date: '2026-12-07', n: 2, hours: 6, start: 500 },
    { date: '2026-12-08', n: 4, hours: 8, start: 510 },
  ],
}
const spec = { by: 'day', metric: 'hours', calc: 'delta', order: 'desc', limit: 1, chart: 'bar' }
test('sort dates before differences, rank after calculation, preserve missing clocks', () => {
  const r = compute(x, spec)
  assert.equal(r.rows[0].value, 2)
  assert.equal(r.rows[0].label, '12/08')
  assert.equal(r.rows[0].base, 6)
  assert.equal(x.days[0].hours, 9)
  assert.equal(compute(x, { ...spec, metric: 'start', limit: 0 }).rows.length, 1)
  assert.equal(compute(x, { ...spec, by: 'weekday', calc: 'value', order: 'natural', limit: 0 }).rows[0].value, 7.5)
})
test('department hours and employee names stay on device', () => {
  const d = { ...x, path: [1, 2] },
    people = [
      { name: '员工甲', code: 'internal', hours: 48 },
      { name: '员工乙', code: 'two', hours: 40 },
      { name: '丙', hours: null },
    ]
  const r = compute(d, { ...spec, by: 'member', calc: 'medianGap' }, people)
  assert.equal(r.rows[0].value, 4)
  assert.doesNotMatch(JSON.stringify(expose(r)), /员工|internal|two|甲/)
  assert.equal(
    available(d, people).some((s) => s.by === 'peer'),
    false,
  )
  assert.throws(() => compute(x, { ...spec, by: 'member', calc: 'value' }, people))
  assert.throws(() => compute({ ...d, person: {} }, { ...spec, by: 'member', calc: 'value' }, people))
})
test('reject invalid plans, stale dimensions and unsafe persistence', () => {
  for (const patch of [
    { calc: 'eval' },
    { by: 'member', metric: 'start' },
    { by: 'peer', calc: 'delta' },
    { limit: 401 },
    { chart: 'html' },
    { name: 'secret' },
    { by: '__proto__' },
  ])
    assert.equal(validSpec({ ...spec, ...patch }), false)
  const saved = { ...standard('org', 4), queries: [spec] }
  assert.deepEqual(restore(saved, 'org').queries, [spec])
  assert.equal(restore({ ...saved, queries: [{ ...spec, rows: [] }] }, 'org'), undefined)
  assert.equal(restore({ ...saved, tab: 1 }, 'org'), undefined)
})

test('explicit chart and requested fields constrain a model plan without adding unrelated metrics', async () => {
  const { respectRequest } = await import('../src/explore.ts')
  const base = { ...spec, by: 'weekday', calc: 'value', order: 'natural', chart: 'table', limit: 0 }
  const plan = respectRequest('按星期分别对比上班和下班时间，用热力图', [
    base,
    { ...base, metric: 'start' },
    { ...base, metric: 'end' },
  ])
  assert.deepEqual(
    plan.map((s) => [s.metric, s.chart]),
    [
      ['start', 'heat'],
      ['end', 'heat'],
    ],
  )
  assert.equal(base.chart, 'table')
  assert.throws(() => respectRequest('按星期上下班时间', [base]))
  assert.throws(() => respectRequest('按日工时增加最多的前3天', [{ ...spec, calc: 'value' }]))
})

test('clock trends keep actual clock times unless a difference is requested', async () => {
  const { respectRequest } = await import('../src/explore.ts')
  const q = { ...spec, metric: 'end', order: 'natural', limit: 0, chart: 'line' }
  const actual = respectRequest('按日显示下班时间变化，用折线图', [q])[0]
  assert.equal(actual.calc, 'value')
  assert.equal(respectRequest('下班时间较上一记录日变化，用折线图', [q])[0].calc, 'delta')
  const facts = expose(compute(x, { ...actual, metric: 'start' }))
  assert.match(JSON.stringify(facts), /08:20/)
  assert.doesNotMatch(JSON.stringify(facts), /500|510/)
})
