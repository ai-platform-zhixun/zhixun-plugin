import test from 'node:test'
import assert from 'node:assert/strict'
import { compute, expose, validSet } from '../src/explore.ts'
import { fields, offered } from '../src/dimensions.ts'
import { groups, restore, standard } from '../src/studio.ts'

const spec = (metric, calc = 'value', patch = {}) => ({
  by: 'field',
  metric,
  calc,
  order: 'desc',
  limit: 0,
  chart: 'bar',
  ...patch,
})
const org = {
  count: 10,
  path: [],
  tags: [],
  org: [
    { 岗位人数前十: { 临时岗位: 4, 另一个: 2 } },
    { 快照次日至次年末计划轮岗人数: 1, 截至次年末计划轮岗人数: 7 },
    {},
    {},
  ],
  status: { 在岗: 8, 出差: 2 },
  days: [],
}
const person = {
  path: [],
  tags: [],
  person: {
    基本信息: { 司龄整月: 71, 现岗整月: 14 },
    关键历练: {
      任职段: [
        { 任职类型: '主职', 岗位: '敏感甲' },
        { 任职类型: '主职', 岗位: '敏感乙' },
      ],
    },
    能力素质: { 测评登记: { 分项: [] } },
    成就信息: {
      历年考核登记: [
        { 年度: 2024, 条数: 2 },
        { 年度: 2023, 条数: 1 },
      ],
    },
    工作投入: {},
  },
  days: [],
}
test('every non-hour source group has a local analytical measure', () => {
  for (const k of ['org', 'person'])
    for (const id of groups(k).slice(0, -1).flat())
      assert.ok(
        Object.values(fields).some((f) => f.id === id),
        id,
      )
})
test('shares use the full scope, preserve original units and keep role labels local', () => {
  const r = compute(org, spec('jobs', 'share', { limit: 1 }))
  assert.deepEqual([r.rows[0].value, r.rows[0].raw, r.rows[0].base], [40, 4, 10])
  assert.doesNotMatch(JSON.stringify(expose(r)), /临时岗位|另一个/)
  assert.equal(compute(org, spec('rotationGap')).rows[0].value, 6)
  assert.throws(() => compute({ ...org, count: 0 }, spec('jobs', 'share')))
  assert.throws(() => compute(org, spec('service')))
})
test('career counts, month differences and grade counts use the requested aggregation', () => {
  assert.equal(compute(person, spec('roles')).rows[0].value, 2)
  assert.equal(compute(person, spec('service', 'medianGap')).rows[0].value, 28.5)
  assert.equal(compute(person, spec('gradeYears', 'delta', { order: 'natural', chart: 'table' })).rows[0].value, 1)
  assert.ok(!offered(person).some((f) => f.metric === 'assessments'))
  assert.throws(() => compute(person, spec('service', 'share')))
})
test('plans validate scope, reject stale charts and extra fields, and restore computation only', () => {
  const q = spec('status')
  assert.ok(restore({ ...standard('org', 2), queries: [q] }, 'org'))
  assert.ok(!validSet([q], true))
  assert.ok(!validSet([{ ...q, secret: 'name' }], false))
  assert.ok(!validSet([{ ...q, metric: 'constructor' }], false))
  assert.ok(!validSet([{ ...q, chart: 'line' }], false))
})
import { queryReport } from '../src/logic.ts'
import { workload } from '../src/portrait.ts'
test('report respects the new scope and excludes missing hours from the mean', () => {
  const q = spec('jobs', 'share')
  assert.match(queryReport(org, [q]).join(' '), /40%/)
  assert.match(queryReport({ ...org, count: 20 }, [q]).join(' '), /20%/)
  assert.doesNotMatch(queryReport(person, [q]).join(' '), /临时岗位/)
  assert.equal(workload([{ hours: null }, { hours: 35 }, { hours: 40 }, { hours: 45 }, { hours: 60 }]).mean, 45)
  assert.equal(workload([]).mean, null)
})
