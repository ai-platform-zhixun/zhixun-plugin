import test from 'node:test'
import assert from 'node:assert/strict'
import { methodsFor, methodLabel, scopedFacts } from '../src/methods.ts'
import { readGuide } from '../src/bridge.mjs'
import { evidence } from '../src/evidence.ts'
import { groups } from '../src/studio.ts'
import { proofLines } from '../src/reading.ts'

test('各维按实际卡片选择技能，跨维去重，不能请求任意路径', async () => {
  const all = new Set()
  for (const kind of ['person', 'org'])
    for (const group of groups(kind)) {
      const ids = methodsFor(kind, group)
      assert.equal(ids.length, 1)
      const guide = await readGuide(ids[0])
      assert.ok(guide.includes('name: ' + ids[0]))
      assert.ok(methodLabel(ids[0]))
      all.add(ids[0])
    }
  assert.equal(all.size, 9)
  assert.deepEqual(methodsFor('person', ['assessment', 'results', 'cert']), ['hr-competency', 'hr-contribution'])
  assert.deepEqual(methodsFor('person', ['weekly']), [])
  assert.throws(() => readGuide('../src'), /skill/)
})

test('交叉比例按新岗人数计算，空分母不计算，拦截模糊比例与贡献越界', async () => {
  const { unsupportedClaim } = await import('../src/methods.ts')
  const ratio = (n, b) =>
    scopedFacts('hr-structure', 'tenure', { 数据: { 现岗不足三年人数: n, 司龄满五年且现岗不足三年人数: b } }).数据
      .其中司龄满五年占比百分数
  assert.equal(ratio(70, 29), 41.4)
  assert.equal(ratio(0, 0), undefined)
  assert.equal(ratio(1, 2), undefined)
  assert.ok(unsupportedClaim('hr-structure', '过半是老员工'))
  assert.ok(unsupportedClaim('hr-contribution', '独立任务已完成'))
  assert.ok(unsupportedClaim('hr-contribution', '完成交付'))
})
test('对照近期同主题项目，避免把相邻的其他项目混作一次经历', () => {
  const events = [
    ['2023-01', '合同'],
    ['2024-08', '采购'],
    ['2025-02', '合同'],
  ].map(([起始, 主题]) => ({ 起始, 主题词: [主题], 角色: ['参与人'] }))
  const result = scopedFacts('hr-career', 'experience', {
    数据: { 最近项目按起始月: events, 连续阶段: [{ 开始: '2025-01', 截至快照仍任职: true }] },
  })
  assert.deepEqual(result.数据.最近项目按起始月, [events[0], events[2]])
})
const x = {
  date: '2026-12-19',
  person: {
    基本信息: {},
    关键历练: {},
    能力素质: { 培训经历: [{ 日期: '2026-03-12', 技能: '私密库接口设计', 学时: 3 }] },
    成就信息: {
      任务登记: [
        { 任务名称: '客户甲回归测试', 分配日: '2026-02-01', 完成日: '2026-03-01', 角色: '经办人', 状态: '已完成' },
        { 任务名称: '未来采购计划', 分配日: '2027-02-01', 角色: '协调人', 状态: '已完成' },
      ],
      项目经历: [
        {
          项目: '机密开发接口测试',
          起始: '2026-01-01',
          截至: '2026-03-03',
          角色: '测试工程师',
          阶段: '项目收尾',
          小时: 24,
        },
      ],
    },
  },
}
test('能力看学习和实践，成果看任务角色与项目阶段，未来记录和原文不外发', () => {
  const ability = JSON.stringify(evidence(x, 'cert'))
  const result = JSON.stringify(evidence(x, 'results'))
  assert.match(ability, /接口/)
  assert.doesNotMatch(ability, /经办人|客户甲|私密库/)
  assert.match(result, /经办人/)
  assert.match(result, /项目收尾/)
  assert.doesNotMatch(result, /客户甲|机密|协调人|培训|未来采购/)
  assert.equal(evidence(x, 'results').数据.任务登记数, 1)
  assert.match(proofLines(x, 'results').join(' '), /客户甲回归测试/)
})
test('完整月主动画像采用月度依据，单卡日查询保留原范围', () => {
  const raw = {
    数据: { 当前范围近三个完整月按有记录人员统计: [{ 月份: '2026-10' }, { 月份: '2026-11' }], 逐日: '不应混入' },
  }
  assert.deepEqual(scopedFacts('hr-effort', 'duty', raw).数据, {
    当前范围近三个完整月按有记录人员统计: raw.数据.当前范围近三个完整月按有记录人员统计,
  })
  assert.equal(scopedFacts(undefined, 'duty', raw), raw)
  assert.equal(scopedFacts('hr-effort', 'duty', { 数据: { 逐日: 1 } }).数据.逐日, 1)
})
test('成就优先展示可核对分工，缺少工作样本时保留历史记录', async () => {
  const { readingKeys, unsupportedClaim } = await import('../src/methods.ts')
  const keys = ['results', 'rewards', 'grades']
  assert.deepEqual(readingKeys(x, 'hr-contribution', keys), ['results'])
  assert.deepEqual(readingKeys({ date: x.date, person: { 成就信息: {} } }, 'hr-contribution', keys), keys)
  assert.equal(unsupportedClaim('hr-contribution', '已主导方法设计，可交办新的工作。'), true)
  assert.equal(unsupportedClaim('hr-competency', '已经掌握本次培训内容。'), true)
  assert.equal(unsupportedClaim('hr-competency', '如果更换处理方法，结论还成立吗？'), false)
})

test('每个维度只装入自己的三份虚构案例，综合指南不混入案例', async () => {
  const { readFile } = await import('node:fs/promises')
  const sets = []
  for (const kind of ['org', 'person'])
    for (const group of groups(kind)) {
      const [id] = methodsFor(kind, group)
      const guide = await readGuide(id)
      const cases = await readFile(new URL('../skills/' + id + '/references/examples.md', import.meta.url), 'utf8')
      assert.equal(guide.split(cases.replaceAll('\r\n', '\n')).length, 2)
      assert.equal((guide.match(/^### /gm) || []).length, 3)
      for (const line of ['情境', '解读', '用人', '发展']) assert.equal(guide.split('**' + line + '**').length, 4)
      assert.doesNotMatch(cases, /李帅|商品一部|区域价差|hr-|[0-9]{4}-[0-9]{2}/)
      sets.push(cases)
    }
  assert.equal(new Set(sets).size, 9)
  for (const id of ['hr-employee', 'hr-organization', 'hr-workload'])
    assert.doesNotMatch(await readGuide(id), /虚构案例/)
})

test('不把子集写成主体，不把标记完成或版本记录写成交付采用', async () => {
  const { unsupportedClaim } = await import('../src/methods.ts')
  assert.ok(unsupportedClaim('hr-structure', '新岗位多为资深员工'))
  assert.ok(unsupportedClaim('hr-structure', '现岗较短的人以老员工为主'))
  assert.ok(unsupportedClaim('hr-contribution', '任务标完说明有可确认的交付'))
  assert.ok(unsupportedClaim('hr-contribution', '两个项目都由他做研究分析'))
  assert.ok(unsupportedClaim('hr-contribution', '确认本人改动了哪一处方法'))
  assert.ok(unsupportedClaim('hr-contribution', '版本记录就能判断产出被实际采用'))
  assert.equal(unsupportedClaim('hr-contribution', '从版本记录确认分工，再查后来是否被实际采用。'), false)
})
test('成就解读优先给出工作内容和最近项目，避免用角色总量替代贡献', () => {
  const raw = {
    数据: {
      项目记录总数: 3,
      所列项目按角色: [{ 角色: '协调人' }],
      最近项目按起始月: [1, 2, 3].map((n) => ({ 主题词: [String(n)], 投入小时: n })),
      任务记录_未与项目关联: [{ 角色: '经办人' }],
    },
  }
  const data = scopedFacts('hr-contribution', 'results', raw).数据
  assert.deepEqual(
    data.最近项目按起始月.map((x) => x.主题词),
    [['2'], ['3']],
  )
  assert.deepEqual(data.任务记录_未与项目关联, raw.数据.任务记录_未与项目关联)
  assert.equal(data.所列项目按角色, undefined)
  assert.equal(raw.数据.最近项目按起始月.length, 3)
})

test('同月学习和实践不推断先后，不能把工作难题当作个人不足', async () => {
  const { unsupportedClaim } = await import('../src/methods.ts')
  assert.ok(unsupportedClaim('hr-competency', '专业复核中分不清尺度'))
  assert.ok(unsupportedClaim('hr-competency', '参加培训，随后参与项目', true))
  assert.ok(unsupportedClaim('hr-competency', '他学过某方法，随后参与项目', true))
  assert.equal(unsupportedClaim('hr-competency', '同期培训涉及风险，如何区分例外与疏漏？'), false)
})
