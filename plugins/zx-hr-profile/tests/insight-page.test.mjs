import test from 'node:test'
import assert from 'node:assert/strict'
import { insightReport, insightTopics } from '../src/insight-page.ts'

const org = {
  edition: 'simulation',
  version: 'P1-20261219.1',
  date: '2026-12-19',
  path: [],
  tags: [],
  units: [],
  depts: [],
  count: 10,
  status: { 在岗: 9, 出差: 1 },
  org: [{}, { 快照次日至次年末计划轮岗人数: 2, 未来三年预计退休人数: 1, 轮岗与预计退休交集: 0 }],
  facts: {
    months: [
      { 月份: '2026-10', 工时: 100, 工作日: 10 },
      { 月份: '2026-11', 工时: 120, 工作日: 12 },
      { 月份: '2026-12', 工时: 999, 工作日: 2 },
    ],
    learning: [{ 培训: 8, 项目: 9, 两者: 7 }],
  },
}
const single = {
  ...org,
  person: {
    基本信息: { 登记岗位: '测试岗', 现岗整月: 0 },
    关键历练: { 任职详情: [] },
    成就信息: { 项目经历: [] },
    能力素质: { 测评指标: [] },
  },
  facts: {},
}
test('完整月工时分母和真实零值可回查，月内数据不参与', () => {
  const a = insightReport(org, '全景', false)
  assert.match(a.lines.join(''), /20\.00%/)
  assert.doesNotMatch(JSON.stringify(a), /999|NaN|undefined|Infinity/)
  assert.equal(a.cards.find((c) => c.title.includes('重合')).value, '0')
  assert.match(insightReport(org, '编制与缺口', false).notice, /核准编制/)
  assert.deepEqual(
    insightReport({ ...org, tags: [1] }, '编制与缺口', true),
    insightReport({ ...org, tags: [1] }, '编制与缺口', false),
  )
})
test('演示独立于原始数据，过期快照与筛选不注入额外字段', () => {
  const before = JSON.stringify(org)
  assert.ok(insightReport(org, '编制与缺口', true).cards.some((c) => c.title.includes('编制')))
  assert.equal(JSON.stringify(org), before)
  for (const x of [
    { ...org, date: '2026-11-01' },
    { ...org, edition: 'live' },
  ])
    assert.deepEqual(insightReport(x, '编制与缺口', true), insightReport(x, '编制与缺口', false))
})
test('工时箭头仅标注同口径月份间的实际变化', () => {
  const report = (previous, current, previousMonth = '2026-10') => insightReport({
    ...org,
    facts: { months: [
      { 月份: previousMonth, 工时: previous, 工作日: 10 },
      { 月份: '2026-11', 工时: current, 工作日: 10 },
      { 月份: '2026-12', 工时: 999, 工作日: 2 },
    ] },
  }, '工作投入', false)
  const total = r => r.cards.find(c => c.title === '11 月有效工时')
  assert.equal(total(report(100, 120)).direction, 'up')
  assert.equal(total(report(100, 90)).direction, 'down')
  assert.equal(total(report(100, 100)).direction, undefined)
  assert.equal(total(report(100, 100.0001)).direction, undefined)
  assert.equal(total(report(0, 100)).direction, undefined)
  assert.equal(total(report(100, 120, '2026-09')).direction, undefined)
  assert.equal(report(100, 120).cards.find(c => c.title === '折算饱和度').direction, undefined)
})
test('任意员工或组织缺项不串用演示对象，所有主题可读且依据完整', () => {
  for (const x of [
    org,
    single,
    { ...org, org: [], facts: {} },
    { ...single, facts: { months: [{ 月份: '2026-11', 工时: 5, 工作日: 0 }] } },
  ])
    for (const mode of [true, false])
      for (const title of insightTopics(!!x.person)) {
        const r = insightReport(x, title, mode)
        assert.ok(r.lines.length || r.notice)
        assert.ok(r.cards.length <= 4)
        for (const c of r.cards) assert.ok(c.details.length > 0)
        assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|Infinity|\[object Object\]/)
      }
  assert.match(insightReport(single, '考核与 360', false).notice, /360/)
  assert.doesNotMatch(JSON.stringify(insightReport(single, '全景', true)), /91\.4|样本质量|价差|1532|1,532/)
})
