import { apply } from '../dist/index.js'
import assert from 'node:assert/strict'
let api, release
apply({
  get: () => ({
    fetch: {
      register: (r) => {
        api = r
        return async () => {}
      },
    },
  }),
  effect: (f) => (release = f()),
})
async function get(body) {
  const res = await api.fetch(
    new Request('http://localhost' + api.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  assert.equal(res.status, 200)
  return res.json()
}
try {
  const x = await get({ path: [] })
  assert.deepEqual(
    [x.org[1].快照次日至次年末计划轮岗人数, x.org[1].截至次年末计划轮岗人数, x.org[2].资格与360交集],
    [135, 822, 71],
  )
  assert.ok(x.units.every((u) => u.weekdays.length === 5 && u.box.length === 5))
  const y = await get({ path: [], tags: [8, 9] })
  assert.deepEqual([y.count, y.qualified, y.reviews], [71, 71, 71])
  console.log('PASS rotation, overlap, weekday averages, quartiles')
  const people = await get({ find: '' })
  assert.equal(people.matches.length, 12)
  for (const { code } of people.matches.slice(0, 3)) {
    const found = await get({ find: code })
    assert.equal(found.matches[0].code, code)
    const v = await get({ employee: code })
    assert.ok(v.person.基本信息.工号 === code)
    assert.equal(Object.keys(v.person).length, 5)
  }
  console.log('PASS exact identity lookup and five dimensions on three virtual records')
} finally {
  await release()
}
