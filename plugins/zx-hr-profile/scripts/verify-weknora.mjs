import { apply } from '../dist/index.js'
import assert from 'node:assert/strict'
let endpoint, stop
apply({
  effect: (f) => {
    stop = f()
  },
  get: () => ({
    fetch: {
      register: (r) => {
        endpoint = r
        return async () => {}
      },
    },
  }),
})
async function get(path, status = 200) {
  const res = await endpoint.fetch(
    new Request('http://localhost/api/zx-hr-profile/v1', {
      method: 'POST',
      body: JSON.stringify({ path }),
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  assert.equal(res.status, status, JSON.stringify(path))
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const text = await res.text()
  assert.doesNotMatch(text, /工号|姓名|bearer|token|password|SELECT /i)
  return JSON.parse(text)
}
try {
  const root = await get([])
  assert.deepEqual(
    [root.count, root.weeks, root.hours, root.end, root.trips, root.leave, root.days.length],
    [1532, 1531, 39.76, '18:19', 641, 0.36, 11],
  )
  assert.equal(root.units.length, 5)
  let departments = 0
  for (const [i, u] of root.units.entries()) {
    const unit = await get([i])
    assert.deepEqual([unit.count, unit.weeks, unit.hours], [u.count, u.weeks, u.hours])
    assert.equal(
      unit.depts.reduce((s, g) => s + g.count, 0),
      u.count,
    )
    if (u.label === '集团本部') assert.deepEqual([unit.count, unit.masters], [372, 294])
    console.log('PASS unit', i + 1, 'headcount', unit.count, 'departments', unit.depts.length)
    for (const [j, d] of unit.depts.entries()) {
      if (!d.label) continue
      const dept = await get([i, j])
      assert.deepEqual([dept.count, dept.weeks, dept.hours], [d.count, d.weeks, d.hours])
      assert.equal(
        dept.days.every((day) => day.n <= dept.count && day.hours >= 0 && day.hours <= 24),
        true,
      )
      departments++
    }
  }
  assert.equal(await get([511], 503), null)
  console.log(
    'PASS 5 units and',
    departments,
    'named statistical departments. Rejected out-of-range index. No personnel identifiers.',
  )
} finally {
  await stop()
}
