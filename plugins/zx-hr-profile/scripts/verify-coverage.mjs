import { apply } from '../dist/index.js'
import { forKind, groups } from '../src/studio.ts'
import { evidence } from '../src/evidence.ts'
import assert from 'node:assert/strict'
let api, stop
apply({
  effect: (f) => {
    stop = f()
  },
  get: (k) =>
    k === 'connection'
      ? {
          fetch: {
            register(r) {
              api = r
              return async () => {}
            },
          },
        }
      : null,
})
async function get(body) {
  const r = await api.fetch(
    new Request('http://localhost' + api.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  assert.equal(r.status, 200)
  return await r.json()
}
try {
  const org = (path, detail) => get({ path, tags: [], detail })
  const group = await org([])
  assert.equal(group.trips, 3322)
  assert.equal(
    group.units.reduce((n, u) => n + u.count, 0),
    group.count,
  )
  assert.equal(group.rollups.length, 1)
  const combined = await org([group.rollups[0].index])
  assert.equal(combined.count, 512)
  assert.equal(
    combined.depts.reduce((n, r) => n + r.count, 0),
    512,
  )
  assert.equal(combined.depts.filter((r) => r.label.endsWith(' / 综合管理部')).length, 2)
  const d = combined.depts.findIndex((r) => r.label.endsWith(' / 业务创新部'))
  const aggregatePath = [group.rollups[0].index, d]
  const detail = await org(aggregatePath)
  assert.equal(detail.count, (await get({ path: aggregatePath, tags: [], roster: true })).roster.length)
  assert.equal(detail.facts.chain.length, 1)
  assert.equal(group.facts.year[0].休假, 12909.5)
  assert.equal(group.facts.summary[0].技能人数, 1269)
  assert.equal(group.facts.summary[0].技能条数, 2627)
  assert.equal(group.facts.branches.length, 16)
  assert.equal(group.facts.summary[0].部门数, 76)
  assert.equal(
    group.facts.leaders.reduce((n, r) => n + r.人数, 0),
    150,
  )
  assert.equal(
    group.facts.management.reduce((n, r) => n + r.人数, 0),
    30,
  )
  assert.deepEqual(
    group.facts.future.filter((r) => r.事项 === '计划轮岗').map((r) => r.人数),
    [3, 132],
  )
  assert.equal((await org([], 'workload')).facts.closing.length, 76)
  const check = (x, want) =>
    assert.deepEqual([x.count, ...['党员含预备', '男', '女'].map((k) => x.facts.summary[0][k])], want)
  check(group, [1532, 502, 900, 632])
  const idx = group.units.findIndex((g) => g.label === '集团本部')
  const head = await org([idx])
  check(head, [372, 205, 222, 150])
  for (const [name, want] of [
    ['交易部', [14, 9, 8, 6]],
    ['商品一部', [40, 18, 27, 13]],
  ]) {
    const path = [idx, head.depts.findIndex((g) => g.label === name)]
    const x = await org(path)
    check(x, want)
    for (const detail of ['structure', 'staffing', 'capability', 'workload']) {
      const v = await org(path, detail)
      assert.equal(v.revision, x.revision)
      assert.equal(v.facts.teams[0].人数, x.count)
    }
    assert.equal((await org(path)).revision, x.revision)
    assert.equal((await get({ path, tags: [], roster: true })).roster.length, x.count)
  }
  for (const name of ['业务创新部', '综合管理部']) {
    const leaders = []
    for (const term of ['物业管理', '商务运营']) {
      const i = group.units.findIndex((g) => g.label.includes(term))
      const unit = await org([i])
      const x = await org([i, unit.depts.findIndex((g) => g.label === name)])
      assert.equal(x.facts.chain.length, 1)
      const member = (await get({ path: x.path, tags: [], roster: true })).roster
      assert.equal(member.find((r) => r.rank === 0)?.name, x.facts.chain[0].总监)
      assert.equal(member.find((r) => r.rank === 1)?.name, x.facts.chain[0].副总监)
      leaders.push(x.facts.chain[0])
    }
    for (const k of ['分管', '总监', '副总监']) {
      assert.ok(leaders.every((r) => r[k]))
      assert.notEqual(leaders[0][k], leaders[1][k])
    }
  }
  const employee = (await get({ find: process.env.HR_SAMPLE })).matches.find(
    (r) => r.dept === process.env.HR_DEPT,
  ).code
  const x = await get({ employee })
  assert.equal(x.person.工作投入.年内已完成出差次数, 8)
  assert.equal(x.person.工作投入.休假天数, 11)
  assert.equal(x.months.at(-1).人均有效小时, 168.08)
  assert.equal(x.facts.months.find((r) => r.月份 === '2026-11').工时, 168.08)
  assert.equal((await get({ employee, detail: 'effort' })).facts.journeys.length, 8)
  console.log('PASS four cohorts, two pairs of namesakes, roster, skills, extended schedule and fixed revisions')
} finally {
  await stop()
}
