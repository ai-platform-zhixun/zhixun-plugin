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
test('management advice retains the HR role through one evidence correction and blocks a second mismatch', async () => {
  const calls = []
  const bad = { ...answer, analysis: '在岗 999 人' }
  const good = { ...answer, advice: '由主管确认交接岗位并安排备份，下次排班检查是否仍有空档。' }
  const request = { ...task, question: 'AI 建议' }
  const events = []
  const result = await generate(host(calls, [bad, good]), request, new AbortController().signal, query, (e) =>
    events.push(e),
  )
  assert.equal(result.advice, good.advice)
  assert.equal(calls.length, 2)
  assert.ok(calls.every((c) => c.system.includes('集团人力资源专家') && c.system.includes('验收信号')))
  assert.ok(events.some((e) => e.kind === 'retry'))
  assert.doesNotMatch(JSON.stringify(events), /999/)
  const rejected = []
  await assert.rejects(
    generate(host(rejected, [bad, bad]), request, new AbortController().signal, query),
    /numbers/,
  )
  assert.equal(rejected.length, 2)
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
  assert.deepEqual(result.skills, ['hr-org-hours'])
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

test('employee overview checks each generated observation against its selected source', async () => {
  const scope = { employee: 'X-PRIVATE' }
  const staff = {
    ...(await query()),
    person: {
      基本信息: { 工号: scope.employee },
      关键历练: { 任职详情: [{ 岗位: '某内部岗位', 开始: '2019-01-01', 任职类型: '主要任职' }] },
      成就信息: { 任务登记: [{ 任务名称: '保密材料', 状态: '已完成' }] },
      能力素质: {},
    },
  }
  const calls = []
  const data = {
    title: '任职与任务',
    analysis: '跨阶段观察',
    advice: '核实具体分工',
    sources: ['experience', 'results'],
    strength: { text: '有已完成任务登记', id: 'results' },
    development: { text: '岗位要求如何变化？', id: 'experience' },
  }
  const run = (value) =>
    generate(
      host(calls, [value, value]),
      {
        ...task,
        scope,
        tab: 0,
        question: '生成员工画像',
        focus: ['service', 'experience', 'cert', 'results', 'grades'],
      },
      new AbortController().signal,
      async () => staff,
    )
  const r = await run(data)
  assert.deepEqual(r.strength, data.strength)
  for (const field of ['strength', 'development'])
    await assert.rejects(run({ ...data, [field]: { ...data[field], text: '已确认该员工能够独立胜任' } }), /format/)
  assert.doesNotMatch(JSON.stringify(calls), /X-PRIVATE|保密材料|某内部岗位/)
  await assert.rejects(run({ ...data, development: { text: '需要核实', id: 'duty' } }), /format/)
  await assert.rejects(run({ ...data, strength: { text: '登记 89765 次', id: 'results' } }), /numbers/)
})

test('hours questions use a model-selected calculation and send its result for interpretation', async () => {
  const calls = []
  const input = {
    ...task,
    tab: 4,
    focus: ['hours'],
    question: '张某：按日工时较上一记录日增量最大的前3天，用条形图',
  }
  const data = {
    ...(await query()),
    units: [],
    days: [
      { date: '2026-12-07', n: 3, hours: 6 },
      { date: '2026-12-08', n: 4, hours: 8.37 },
    ],
  }
  const spec = { by: 'day', metric: 'hours', calc: 'delta', order: 'desc', limit: 3, chart: 'bar' }
  const output = await generate(
    host(calls, [{ queries: [spec] }, { ...answer, analysis: '增加 2.37 小时', sources: ['hours'] }]),
    input,
    new AbortController().signal,
    async () => data,
  )
  assert.deepEqual(output.queries, [spec])
  assert.match(JSON.stringify(calls[0]), /前3/)
  assert.match(JSON.stringify(calls[1]), /2.37/)
  assert.doesNotMatch(JSON.stringify(calls), /张某/)
  await assert.rejects(
    generate(
      host([], [{ queries: [{ ...spec, by: 'member', calc: 'value' }] }]),
      input,
      new AbortController().signal,
      async () => data,
    ),
  )
})

test('member summaries use calculated distribution, keep individual rows local and correct unsupported refusals', async () => {
  const calls = []
  const scope = { path: [1, 1], tags: [] }
  const input = { ...task, scope, tab: 4, focus: ['weekly'], question: '员工周工时与中位数之差，按降序画条形图' }
  const roster = [39, 40, 42, 47].map((hours) => ({ name: '内部人员', hours }))
  const snapshot = { ...(await query()), ...scope, count: 4, days: [] }
  const member = { by: 'member', metric: 'hours', calc: 'medianGap', order: 'desc', limit: 0, chart: 'bar' }
  const bad = { ...answer, title: '缺少逐人工时中位数', analysis: '缺少明细，无法排序', sources: ['weekly'] }
  const good = { ...bad, title: '周工时差异', analysis: '高于中位数的有2人' }
  const result = await generate(
    host(calls, [{ queries: [member] }, bad, good]),
    input,
    new AbortController().signal,
    async (s) => (s.roster ? { roster } : snapshot),
  )
  assert.equal(result.title, good.title)
  assert.deepEqual(result.skills, [])
  for (const request of calls) assert.doesNotMatch(request.system, /name: hr-/)
  const data = JSON.parse(calls[1].messages[0].content[0].text).证据.weekly.数据[0]
  assert.equal(data.高于基准人数, 2)
  assert.equal(data.低于基准人数, 2)
  assert.doesNotMatch(JSON.stringify(calls), /内部人员/)
})

test('a non-hour question can cross dimensions, recompute and replay on a new snapshot without raw labels', async () => {
  const calls = []
  const make = (metric) => ({ by: 'field', metric, calc: 'share', order: 'desc', limit: 0, chart: 'bar' })
  const queries = [make('jobs'), make('status')]
  const result = { ...answer, analysis: '在岗占比80%', sources: ['status', 'posts'] }
  const snapshot = { ...(await query()), org: [{ 岗位人数前十: { 内部岗位甲: 5 } }, {}, {}, {}], days: [] }
  const run = (question, seq, prior) =>
    generate(
      host(calls, seq),
      { ...task, question, ...(prior ? { prior } : {}) },
      new AbortController().signal,
      async () => snapshot,
    )
  const r = await run('按岗位和人员状态分别比较在册占比', [{ queries }, result])
  assert.deepEqual(r.queries, queries)
  assert.match(JSON.stringify(calls[1]), /80/)
  assert.doesNotMatch(JSON.stringify(calls), /内部岗位甲|保密单位/)
  await run('AI 报告', [result], r.queries)
  assert.equal(calls.length, 3)
  await assert.rejects(run('人员状态占比', [{ queries: [make('service')] }]))
})

test('an explicit comparison cannot be answered with a static plan that omits the difference', async () => {
  const data = {
    ...(await query()),
    org: [{}, { 快照次日至次年末计划轮岗人数: 2, 截至次年末计划轮岗人数: 7 }, {}, {}],
  }
  const calls = []
  const input = { ...task, focus: ['rotation'], question: '累计与未来轮岗计划人数相差多少？用表格' }
  const q = { by: 'field', metric: 'rotationGap', calc: 'value', order: 'natural', limit: 0, chart: 'bar' }
  const r = await generate(
    host(calls, [{ queries: [q] }, { ...answer, title: '计划差额', analysis: '相差 5 人', sources: ['rotation'] }]),
    input,
    new AbortController().signal,
    async () => data,
  )
  assert.equal(r.queries[0].chart, 'table')
  assert.match(JSON.stringify(calls[1]), /累计与未来差额/)
  assert.doesNotMatch(calls[0].system, /"cards"/)
})
test('retry an invalid field selection without exposing the rejected content', async () => {
  const calls = []
  const q = { by: 'field', metric: 'coverage', calc: 'value', order: 'natural', limit: 0, chart: 'bar' }
  const data = { ...(await query()), qualified: 5, reviews: 7, org: [{}, {}, { 资格与360交集: 2 }, {}] }
  const input = { ...task, focus: ['coverage'], question: '资格和测评覆盖率对比，用条形图' }
  const r = await generate(
    host(calls, [
      { queries: [{ ...q, metric: 'invalidKey' }] },
      { queries: [q] },
      { ...answer, title: '资格覆盖', analysis: '登记情况', sources: ['coverage'] },
    ]),
    input,
    new AbortController().signal,
    async () => data,
  )
  assert.equal(r.queries[0].metric, 'coverage')
  assert.equal(r.queries[0].calc, 'share')
  assert.doesNotMatch(JSON.stringify(calls[1]), /invalidKey/)
})

test('卡片修改只允许当前卡片合法样式，跨维度分析只读入选指标', async () => {
  const calls = []
  const edit = { ...task, question: '调整当前图表 · 人员状态 · 改成柱状图' }
  const good = await generate(host(calls, [{ mode: 'column' }, answer]), edit, new AbortController().signal, query)
  assert.deepEqual(good.cards, [{ id: 'status', mode: 'column' }])
  assert.deepEqual(good.skills, [])
  assert.doesNotMatch(calls[0].system, /name: hr-/)
  await assert.rejects(
    generate(host([], [{ mode: 'timeline' }]), edit, new AbortController().signal, query),
    /plan/,
  )
  const cross = await generate(
    host([], [answer]),
    { ...task, question: '跨维度综合分析 · 解读', focus: ['status', 'ages'] },
    new AbortController().signal,
    async () => ({ ...(await query()), ages: { 未登记: 10 } }),
  )
  assert.deepEqual(
    cross.cards.map((c) => c.id),
    ['status', 'ages'],
  )
})

test('画像不能从未引用的卡借数字，也不能按测评登记指定导师', async () => {
  const request = { ...task, question: '生成组织能力画像', tab: 3, focus: ['coverage', 'outputs'] }
  const data = async () => ({
    ...(await query()),
    qualified: 6,
    reviews: 4,
    org: [{}, {}, { 资格与360交集: 3, 任务登记条数: 79 }, {}],
  })
  for (const [analysis, reason] of [
    ['资格人数为79', /numbers/],
    ['兼有测评的员工负责带教', /format/],
  ]) {
    const bad = { ...answer, analysis, sources: ['coverage'] }
    await assert.rejects(generate(host([], [bad, bad]), request, new AbortController().signal, data), reason)
  }
})

test('员工履历标题不把司龄当作单一领域年限，错误草稿不展示', async () => {
  const scope = { employee: 'X-PRIVATE' }
  const staff = {
    ...(await query()),
    person: { 基本信息: { 工号: scope.employee, 司龄整月: 132 }, 关键历练: {} },
  }
  const req = { ...task, scope, tab: 2, question: '生成关键历练画像', focus: ['history'] }
  for (const title of ['十一年从事研发', '11年从事研发']) {
    const events = []
    const ok = {
      title: '由技术支持转入研发',
      analysis: '有研发经历。',
      advice: '观察交付情况。',
      sources: ['history'],
    }
    const reply = await generate(
      host([], [{ ...ok, title }, ok]),
      req,
      new AbortController().signal,
      async () => staff,
      (e) => events.push(e),
    )
    assert.equal(reply.title, ok.title)
    assert.ok(!events.some((e) => e.title === title))
  }
})

test('普通问数和单独建议不加载解读技能', async () => {
  for (const [question, replies] of [
    [task.question, [plan, answer]],
    ['AI 建议', [answer]],
    ['AI 面谈建议', [answer]],
    ['AI 报告', [plan, answer]],
  ]) {
    const calls = []
    const result = await generate(host(calls, replies), { ...task, question }, new AbortController().signal, query)
    assert.deepEqual(result.skills, [])
    for (const request of calls) assert.doesNotMatch(request.system, /name: hr-/)
  }
})
test('标准维度与卡片相冲突时不生成，明确跨维解读按卡片去重', async () => {
  const calls = []
  await assert.rejects(
    generate(
      host(calls, [answer]),
      { ...task, question: '生成组织能力画像', tab: 3 },
      new AbortController().signal,
      query,
    ),
    /scope/,
  )
  assert.equal(calls.length, 0)
  const result = await generate(
    host(calls, [answer]),
    { ...task, question: '跨维度综合分析 · 解读', focus: ['status', 'ages', 'rotation'] },
    new AbortController().signal,
    query,
  )
  assert.deepEqual(result.skills, ['hr-staffing', 'hr-structure'])
  assert.deepEqual(calls[0].system.match(/name: hr-[a-z-]+/g), ['name: hr-staffing', 'name: hr-structure'])
})

test('解读达到输出上限只重试一次，保留同一技能和证据，其他中断不重试', async () => {
  for (const [reasons, success] of [
    [['max-tokens', 'stop'], true],
    [['max-tokens', 'max-tokens'], false],
    [['cancelled'], false],
  ]) {
    const calls = [],
      events = [],
      ctx = host([], [])
    const llm = {
      async resolveCallConfig() {},
      async *stream(req) {
        calls.push(req)
        const kind = reasons[calls.length - 1]
        yield { type: 'text-delta', text: kind === 'stop' ? JSON.stringify(answer) : '{"title":"不完整' }
        yield { type: 'finish', reason: { kind } }
      },
    }
    const result = generate(
      { get: (k) => (k === 'llm' ? llm : ctx.get(k)) },
      { ...task, question: '生成人员配置画像' },
      new AbortController().signal,
      query,
      (e) => events.push(e),
    )
    if (success) assert.equal((await result).title, answer.title)
    else await assert.rejects(result, /incomplete/)
    assert.equal(calls.length, reasons.length)
    assert.equal(events.filter((e) => e.kind === 'retry').length, reasons.length - 1)
    for (const req of calls) {
      assert.deepEqual(req.messages, calls[0].messages)
      assert.deepEqual(req.system.match(/name: hr-[a-z-]+/g), ['name: hr-staffing'])
    }
  }
})

test('个人解读流式与最终结果统一使用中性称呼，保留其他、排他等词', async () => {
  const events = []
  const scope = { employee: 'X-PRIVATE' }
  const result = await generate(
    host(
      [],
      [
        {
          title: '工作经历',
          analysis: '她有其他业务经历，他参与过排他条款审查。',
          advice: '请她说明范围。',
          sources: ['service'],
        },
      ],
    ),
    { ...task, scope, tab: 1, focus: ['service'], question: '生成基本信息画像' },
    new AbortController().signal,
    async () => ({ ...(await query()), person: { 基本信息: { 工号: scope.employee, 现岗整月: 45 } } }),
    (e) => events.push(e),
  )
  assert.equal(result.advice, '建议请该员工说明范围。')
  assert.equal(result.analysis, '该员工有其他业务经历，该员工参与过排他条款审查。')
  assert.equal(events.find((e) => e.kind === 'text').advice, result.advice)
})

test('解读拦截断言式标题、因果判断和命令，失败草稿不发给页面', async () => {
  const request = { ...task, question: '生成人员配置画像' }
  const good = {
    ...answer,
    title: '岗位接续可关注交接时间',
    analysis: '在岗 8 人。\n可能需要结合排班了解实际覆盖。',
    advice: '可以考虑对照当日排班。',
  }
  for (const bad of [
    { ...good, title: '已确认人员不足' },
    { ...good, analysis: '在岗 8 人。\n这说明人员配置不足。' },
    { ...good, analysis: '在岗 8 人。\n人员流动导致工作量增加。' },
    { ...good, advice: '必须立即安排补员。' },
    { ...good, advice: '建议主管务必调整人员配置。' },
  ]) {
    const events = [],
      calls = []
    const result = await generate(host(calls, [bad, good]), request, new AbortController().signal, query, (e) =>
      events.push(e),
    )
    assert.equal(calls.length, 2)
    assert.equal(result.advice, good.advice)
    assert.deepEqual(
      events.filter((e) => e.kind === 'text').map((e) => e.analysis),
      [good.analysis.replace('\n','')],
    )
    assert.match(calls[1].system, /可以考虑/)
    await assert.rejects(generate(host([], [bad, bad]), request, new AbortController().signal, query), /format/)
  }
})
test('如实保留数字，普通核对动作转为建议式，不重复添加语气词', async () => {
  for (const [advice, expected] of [
    ['请核对当日排班。', '建议核对当日排班。'],
    ['建议核对分工。', '建议核对分工。'],
    ['可以考虑先看分工。', '可以考虑先看分工。'],
  ]) {
    const result = await generate(
      host([], [{ ...answer, advice }]),
      { ...task, question: 'AI 总结' },
      new AbortController().signal,
      query,
    )
    assert.equal(result.analysis, answer.analysis)
    assert.equal(result.advice, expected)
  }
})

test('layered readers use the actual skill and separate evidence, decision and follow-up', async () => {
  const revision = 'a'.repeat(32)
  const snapshot = async () => ({ ...(await query()), revision })
  for (const audience of ['leader-brief', 'hr-full']) {
    const request = { ...task, question: '生成人员配置画像', revision, audience }
    const calls = []
    const reply = {
      ...answer,
      title: '轮班集中时，交接时间可能偏紧。',
      analysis: '在岗 8 人。\n如果轮班集中，可能影响交接。',
      advice: '建议下次排班前由主管错开交接时间。',
    }
    const result = await generate(host(calls, [answer, reply]), request, new AbortController().signal, snapshot)
    assert.equal(calls.length, 2)
    assert.deepEqual(result.skills, ['hr-staffing'])
    assert.equal(result.analysis, reply.analysis.replace('\n', ''))
    for (const { system } of calls) {
      assert.match(system, /name: hr-staffing/)
      assert.match(system, audience === 'hr-full' ? /人力视角.*交接清单/ : /领导视角.*交接顺序/)
      assert.ok(!system.includes(audience === 'hr-full' ? '领导视角｜' : '人力视角｜'))
      assert.match(system, audience === 'hr-full' ? /全面解读/ : /精简解读/)
    }
    await assert.rejects(
      generate(host([], []), { ...request, revision: 'b'.repeat(32) }, new AbortController().signal, snapshot),
      /scope/,
    )
    await assert.rejects(
      generate(host([], []), { ...request, question: '生成组织画像' }, new AbortController().signal, snapshot),
      /scope/,
    )
  }
})

test('成就信息按视角选证，只发已通过检查的稿件，不泄露身份或原始业务名称', async () => {
  const scope = { employee: 'X-PRIVATE' }
  const revision = 'a'.repeat(32)
  const snapshot = async () => ({
    ...(await query()), revision,
    person: {
      基本信息: { 工号: scope.employee, 姓名: '隐去姓名' },
      成就信息: {
        历年考核登记: [2023, 2024, 2025].map(年度 => ({ 年度, 登记等级: 年度 === 2025 ? '优秀' : '良好' })),
        任务登记: [{ 任务名称: '保密项目预算分析', 角色: '经办人', 状态: '已完成', 分配日: '2026-03-01', 完成日: '2026-03-04' }],
      },
    },
    facts: { annual: [{ 年度: 2024, 等级: '良好', 分数: 87 }, { 年度: 2025, 等级: '优秀', 分数: 92 }] },
  })
  const req = { ...task, scope, revision, tab: 4, focus: ['results','rewards','grades'], question: '生成成就信息画像' }
  const good = {
    title: '连续2年良好后，2025年获评优秀。',
    analysis: '考核分数由87分升至92分。',
    advice: '目前无需特别关注。',
    sources: ['grades'],
  }
  const bad = { ...good, advice: '建议下次报告前先核对分数。' }
  const calls = [], events = []
  const leader = await generate(host(calls,[bad,good]), { ...req, audience: 'leader-full' }, new AbortController().signal, snapshot, e => events.push(e))
  assert.equal(leader.title,good.title)
  assert.equal(calls.length,2)
  assert.equal(events.filter(e=>e.kind==='text').length,1)
  assert.doesNotMatch(JSON.stringify(events),/核对分数/)
  assert.deepEqual(leader.skills,['hr-contribution'])
  const hr = { ...good, title: '有分析工作的经办经验。', analysis: '经办了项目分析。', sources: ['results'] }
  await generate(host(calls,[hr]), { ...req, audience:'hr-brief' }, new AbortController().signal, snapshot)
  for (const [index,call] of calls.entries()) {
    const payload = call.messages[0].content[0].text
    assert.doesNotMatch(payload,/隐去姓名|X-PRIVATE|保密项目/)
    assert.deepEqual(Object.keys(JSON.parse(payload).证据),index===2?['results']:['grades'])
  }
  const failed=[]
  await assert.rejects(generate(host([], [bad,bad]), { ...req, audience:'leader-full' }, new AbortController().signal, snapshot, e=>failed.push(e)),/format/)
  assert.ok(failed.every(e=>e.kind!=='text'))
})
