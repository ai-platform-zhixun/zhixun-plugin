import test from 'node:test'
import assert from 'node:assert/strict'
import { story } from '../src/employeeStory.ts'
const base = { date: '2026-12-19', person: { 基本信息: {}, 关键历练: {}, 能力素质: {}, 成就信息: {}, 工作投入: {} } }
test('empty records do not invent a career, grade or evaluation', () => {
  const s = story(base)
  assert.equal(s.roles.length, 0)
  assert.equal(s.annual.length, 0)
  assert.equal(s.tests.length, 0)
  assert.doesNotMatch(s.summary, /undefined|null|优秀|0 年/)
})
test('primary appointments, revocations and duplicate annual grades stay distinct', () => {
  const history = [
    { 开始: '2020-01-01', 岗位: '原岗', 任职类型: '主要任职' },
    { 开始: '2024-01-01', 岗位: '兼岗', 任职类型: '兼职任职' },
    { 开始: '2021-01-01', 岗位: '新岗', 任职类型: '主要任职' },
  ]
  const s = story({
    ...base,
    person: {
      ...base.person,
      关键历练: { 任职段: history },
      成就信息: {
        历年考核登记: [
          { 年度: 2023, 登记等级: '良好' },
          { 年度: 2023, 登记等级: '优秀' },
          { 年度: 2024, 登记等级: '称职' },
        ],
        奖惩明细: [
          { 日期: '2024-03-08', 类型: '奖励', 撤销: 'N' },
          { 日期: '2023-01-01', 类型: '惩戒', 撤销: 'Y' },
          { 类型: '奖励', 撤销: 'N' },
        ],
      },
    },
  })
  assert.deepEqual(
    s.roles.map((x) => x.岗位),
    ['新岗', '原岗'],
  )
  assert.equal(s.other.length, 1)
  assert.equal(s.awards.length, 1)
  assert.equal(s.penalties.length, 0)
  assert.equal(s.annual.length, 2)
  assert.equal(s.annual[0][1].length, 2)
  assert.equal(history[0].岗位, '原岗')
})
