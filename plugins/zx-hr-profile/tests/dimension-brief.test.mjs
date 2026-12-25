import test from 'node:test'
import assert from 'node:assert/strict'
import { dimensionBrief, suitableReading } from '../src/dimension-brief.ts'

test('按当前人的经历撰写，培训不等于负责，未完事项不作成果', () => {
  const x = {
    date: '2026-12-19',
    person: {
      基本信息: { 姓名: '赵宁', 司龄整月: 125, 现岗整月: 7, 登记岗位: '运营专员' },
      关键历练: {
        任职详情: [
          { 任职类型: '主要任职', 部门: '运营部', 开始: '2026-05-01' },
          { 任职类型: '主要任职', 部门: '客服部', 开始: '2016-07-01' },
        ],
      },
      成就信息: {
        任务登记: [
          { 任务名称: '已交表格', 状态: '已完成', 完成日: '2026-10-01', 角色: '经办人' },
          { 任务名称: '待办表格', 状态: '待办' },
        ],
      },
    },
    facts: { courses: [{ 主题: '客户服务', 日期: '2026-01-01' }] },
  }
  const brief = (i, h) => dimensionBrief(x, i, h)
  assert.match(brief(1, false).title, /赵宁/)
  assert.match(brief(2, true).analysis, /客服部/)
  assert.doesNotMatch(JSON.stringify(brief(3, true)), /价差|独立负责/)
  assert.match(brief(4, true).title, /已交表格/)
  assert.doesNotMatch(brief(4, true).analysis, /待办表格/)
  assert.equal(brief(5, false).advice, '')
})
test('缺失和无变化都不虚构建议，同一人不按两个空缺汇报', () => {
  const org = {
    date: '2026-12-19',
    count: 8,
    org: [{}, { 轮岗与预计退休交集: 1, 快照次日至次年末计划轮岗人数: 2 }],
    retire: 1,
    path: [],
    units: [],
    facts: {},
  }
  assert.match(dimensionBrief(org, 0, false).title, /1人/)
  assert.doesNotMatch(JSON.stringify(dimensionBrief(org, 0, true)), /空缺|接不上/)
  for (const hr of [true, false]) for (const tab of [1, 3, 4]) assert.equal(dimensionBrief(org, tab, hr).advice, '')
  assert.equal(suitableReading({ title: '已参加培训', analysis: '经过培训', advice: '建议核对资料' }), false)
  assert.equal(suitableReading({ title: '已参加培训', analysis: '经过培训', advice: '建议进一步核实' }), false)
})
test('跨月工时比较不受未结束月份影响，工作日与日均分别解释', () => {
  const person = {
    date: '2026-12-19',
    person: { 基本信息: { 姓名: '小林' } },
    facts: {
      months: [
        { 月份: '2026-10', 工作日: 18, 工时: 144 },
        { 月份: '2026-11', 工作日: 20, 工时: 160 },
        { 月份: '2026-12', 工作日: 1, 工时: 14 },
      ],
    },
  }
  const r = dimensionBrief(person, 5, false)
  assert.match(r.title, /2天/)
  assert.match(r.analysis, /16小时/)
  assert.equal(r.advice, '')
  person.facts.months[1].工作日 = 0
  assert.doesNotMatch(JSON.stringify(dimensionBrief(person, 5, true)), /NaN|Infinity|2天/)
})

test('总结说明专业判断和历年变化，练习与分工仅放在关注中', () => {
  const x = {
    date: '2026-12-19',
    person: {
      基本信息: { 姓名: '林岚' },
      成就信息: {
        项目经历: [{ 项目: '区域价差统计方法研究', 角色: '研究分析', 起始: '2025-08-01' }],
      },
    },
    facts: {
      annual: [
        { 年度: 2023, 等级: '良好' },
        { 年度: 2024, 等级: '良好' },
        { 年度: 2025, 等级: '优秀' },
      ],
      courses: [{ 日期: '2025-01-01', 主题: '样本质量评估' }],
      skills: [
        { 技能: '样本质量评估', 等级: '掌握' },
        { 技能: '研究报告撰写', 等级: '掌握' },
      ],
    },
  }
  const skill = dimensionBrief(x, 3, false)
  assert.doesNotMatch(skill.title, /可以让|练习|先挑|下一步/)
  assert.match(skill.title, /价格|价差|报价/)
  assert.match(dimensionBrief(x, 4, false).title, /连续2年.*良好.*优秀/)
  x.facts.annual[0].年度 = 2022
  assert.doesNotMatch(dimensionBrief(x, 4, true).title, /连续2年/)
})
test('组织日均与达到时长的人数分别解读，不把长工时当加班', () => {
  const x = {
    date: '2026-12-19',
    months: [
      { 月份: '2026-10', 记录人数: 30, 人均有效小时: 160, 人均工作日: 20 },
      { 月份: '2026-11', 记录人数: 30, 人均有效小时: 180, 人均工作日: 22 },
    ],
    facts: {
      months: [
        { 月份: '2026-10', 人数: 30, 工时: 4800, 工作日: 600, 达标组: 3 },
        { 月份: '2026-11', 人数: 30, 工时: 5400, 工作日: 660, 达标组: 8 },
      ],
    },
  }
  const r = dimensionBrief(x, 4, true)
  assert.match(r.title, /8小时24分.*3人.*8人/)
  assert.doesNotMatch(JSON.stringify(r), /加班|缺人/)
  x.facts.months[1].人数 = 20
  assert.doesNotMatch(dimensionBrief(x, 4, true).title, /8小时24分/)
})
