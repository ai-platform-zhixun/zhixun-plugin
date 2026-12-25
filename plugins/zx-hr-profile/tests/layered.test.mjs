import test from 'node:test'
import assert from 'node:assert/strict'
import { requestOK } from '../src/studio.ts'
import { detailKeys, readingKey } from '../src/layered-cache.ts'
test('only valid detail groups can accompany one existing scope', () => {
  for (const [kind, scope] of [
    ['person', { employee: 'a' }],
    ['org', { path: [], tags: [] }],
  ]) {
    for (const detail of detailKeys[kind]) assert.equal(requestOK({ ...scope, detail }), true)
    for (const detail of ['../../', '', null, 'all', kind === 'org' ? 'basic' : 'staffing'])
      assert.equal(requestOK({ ...scope, detail }), false)
  }
  assert.equal(requestOK({ find: 'a', detail: 'basic' }), false)
  assert.equal(requestOK({ path: [0, 1], tags: [], roster: true, detail: 'structure' }), false)
})
test('reading cache varies with data, role, scope, model, display and dimension', () => {
  const key = ['v', 'u', 'm', 1, true, false]
  assert.equal(
    new Set([readingKey(...key), ...key.map((_, i) => readingKey(...key.map((v, j) => (i === j ? 'changed' : v))))])
      .size,
    7,
  )
})
import { SnapshotPool } from '../src/display.ts'
import { annualTotals } from '../src/layered-organization.ts'
test('fixed snapshots survive idle time and quick mode changes, manual reset clears drafts and reads', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] })
  let calls = 0
  const p = new SnapshotPool(async (body, signal, fresh) => ({ calls: ++calls, fresh }))
  const scope = { employee: 'fixture' }
  const original = await p.get(scope)
  p.session.drafts.set('fixture', 'note')
  p.session.readings.set('fixture', {})
  t.mock.timers.tick(48 * 60 * 60 * 1000)
  assert.equal(await p.get(scope), original)
  assert.equal((await p.get({ ...scope, detail: 'career' })).calls, 2)
  p.reset(true)
  assert.equal((await p.get(scope)).fresh, true)
  assert.equal(p.session.readings.size + p.session.drafts.size, 0)
})
test('group years are aggregated before limiting, preserving missing data', () => {
  assert.deepEqual(
    annualTotals([
      { year: 2025, size: 8, hires: 1 },
      { year: 2024, size: 6, hires: 2 },
      { year: 2025, size: 3, hires: null },
    ]),
    [
      { 年度: '2024', 人数: 6, 新增: 2 },
      { 年度: '2025', 人数: 11, 新增: null },
    ],
  )
})
