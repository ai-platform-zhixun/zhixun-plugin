import test from 'node:test'
import { standard } from '../src/studio.ts'
import { mode } from '../src/analysis.ts'
import { evidence } from '../src/evidence.ts'

test('heat map insight is based on the visible days without transmitting names or other departments', () => {
  const units = [{ label: 'confidential', count: 5, weekdays: [8.67, 8.69, null, 8.71, 8.68] }]
  const x = { path: [], units }
  const data = evidence(x, 'compare').数据
  assert.deepEqual(data.工作日工时热图按行_周一至周五日班人均小时, [units[0].weekdays])
  assert.doesNotMatch(JSON.stringify(data), /confidential/)
  assert.equal(evidence({ ...x, path: [0, 1] }, 'compare').数据.工作日工时热图按行_周一至周五日班人均小时, undefined)
})

test('workday charts use the same time axis and a user override stays local', () => {
  const plan = standard('org', 4)
  for (const id of ['hours', 'start', 'end']) {
    assert.ok(plan.order.includes(id))
    assert.equal(mode(plan, id), 'line')
  }
  plan.mode.hours = 'band'
  assert.equal(mode(plan, 'hours'), 'band')
  assert.equal(mode(plan, 'start'), 'line')
})
import assert from 'node:assert/strict'
import { SnapshotPool, coverageMatrix, businessText } from '../src/display.ts'
test('same scope deduplicates, paths and tags are isolated and refresh invalidates', async () => {
  let calls = 0
  const p = new SnapshotPool(async () => ({ n: ++calls }))
  const a = { path: [], tags: [] }
  const [x, y] = await Promise.all([p.get(a), p.get(a)])
  assert.equal(x, y)
  assert.equal(p.peek(a), x)
  assert.notEqual(await p.get({ path: [0], tags: [] }), x)
  assert.notEqual(await p.get({ path: [], tags: [1] }), x)
  p.reset()
  assert.equal(p.peek(a), undefined)
  assert.notEqual(await p.get(a), x)
})
test('failures are not cached and expired work cannot overwrite fresh data', async () => {
  let done
  let n = 0
  const p = new SnapshotPool(async () => {
    if (++n === 1) throw Error('offline')
    if (n === 2)
      return new Promise((r) => {
        done = r
      })
    return 3
  })
  const scope = { path: [], tags: [] }
  await assert.rejects(p.get(scope))
  const old = p.get(scope)
  p.reset()
  await p.get(scope)
  done(2)
  await old
  assert.equal(p.peek(scope), 3)
})
test('coverage is a partition, inconsistent or missing inputs are not shown', () => {
  assert.deepEqual(coverageMatrix(1532, 704, 96, 71), [71, 633, 25, 803])
  assert.equal(coverageMatrix(10, 9, 8, 3), null)
  assert.equal(coverageMatrix(10, 3, 4, null), null)
  assert.equal(businessText('依据history与posts统计', { history: '任职经历', posts: '岗位' }), '依据任职经历与岗位统计')
})
