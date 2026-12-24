import test from 'node:test'
import assert from 'node:assert/strict'
import { models, generate, validGeneration } from '../src/generation.ts'
const target = { provider: 'dev', model: 'flash' }
const host = (calls, replies) => ({
  get: (key) =>
    ({
      modelController: {
        catalog: async () => ({
          default: target,
          groups: [{ id: 'dev', name: 'dev', models: [{ id: 'flash', name: 'Flash', key: 'SECRET' }] }],
        }),
      },
      llm: {
        async resolveCallConfig(t) {
          assert.deepEqual(t, target)
        },
        async *stream(req) {
          calls.push(req)
          yield { type: 'text-delta', text: JSON.stringify(replies.shift()) }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      },
    })[key],
})
const task = {
  op: 'generate',
  ...target,
  scope: { path: [], tags: [] },
  tab: 2,
  focus: ['status'],
  question: '保密单位张某的在岗情况如何？',
}
const plan = { cards: [{ id: 'status', mode: 'table' }] }
const answer = { title: '在岗人数', analysis: '在岗 8 人。', advice: '请对照当日记录。', sources: ['status'] }
const query = async () => ({
  edition: 'simulation',
  version: 'P1-20261219.1',
  date: '2026-12-19',
  org: [{}, {}, {}, {}],
  count: 10,
  path: [],
  tags: [],
  status: { 在岗: 8, 保密单位: 2 },
})
test('catalog strips secrets, validates scope and model choice', async () => {
  const ctx = host([], [])
  assert.doesNotMatch(JSON.stringify(await models(ctx)), /SECRET/)
  assert.ok(validGeneration(task))
  for (const t of [
    { scope: { find: 'a' } },
    { focus: ['cert'] },
    { rows: [] },
    { tab: -1 },
    { scope: { path: [1, 1], tags: [], roster: true } },
  ])
    assert.equal(validGeneration({ ...task, ...t }), false)
  await assert.rejects(generate(ctx, { ...task, model: 'other' }, new AbortController().signal, query))
})
test('two model calls with approved tools only, no raw identifiers', async () => {
  const calls = []
  const out = await generate(host(calls, [plan, answer]), task, new AbortController().signal, query)
  assert.equal(out.title, answer.title)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].model, 'flash')
  assert.match(JSON.stringify(calls[1]), /在岗.{1,6}8/)
  assert.doesNotMatch(JSON.stringify(calls), /保密单位|张某|SECRET/)
})
test('reject out of scope tools and citations, broken output and cancellation', async () => {
  for (const seq of [
    [{ cards: [{ id: 'cert', mode: 'table' }] }],
    [plan, { ...answer, sources: ['coverage'] }],
    [plan, null],
    [plan, { ...answer, analysis: '在岗 9876 人。' }],
  ]) {
    await assert.rejects(generate(host([], seq), task, new AbortController().signal, query))
  }
  const calls = []
  await assert.rejects(generate(host(calls, [plan, answer]), task, AbortSignal.abort(), query))
  assert.equal(calls.length, 0)
})

test('explicit employee generation is one call and includes no private identifiers', async () => {
  const calls = []
  const scope = { employee: 'X-PRIVATE' }
  const org = await query()
  const staff = {
    ...org,
    person: {
      基本信息: { 工号: scope.employee, 姓名: '隐名某人', 现岗整月: 45 },
      能力素质: { 资格登记条数: 4, 资格名称: '禁止发送' },
    },
  }
  const result = await generate(
    host(calls, [
      { title: '现岗经历', analysis: '现岗 45 个月', advice: '核对证书日期', sources: ['service', 'cert'] },
    ]),
    { ...task, scope, focus: ['service', 'cert'], question: '生成员工画像' },
    new AbortController().signal,
    async () => staff,
  )
  assert.equal(calls.length, 1)
  assert.deepEqual(result.skills, ['hr-employee'])
  assert.doesNotMatch(JSON.stringify(calls), /X-PRIVATE|隐名某人|禁止发送/)
  assert.match(JSON.stringify(calls), /现岗月/)
})
test('department analysis queries only selected roster, transmits aggregates and limits', async () => {
  const calls = []
  const scopes = []
  const scope = { path: [0, 1], tags: [2] }
  const hourTask = { ...task, tab: 4, focus: ['weekly'], scope, question: 'AI 总结' }
  const result = await generate(
    host(calls, [{ title: '本周登记', analysis: '中位数 40 小时', advice: '核对排班', sources: ['weekly'] }]),
    hourTask,
    new AbortController().signal,
    async (s) => {
      scopes.push(s)
      return s.roster
        ? {
            roster: [
              { hours: 38, name: '员工甲' },
              { hours: 42, name: '员工乙' },
            ],
          }
        : { ...(await query()), ...scope, count: 2, weeks: 2, hours: 40 }
    },
  )
  assert.deepEqual(scopes, [scope, { ...scope, roster: true }])
  assert.deepEqual(result.skills, ['hr-organization', 'hr-workload'])
  assert.doesNotMatch(JSON.stringify(calls), /员工甲|员工乙/)
  assert.match(JSON.stringify(calls), /中位小时/)
  assert.match(calls[0].system, /无法判断饱和度/)
})
test('reject different edition, changed scope and missing measurements before generating', async () => {
  const base = await query()
  for (const change of [{ edition: 'original' }, { path: [1] }, { count: 0 }]) {
    const calls = []
    await assert.rejects(
      generate(host(calls, [answer]), { ...task, question: 'AI 总结' }, new AbortController().signal, async () => ({
        ...base,
        ...change,
      })),
      /scope/,
    )
    assert.equal(calls.length, 0)
  }
})
