import test from 'node:test'
import assert from 'node:assert/strict'
import { evidence } from '../src/evidence.ts'
import { career, proofLines, monthFacts, coverage, projectFacts } from '../src/reading.ts'
const role = (部门, 开始, 计至) => ({ 部门, 开始, 计至, 任职类型: '主要任职', 岗位: '保密专岗' })
const x = {
  date: '2026-12-19',
  person: {
    基本信息: { 姓名: '张甲', 工号: 'INVALID', 司龄整月: 83, 现岗整月: 10 },
    关键历练: {
      任职详情: [
        role('研发部', '2020-01-01', '2022-12-31'),
        role('研发部', '2022-01-01', '2022-12-31'),
        role('财务部', '2023-01-01', '2025-12-31'),
        role('研发部', '2026-01-01', '2027-01-01'),
        { ...role('私密', '2022-01-01', '2022-12-31'), 任职类型: '兼任' },
      ],
    },
    成就信息: {
      项目经历: [
        { 项目: '新系统上线（张甲保密）', 角色: '开发工程师', 起始: '2026-01-04', 截至: '2026-05-12', 小时: 50 },
      ],
    },
    能力素质: { 培训经历: [{ 技能: '保密事项回归用例设计', 日期: '2026-03-01', 学时: 4 }] },
  },
}
test('主职跨段复任按日去重，排除兼任和未来，保留连续阶段', () => {
  const c = career(x)
  assert.equal(c.部门数, 2)
  assert.equal(c.分部门累计[0].天数, 1096 + 353)
  assert.equal(c.连续阶段.length, 3)
  assert.equal(c.连续阶段[2].开始, '2026-01')
  assert.equal(c.分部门累计[1].约年, 3)
  assert.deepEqual(career({ date: x.date, person: {} }).连续阶段, [])
})
test('只发送通用分类，详细项目在本机可查', () => {
  const text = JSON.stringify(['service', 'history', 'results', 'cert'].map((id) => evidence(x, id)))
  assert.match(text, /研发/)
  assert.match(text, /开发工程师/)
  assert.doesNotMatch(text, /张甲|私密|保密|INVALID|财务部|研发部|新系统上线/)
  assert.match(proofLines(x, 'results').join(' '), /新系统上线/)
  assert.doesNotMatch(proofLines(x, 'grades').join(' '), /新系统上线/)
})
test('同人交集和未覆盖人数不能由两个总数相加推出', () => {
  const v = evidence({ org: [{}, {}, { 资格与360交集: 3 }], count: 14, qualified: 8, reviews: 6 }, 'coverage').数据
  assert.equal(v.仅资格登记人数, 5)
  assert.equal(v.仅测评登记人数, 3)
  assert.equal(v.两类均未登记人数, 3)
})
test('跨部门重叠需提示，缺失或逆序任期不补造', () => {
  const c = career({
    ...x,
    person: {
      关键历练: {
        任职详情: [
          role('研发部', '2024-02-29', '2025-01-01'),
          role('研发部', '2024-02-30', '2025-01-01'),
          role('销售部', '2024-12-31', '2025-12-31'),
          role('研发部', '2025-01-01', '2024-12-31'),
        ],
      },
    },
  })
  assert.equal(c.跨部门同期任职, true)
  assert.equal(c.未纳入段数, 2)
  assert.equal(c.部门数, 2)
})
test('无交集、越界数字、未来月份及项目不作为测算依据', () => {
  for (const both of [null, 7, -2])
    assert.equal(
      coverage({ org: [{}, {}, { 资格与360交集: both }], count: 8, qualified: 4, reviews: 4 }).仅测评登记人数,
      undefined,
    )
  assert.deepEqual(projectFacts({ ...x, date: '2026-02-01' }), {})
  const series = monthFacts({
    ...x,
    months: [{ 月份: '2026-12' }, { 月份: '2026-10', 人均项目小时: 0, 额外信息: '保密' }, { 月份: '2027-01' }],
  })
  assert.equal(series.length, 1)
  assert.equal(series[0].人均项目小时, 0)
  assert.equal(series[0].额外信息, undefined)
})
