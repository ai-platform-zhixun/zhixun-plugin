// Windows dev connector only. Never log names, rows or individual identifiers.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { apply } from '../dist/index.js'
let route, release
apply({
  effect(fn) {
    release = fn()
  },
  get(k) {
    if (k === 'connection')
      return {
        fetch: {
          register(r) {
            route = r
            return async () => {}
          },
        },
      }
  },
})
async function read(body) {
  const start = performance.now()
  const response = await route.fetch(
    new Request('http://localhost' + route.path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  assert.equal(response.status, 200)
  const { cacheHit, ...data } = await response.json()
  return { cacheHit, ms: Math.round(performance.now() - start), data }
}
async function check(name, body) {
  const a = await read({ ...body, refresh: true })
  const b = await read(body)
  assert.equal(a.cacheHit, false)
  assert.equal(b.cacheHit, true)
  assert.ok(isDeepStrictEqual(a.data, b.data), 'snapshot differs: ' + name)
  console.log(name, 'refresh', a.ms, 'ms, hit', b.ms, 'ms')
  return b.data
}
try {
  const req = {
    op: 'directory',
    unit: '',
    dept: '',
    q: '',
    sort: 'organization',
    desc: false,
    tags: [],
    segment: 0,
    page: 0,
  }
  const list = await check('directory', req)
  if (process.env.HR_IDLE_CHECK === '1') {
    await new Promise((resolve) => setTimeout(resolve, 24000))
  }
  const sample = await read({ ...req, page: 1 })
  console.log('next page', sample.ms, 'ms, hit', sample.cacheHit)
  assert.ok(sample.cacheHit && sample.data.entries[0].emp !== list.entries[0].emp)
  const scoped = await read({ ...req, segment: 3 })
  assert.ok(
    scoped.cacheHit &&
      scoped.data.total === list.counts[3] &&
      scoped.data.entries.every((r) => r.rotation_due > list.date && r.rotation_due <= '2027-12-31'),
  )
  const org = await check('org', { path: [], tags: [] })
  assert.equal(org.org.length, 4)
  const person = await check('employee', { employee: list.entries[0].emp })
  for (const group of ['基本信息', '关键历练', '成就信息', '能力素质', '工作投入'])
    assert.ok(person.person[group], group)
  const other = await read({ employee: list.entries[1].emp })
  assert.ok(other.data.person.基本信息.工号 === list.entries[1].emp && other.data.scope !== person.scope)
  const unit = org.units.findIndex((x) => x.label === '集团本部')
  const hq = await read({ path: [unit], tags: [] })
  const branch = hq.data.depts.findIndex((x) => x.label === '交易部')
  const members = await check('roster', { path: [unit, branch], tags: [], roster: true })
  assert.equal(members.roster.length, hq.data.depts[branch].count)
  console.log('PASS all nine dimensions, roster, refresh, isolated rows and identical returned data')
} finally {
  await release()
}
