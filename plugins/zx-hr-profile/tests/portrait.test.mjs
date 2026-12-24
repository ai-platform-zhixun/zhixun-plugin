import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestOK } from '../src/studio.ts'
import { workload, loadIntent } from '../src/portrait.ts'

test('roster requires department plus validated tags, forbids extra keys', () => {
  const body = { path: [4, 0], tags: [8], roster: true }
  assert.ok(requestOK(body))
  for (const bad of [{ path: [] }, { path: [4] }, { tags: [8, 8] }, { roster: 1 }, { find: '' }, { path: [-1, 0] }])
    assert.equal(requestOK({ ...body, ...bad }), false)
})
test('weekly comparison excludes missing weeks, keeps equal and zero, never mutates input', () => {
  const rows = [null, 42, 38, 0, 38].map((hours, i) => ({ hours, code: String(i) }))
  const w = workload(rows)
  assert.equal(w.median, 38)
  assert.deepEqual(
    w.high.map((r) => r.hours),
    [42],
  )
  assert.deepEqual(
    w.low.map((r) => r.hours),
    [0],
  )
  assert.equal(w.sorted.at(-1).hours, null)
  assert.equal(rows[0].hours, null)
  assert.equal(workload(rows.slice(0, 3)).median, 40)
  assert.equal(workload(rows.slice(0, 1)).median, null)
})
test('scoped questions distinguish comparison from capacity and a different time range', () => {
  assert.equal(loadIntent('哪些人工作强度偏高？'), 'high')
  assert.equal(loadIntent('哪些员工工时较短'), 'low')
  assert.equal(loadIntent('部门工作饱和度怎么样'), 'capacity')
  assert.equal(loadIntent('上个月谁工作时间最长'), '')
  assert.equal(loadIntent('结合人员配置比较工时'), '')
  assert.equal(loadIntent('按人员看工时热力图'), 'heat')
})
