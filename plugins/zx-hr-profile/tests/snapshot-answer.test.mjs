import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshotAnswer } from '../src/snapshot-answer.ts'
import { layers } from '../src/leadership.ts'

test('岗位名称不覆盖当前部门的登记负责人', () => {
  const staff = [
    { post: '经理', rank: 0 },
    { post: '顾问', rank: 1 },
    { post: '副主任', rank: 2 },
  ]
  assert.deepEqual(
    layers(staff),
    staff.map((v) => [v]),
  )
})
test('答复限定当前组织或员工，年内和完整月用各自的快照', () => {
  const x = {
    date: '2026-12-19',
    count: 12,
    path: [],
    leave: 1.25,
    facts: {
      year: [{ 出差: 9, 休假: 15, 年假: 10 }],
      summary: [{ 党员含预备: 7, 男: 6, 女: 6 }],
      months: [{ 月份: '2026-11', 工时: 166.55 }],
    },
  }
  assert.match(snapshotAnswer(x, '今年出差几次？').join(''), /9 次/)
  assert.match(snapshotAnswer(x, '年内休假多少天').join(''), /15 天/)
  assert.match(snapshotAnswer(x, '党员有多少人').join(''), /7 人/)
  assert.equal(snapshotAnswer(x, '请按部门比较年内出差次数'), undefined)
  assert.equal(snapshotAnswer(x, '去年出差了几次'), undefined)
  assert.equal(snapshotAnswer(x, '交易部有几名党员'), undefined)
  assert.equal(snapshotAnswer(x, '调整排班有哪些建议'), undefined)
  const emp = { ...x, person: {} }
  assert.match(snapshotAnswer(emp, '11月有效工时是多少').join(''), /166.55 小时/)
  assert.equal(snapshotAnswer(emp, '党员有多少人'), undefined)
})

test('按缓存总数分解，不用四舍五入的人均值倒推总量', async () => {
  const { hoursComparison } = await import('../src/reading.ts')
  const months = ['2026-10', '2026-11'].map((月份) => ({ 月份, 记录人数: 1000, 人均工作日: 20, 人均有效小时: 160 }))
  const x = {
    date: '2026-12-19',
    months,
    facts: { months: months.map(({ 月份 }, i) => ({ 月份, 人数: 1000, 工作日: 20000, 工时: 160000 + i * 4 })) },
  }
  assert.equal(hoursComparison(x).总小时变化约, 4)
})
