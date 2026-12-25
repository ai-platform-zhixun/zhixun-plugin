import test from 'node:test'
import assert from 'node:assert/strict'
import { insightReport } from '../src/insight-page.ts'
import { readNamedWorkload, readPeerWorkload } from '../src/insight-workload.ts'

const month = '2026-11'
const peer = (unit, department, hours, trips, extra = {}) => ({
  月份: month,
  单位: unit,
  部门: department,
  月记录人数: 20,
  工时人数: 20,
  工作日: 400,
  工时: hours,
  出差记录人数: 20,
  出差次数: trips,
  ...extra,
})
const employee = {
  月份: month,
  姓名: '演示员工甲',
  工时: 180,
  工作日: 20,
  部门记录人数: 20,
  部门饱和度: 120,
  上月工时: 144,
  上月工作日: 18,
}
const scope = {
  path: [0, 0],
  date: '2026-12-19',
  version: 'P1-20261219.1',
  edition: 'simulation',
  tags: [],
  count: 20,
  units: [{ label: '集团本部', count: 20 }],
  depts: [],
  facts: {
    months: [{ 月份: month, 工时: 3360, 工作日: 400, 出差次数: 7 }],
    insightPeople: [employee],
  },
}

test('跨单位和部门按同月有效样本核算，出差率与总次数分列', () => {
  const result = readPeerWorkload(
    {
      path: [],
      facts: {
        insightPeers: [
          peer('示例单位甲', null, 3500, 12),
          peer('示例单位乙', null, 3200, 8),
          peer('示例单位甲', '频次较高部门', 3600, 14),
          peer('示例单位乙', '低覆盖部门', 4500, 50, { 工时人数: 11, 出差记录人数: 11 }),
          peer('示例单位乙', '旧月部门', 4400, 52, { 月份: '2026-10' }),
        ],
      },
    },
    month,
    118,
  )
  assert.equal(result.byUnit[0].unit, '示例单位甲')
  assert.equal(result.unitLow.unit, '示例单位乙')
  assert.equal(result.elevated[0].unit, '示例单位甲')
  assert.deepEqual(
    result.byDepartment.map((row) => row.department),
    ['频次较高部门'],
  )
  assert.equal(result.travelRate, 50)
  assert.equal(result.frequent[0].rate, 70)
  assert.equal(result.tripVolume[0].trips, 14)
})

test('只在固定部门和当月基准一致时展示员工姓名及可回查记录', () => {
  assert.deepEqual(readNamedWorkload({ ...scope, path: [] }, month, 120), [])
  assert.deepEqual(readNamedWorkload({ ...scope, path: [0] }, month, 120), [])
  assert.deepEqual(readNamedWorkload({ ...scope, path: [0, 3] }, month, 120), [])
  assert.deepEqual(readNamedWorkload({ ...scope, tags: [1] }, month, 120), [])
  assert.deepEqual(readNamedWorkload(scope, '2026-12', 120), [])
  assert.deepEqual(readNamedWorkload(scope, month, 121), [])
  assert.deepEqual(
    readNamedWorkload(
      {
        ...scope,
        facts: { insightPeople: [{ ...employee, 工作日: 7, 工时: 90 }] },
      },
      month,
      120,
    ),
    [],
  )
  const report = insightReport(scope, '全景', true)
  assert.match(report.lines.join(''), /演示员工甲/)
  assert.match(report.watch[0].basis.details.join(''), /180.00 小时 \/ 20 工作日/)
  assert.doesNotMatch(JSON.stringify(insightReport({ ...scope, tags: [1] }, '全景', true)), /演示员工甲/)
})
