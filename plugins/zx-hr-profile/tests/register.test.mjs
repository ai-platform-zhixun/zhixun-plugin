import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validPage, validatePlan, planRoster, initial } from '../src/register.ts'
import { SnapshotPool } from '../src/display.ts'
test('no arbitrary columns, scope overrides or bulk queries', () => {
  const r = { op: 'directory', page: 0, segment: 0, unit: '', dept: '', q: '', tags: [], sort: 'emp', desc: false }
  assert.ok(validPage(r))
  for (const extra of [
    { limit: 500 },
    { segment: 5 },
    { page: -1 },
    { sort: 'sql' },
    { tags: [14] },
    { tags: [2, 2] },
    { dept: 'x' },
  ])
    assert.ok(!validPage({ ...r, ...extra }))
  assert.ok(validatePlan(initial))
  for (const x of [{ columns: ['salary'] }, { tags: [18] }, { unit: 'new' }, { columns: ['post', 'post'] }])
    assert.ok(!validatePlan({ ...initial, ...x }))
})
test('only allowlisted intent and columns reach selected model', async () => {
  const plan = { columns: ['dept', 'post', 'rotation_due'], sort: 'rotation_due', desc: false, tags: [6] }
  let calls = 0
  const host = {
    get: (key) =>
      key === 'modelController'
        ? { catalog: async () => ({ groups: [{ id: 'a', name: 'A', models: [{ id: 'b', name: 'B' }] }] }) }
        : {
            resolveCallConfig: async () => {},
            async *stream(o) {
              calls++
              assert.doesNotMatch(JSON.stringify(o.messages), /张三|机密|6666/)
              yield { type: 'text-delta', index: 0, text: JSON.stringify(plan) }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          },
  }
  const task = {
    op: 'roster-plan',
    provider: 'a',
    model: 'b',
    question: '张三机密6666，列出有轮岗计划的员工，按轮岗日期排序',
    current: initial,
  }
  assert.deepEqual(await planRoster(host, task, new AbortController().signal), plan)
  await assert.rejects(planRoster(host, { ...task, model: 'wrong' }, new AbortController().signal))
  assert.equal(calls, 1)
  plan.columns.push('salary')
  await assert.rejects(planRoster(host, task, new AbortController().signal), /invalid/)
})
test('cache reuses equivalent scope, invalidates one dataset and discards expired rows', async () => {
  let n = 0
  const pool = new SnapshotPool(async () => ++n, 10)
  const a = { page: 0 },
    b = { page: 1 }
  await pool.get(a)
  await pool.get(b)
  pool.invalidate(a)
  assert.equal(await pool.get(b), 2)
  assert.equal(await pool.get(a), 3)
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(pool.peek(a), undefined)
  pool.reset()
})

test('manual refresh bypasses the connector once and shares the new read', async () => {
  const requests = []
  const pool = new SnapshotPool(async (request, signal, fresh) => {
    requests.push({ request, signal, fresh })
    return requests.length
  })
  const unit = { path: [1], tags: [] }
  await pool.get(unit)
  pool.reset(true)
  const current = pool.get(unit)
  assert.equal(pool.get({ tags: [], path: [1] }), current)
  assert.equal(await current, 2)
  await pool.get({ path: [2], tags: [] })
  assert.deepEqual(requests.map(({ fresh }) => fresh), [false, true, false])
  assert.equal(requests[0].signal.aborted, true)
})
