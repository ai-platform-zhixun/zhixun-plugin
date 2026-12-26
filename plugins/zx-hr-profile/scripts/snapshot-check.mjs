// Windows local file acceptance. Never log names, rows or individual identifiers.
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
  assert.equal(b.cacheHit, false)
  assert.ok(isDeepStrictEqual(a.data, b.data), 'snapshot differs: ' + name)
  console.log(name, 'refresh', a.ms, 'ms, read', b.ms, 'ms')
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
  console.log('next page', sample.ms, 'ms')
  assert.ok(sample.data.entries[0].emp !== list.entries[0].emp)
  const scoped = await read({ ...req, segment: 3 })
  assert.ok(
    list.counts[3] === null && list.counts[4] === null && scoped.data.total === 0 &&
      scoped.data.entries.every((r) => r.rotation_due > list.date && r.rotation_due <= '2027-12-31'),
  )
  const org = await check('org', { path: [], tags: [] })
  assert.equal(org.org.length, 4)
  assert.equal(org.count, 1532)
  assert.equal(org.count, list.headcount)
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
  const details = [
    ...['structure', 'staffing', 'capability', 'workload'].map((detail) => ({ path: [unit, branch], detail })),
    ...['basic', 'career', 'competency', 'achievement', 'effort'].map((detail) => ({ employee: list.entries[0].emp, detail })),
  ]
  for (const req of details) {
    const result = (await read(req)).data
    assert.equal(result.detail, req.detail)
    assert.equal(result.revision, org.revision)
    assert.ok(Object.keys(result.facts).length)
  }
  const first = (await read({ path: [], tags: [0] })).data
  const second = (await read({ path: [], tags: [1] })).data
  const intersection = (await read({ path: [], tags: [1, 0] })).data
  const reversed = (await read({ path: [], tags: [0, 1] })).data
  assert.deepEqual(intersection.tags, [1, 0])
  assert.ok(intersection.count > 0 && intersection.count <= Math.min(first.count, second.count))
  assert.deepEqual(intersection.org, reversed.org)
  const search = (await read({ find: list.entries[0].emp })).data
  assert.ok(search.matches[0].code === list.entries[0].emp)
  console.log('PASS all nine dimensions, roster, refresh, isolated rows and identical returned data')
} finally {
  await release()
}
