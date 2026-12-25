import test from 'node:test'
import assert from 'node:assert/strict'
import { consecutiveReviews, employeeWorkPosition, organizationPosition } from '../src/insight-profile.ts'

test('单位和部门用各自同层中位数，集团加权值与中位数分开', () => {
  const group = {
    层级: '集团',
    月份: '2026-11',
    在册人数: 30,
    本科及以上: 20,
    四十岁以下: 18,
    年龄有效: 30,
    计划轮岗: 4,
    已轮岗: 2,
    工时人数: 30,
    工时: 4300,
    工作日: 500,
  }
  const type = (level, label, hours) => ({
    ...group,
    层级: level,
    单位: label,
    部门: level === '部门' ? label : null,
    在册人数: 10,
    工时人数: 10,
    年龄有效: 10,
    四十岁以下: 5,
    本科及以上: 7,
    工时: hours,
    工作日: 100,
  })
  const facts = {
    insightOrgBenchmarks: [
      group,
      type('单位', '甲', 700),
      type('单位', '乙', 840),
      type('单位', '丙', 910),
      type('部门', '甲', 730),
      type('部门', '乙', 770),
    ],
  }
  const state = { path: [], count: 30, facts }
  const all = organizationPosition(state, '2026-11')
  assert.equal(all.work, 120)
  assert.notEqual(all.group.work, all.work)
  const dept = organizationPosition(
    { ...state, count: 10, path: [0, 0], units: [{ label: '甲' }], depts: [{ label: '甲' }] },
    '2026-11',
  )
  assert.equal(dept.work, (730 + 770) / 14)
  assert.equal(dept.peers.length, 2)
  assert.equal(organizationPosition(state, '2026-10'), undefined)
})

test('年度记录缺档停止连续计算，工作投入只比较完整月的部门中位数', () => {
  const annual = [
    { 年度: 2025, 等级: '优秀' },
    { 年度: 2024, 等级: '良好' },
    { 年度: 2022, 等级: '优秀' },
  ]
  const months = [
    { 月份: '2026-09', 工时: 180, 工作日: 20 },
    { 月份: '2026-10', 工时: 180, 工作日: 20 },
    { 月份: '2026-11', 工时: 180, 工作日: 20 },
    { 月份: '2026-12', 工时: 20, 工作日: 2 },
  ]
  const peers = months.map((row) => ({ 月份: row.月份, 部门个人中位数: 112, 参照人数: 10 }))
  const x = { date: '2026-12-19', facts: { annual, months, insightEmployeeBenchmarks: peers } }
  assert.deepEqual(
    consecutiveReviews(x).run.map((row) => row.year),
    [2025, 2024],
  )
  assert.equal(consecutiveReviews(x).excellent, 1)
  assert.equal(employeeWorkPosition(x).latest.month, '2026-11')
  assert.equal(employeeWorkPosition(x).above, 3)
  const missing = { ...x, facts: { ...x.facts, annual: annual.filter((row) => row.年度 !== 2024) } }
  assert.equal(consecutiveReviews(missing).run.length, 1)
  assert.equal(consecutiveReviews(missing).missing, 2024)
})
