import assert from 'node:assert/strict'
import test from 'node:test'
import { crossDimensionInsight } from '../src/cross-dimension-insight.ts'

const snapshot = { date: '2026-12-19', version: 'V1.3-20261219', edition: 'simulation', tags: [] }
const dimensions = report => [...new Set(report.groups.flatMap(g => g.findings.flatMap(f => f.dimensions)))].sort()
const prose = report => report.groups.flatMap(g => g.findings.map(f => f.text)).join(' ')
const group = {
  月份: '2026-11', 层级: '集团', 在册人数: 100, 本科及以上: 80, 四十岁以下: 55,
  年龄有效: 100, 计划轮岗: 10, 已轮岗: 2, 工时人数: 90, 工时: 11800, 工作日: 1400,
}
const department = (label, hours) => ({
  ...group, 层级: '部门', 单位: '集团本部', 部门: label, 在册人数: 20, 本科及以上: 15,
  四十岁以下: 13, 年龄有效: 20, 计划轮岗: 4, 已轮岗: 1, 工时人数: 18, 工时: hours, 工作日: 200,
})

test('部门综合解读覆盖四维，分列集团构成与同层工时参照', () => {
  const x = {
    ...snapshot, path: [0, 0], units: [{ label: '集团本部' }], depts: [{ label: '部门甲' }],
    count: 20, status: { 在岗: 18 }, org: [{}, { 轮岗与预计退休交集: 1 }],
    facts: {
      months: [
        { 月份: '2026-10', 工时: 1400, 工作日: 180 },
        { 月份: '2026-11', 工时: 1680, 工作日: 200, 培训人数: 11, 项目人数: 14, 同月培训项目人数: 8 },
      ],
      insightOrgBenchmarks: [group, department('部门甲', 1680), department('部门乙', 1610)],
    },
  }
  const report = crossDimensionInsight(x,true)
  assert.deepEqual(dimensions(report), [1,2,3,4])
  assert.match(prose(report), /75\.0%，集团整体为 80\.0%，低 5 个百分点/)
  assert.match(prose(report), /120\.0%，集团内部门中位数为 117\.5%，高 2\.5 个百分点/)
  assert.match(prose(report), /培训 11 人.*参与项目 14 人/s)
  assert.match(report.summary, /交接|接手/)
  assert.equal(crossDimensionInsight(x,false), undefined)
  assert.equal(crossDimensionInsight({...x, tags:[1]},true), undefined)
  assert.equal(crossDimensionInsight({...x, path:[]},true), undefined)
})

test('员工优势和发展项连接五维，按有效样本与同部门比较', () => {
  const x = {
    ...snapshot, path:[],
    person: { 基本信息: { 部门:'示例部门', 登记岗位:'复核专员' }, 关键历练: {} },
    facts: {
      months: [{ 月份:'2026-11', 工时:167.91, 工作日:20 }],
      projects: [{ 项目:'盘中价差监测指标完善', 分工:'专业复核', 进度:'进行中' }],
      annual: ['2022','2023','2024','2025'].map(年度=>({年度,等级:'良好'})),
      insightEmployeeBenchmarks: [{ 月份:'2026-11', 部门个人中位数:117, 参照人数:15 }],
    },
  }
  const report = crossDimensionInsight(x,true)
  assert.deepEqual(dimensions(report), [1,2,3,4,5])
  assert.match(prose(report), /专业复核/)
  assert.match(prose(report), /上级 3 人反馈.*同级 5 人反馈/s)
  assert.match(prose(report), /影响交付的疑点应及时升级/)
  assert.match(prose(report), /119\.9%，同部门其他员工中位数为 117\.0%，高 2\.9 个百分点/)
  assert.equal(crossDimensionInsight({...x, facts:{}},true), undefined)
})

test('1.3 没有分角色反馈，仍能从面谈要点核查五维，不能推断评价', () => {
  const x = {
    ...snapshot, model:'1.3', path:[],
    person:{ 基本信息:{ 登记岗位:'项目经理', 现岗整月:12 }, 关键历练:{} },
    facts:{
      months:[{ 月份:'2026-11', 工时:168, 工作日:20 }],
      annual:[{ 年度:'2025', 等级:'良好' }],
      skills:[{ 技能:'调度', 等级:'掌握' }],
    },
  }
  const report = crossDimensionInsight(x,true)
  assert.deepEqual(dimensions(report), [1,2,3,4,5])
  assert.match(prose(report), /调度/)
  assert.match(prose(report), /分角色反馈未登记/)
  assert.doesNotMatch(prose(report), /上级 . 人|下级 . 人|同级 . 人|undefined/)
  assert.equal(crossDimensionInsight({...x, facts:{}},true), undefined)
})
