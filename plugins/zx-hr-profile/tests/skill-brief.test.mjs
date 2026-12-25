import test from 'node:test'
import assert from 'node:assert/strict'
import { guideIds } from '../src/methods.ts'
import { readGuide } from '../src/bridge.mjs'
import { assertBrief, skillFacts, skillKeys } from '../src/skill-facts.ts'
import { normalizeReading } from '../src/reading-sections.ts'

const x = {
  date: '2026-12-19',
  person: {
    基本信息: { 姓名: '私密姓名' },
    成就信息: {
      任务登记: [{ 角色: '经办人', 任务名称: '项目分析', 分配日: '2025-06-01', 完成日: '2025-06-05', 状态: '已完成' }],
      历年考核登记: [2021, 2022, 2023, 2024, 2025].map((年度) => ({ 年度, 登记等级: 年度 === 2025 ? '优秀' : '良好' })),
    },
  },
  facts: {
    annual: [
      { 年度: 2024, 等级: '良好', 分数: 86 },
      { 年度: 2025, 等级: '优秀', 分数: 92 },
    ],
    skills: [
      { 技能: '内部客户名样本质量评估', 等级: '掌握' },
      { 技能: '未公开姓名', 等级: '保密单位' },
    ],
  },
}
test('只在授权维度内选择依据，考核与任务不能相互替代', () => {
  const keys = ['grades', 'results', 'rewards']
  assert.deepEqual(skillKeys(x, 'hr-contribution', keys, false), ['grades'])
  assert.deepEqual(skillKeys(x, 'hr-contribution', keys, true), ['results'])
  assert.deepEqual(skillKeys(x, 'hr-contribution', ['results'], false), ['results'])
  const data = skillFacts(x, 'grades', false)
  assert.equal(data.此前连续年数, 4)
  assert.deepEqual(
    data.最近两次考核.map((r) => r.分数),
    [86, 92],
  )
  const y = structuredClone(x)
  y.person.成就信息.历年考核登记.splice(2, 1)
  assert.equal(skillFacts(y, 'grades', false).此前连续年数, 1)
  y.person.成就信息.历年考核登记.push({ 年度: 2024, 登记等级: '优秀' })
  assert.equal(skillFacts(y, 'grades', false), undefined)
})
test('技能可以看到脱敏的专长和等级，看不到原始标签', () => {
  const text = JSON.stringify(skillFacts(x, 'cert', false))
  assert.match(text, /样本.*质量.*评估.*掌握/)
  assert.doesNotMatch(text, /客户名|姓名|保密单位/)
})
test('不让操作步骤、例行查资料或无来源的表现变化通过', () => {
  const good = {
    title: '这位员工的经历集中在软件测试和运维。',
    analysis: '既参与过回归测试，也参与过系统运维。',
    advice: '目前无需特别关注。',
  }
  assert.doesNotThrow(() => assertBrief(good, ['experience']))
  for (const patch of [
    { title: '下次可以让这位员工先整理材料。' },
    { title: '建议由这位员工牵头。' },
    { title: '登记能力集中在分析、评估与撰写' },
    { analysis: '建议人力核实这个说法。' },
    { advice: '建议开会时核对报告。' },
    { title: '考核从良好升至优秀。' },
  ])
    assert.throws(() => assertBrief({ ...good, ...patch }, ['experience']), /format/)
  assert.doesNotThrow(() => normalizeReading({ ...good, title: '总工时增加了4.71万小时，主要是工作日多了。' }, true))
})
test('十二份指南互相独立，完整页面案例不出现查资料或真实人员', async () => {
  for (const id of guideIds) {
    const guide = await readGuide(id)
    assert.match(guide, /总结/)
    assert.doesNotMatch(guide, /李帅|商品一部|核实|核对|复核|建议先查|先挑出/)
  }
})

test('跨年名单不能用于推断明年重合人数，另有真实审核角色的项目可以汇报', () => {
  const org = {
    date: x.date,
    count: 40,
    org: [{}, { 快照次日至次年末计划轮岗人数: 12, 轮岗与预计退休交集: 3 }],
    facts: { future: [{ 年度: 2027, 事项: '计划轮岗', 人数: 10 }] },
  }
  assert.deepEqual(skillKeys(org, 'hr-staffing', ['rotation', 'retirement'], false), ['rotation'])
  const data = skillFacts(org, 'rotation', true)
  assert.equal(data.今年剩余时间计划轮岗人数, 2)
  assert.doesNotMatch(JSON.stringify(data), /交集|退休/)
  const other = {
    date: x.date,
    person: {
      成就信息: { 项目经历: [{ 项目: '合约数据复核', 角色: '专业复核', 起始: '2026-01-01', 截至: '2026-06-01' }] },
    },
  }
  for (const id of ['cert', 'results']) {
    const text = JSON.stringify(skillFacts(other, id, true))
    assert.match(text, /专业审核/)
    assert.doesNotMatch(text, /复核/)
  }
})

test('组织能力区分参训后的新项目与仍在观察的人员，禁止把满期人数作为新项目子集', () => {
  const org = {count: 60, facts: {follow:[{九月培训:50,新项目:15,已满观察期:33}], learning:[{两者:52}]}}
  const hr = skillFacts(org, 'coverage', true)
  assert.equal(hr.占参训百分比,30)
  assert.equal(hr.部分人员参训尚未满观察期,true)
  assert.doesNotMatch(JSON.stringify(hr), /33/)
  assert.equal(skillFacts(org,'coverage',false).今年既参训又参加项目人数,52)
})
