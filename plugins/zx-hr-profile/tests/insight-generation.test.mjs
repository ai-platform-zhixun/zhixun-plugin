import assert from 'node:assert/strict'
import test from 'node:test'
import { generateInsightPlot, generationDelay } from '../src/insight-generation.ts'

const benchmark = (level, unit, dept, count, hours, workdays) => ({
  月份: '2026-11',
  层级: level,
  单位: unit,
  部门: dept,
  在册人数: count,
  本科及以上: count,
  四十岁以下: count,
  年龄有效: count,
  计划轮岗: 0,
  已轮岗: 0,
  工时人数: count,
  工时: hours,
  工作日: workdays,
})

test('同一问题按范围生成不同工时图，只有已开放范围有下钻路径', () => {
  const facts = {
    months: [
      { 月份: '2026-11', 工时: 4450, 工作日: 600 },
      { 月份: '2026-12', 工时: 300, 工作日: 10 },
    ],
    insightOrgBenchmarks: [
      benchmark('集团', null, null, 30, 4450, 600),
      benchmark('单位', '集团本部', null, 20, 2850, 400),
      benchmark('单位', '演示子公司', null, 10, 1600, 200),
      benchmark('部门', '集团本部', '部门甲', 10, 1400, 200),
      benchmark('部门', '集团本部', '部门乙', 10, 1450, 200),
    ],
  }
  const group = {
    facts,
    date: '2026-12-19',
    path: [],
    tags: [],
    count: 30,
    units: [
      { label: '集团本部', count: 20 },
      { label: '演示子公司', count: 10 },
    ],
    depts: [
      { label: '部门甲', count: 10 },
      { label: '部门乙', count: 10 },
    ],
  }
  const top = generateInsightPlot(group, '集团整体', '工作投入', true)
  assert.deepEqual(
    top.rows.map((row) => row.path),
    [[1], [0]],
  )
  assert.match(top.period, /^2026 年 11 月/)
  const branch = generateInsightPlot({ ...group, path: [0], count: 20 }, '集团本部', '工作投入', true)
  assert.deepEqual(
    branch.rows.map((row) => row.path),
    [
      [0, 0],
      [0, 1],
    ],
  )
  const filtered = generateInsightPlot({ ...group, tags: [1] }, '集团整体', '工作投入', true)
  assert.ok(filtered.rows.every((row) => !row.path))
  assert.equal(filtered.benchmark, undefined)
  assert.ok(Object.values(generationDelay).every((ms) => ms >= 1000 && ms <= 2000))
})

test('出差问题提供同月每百人次数，员工工时图保留缺少参照的月份', () => {
  const travel = {
    path: [],
    date: '2026-12-19',
    tags: [],
    facts: {
      months: [{ 月份: '2026-11', 出差次数: 20 }],
      insightPeers: [
        { 单位: '甲公司', 部门: null, 月份: '2026-11', 月记录人数: 100, 出差记录人数: 100, 出差次数: 20 },
        { 单位: '甲公司', 部门: '甲部门', 月份: '2026-11', 月记录人数: 20, 出差记录人数: 20, 出差次数: 10 },
      ],
    },
  }
  const chart = generateInsightPlot(travel, '集团整体', '出差与调配', true)
  assert.equal(chart.unit, '次 / 百人')
  assert.equal(chart.rows[0].value, 50)
  assert.equal(chart.benchmark.value, 20)
  const employee = {
    path: [],
    date: '2026-12-19',
    person: {},
    facts: {
      months: [{ 月份: '2026-11', 工时: 170, 工作日: 20 }],
      insightEmployeeBenchmarks: [],
    },
  }
  assert.equal(generateInsightPlot(employee, '员工甲', '工作投入', true).rows[0].comparison, undefined)
})

test('同一工作投入专题中，问增量原因和问组间差异生成不同图表', () => {
  const x = {
    path: [],
    date: '2026-12-19',
    tags: [],
    facts: {
      months: [
        { 月份: '2026-10', 工时: 800, 工作日: 100 },
        { 月份: '2026-11', 工时: 1020, 工作日: 120 },
      ],
    },
  }
  const reasons = generateInsightPlot(x, '集团整体', '工作投入', true, '工时为什么变化？')
  const compared = generateInsightPlot(x, '集团整体', '工作投入', true, '各单位的工时饱和度差多少？')
  assert.equal(reasons.title, '总工时增量由什么带来')
  assert.deepEqual(
    reasons.rows.map((row) => row.value),
    [160, 60],
  )
  assert.notEqual(reasons.title, compared.title)
  assert.match(reasons.note, /对应累计工作日变化/)
})
