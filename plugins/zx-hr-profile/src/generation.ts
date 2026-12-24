import { respectRequest, available, compute, expose, validSet, type Spec } from './explore.ts'
import { readGuide } from './bridge.mjs'
import { catalog, forKind, tabs, requestOK, allowed, type Key, type Mode } from './studio.ts'
import { evidence } from './evidence.ts'
import type { Data } from './analysis.ts'
import type { Member } from './portrait.ts'

type Host = { get(key: string): unknown }
type Target = { provider: string; model: string }
type Directory = { default?: Target; groups: { id: string; name: string; models: { id: string; name: string }[] }[] }
export type Selection = Target & { label: string; group: string; primary: boolean }
type Task = Target & {
  prior?: Spec[]
  op: 'generate'
  scope: Record<string, unknown>
  question: string
  tab: number
  focus: Key[]
}
type Card = { id: Key; mode: Mode }
type Observation = { text: string; id: Key }
export type Result = {
  queries?: Spec[]
  strength?: Observation
  development?: Observation
  title: string
  analysis: string
  advice: string
  sources: Key[]
  cards: Card[]
  skills: string[]
  terms: string[]
}
type Part = {
  type: string
  index: number
  text?: string
  block?: { type: string; text?: string }
  reason?: { kind: string }
}
type Runtime = {
  resolveCallConfig(t: Target): Promise<unknown>
  stream(args: Record<string, unknown>): AsyncIterable<Part>
}
export async function models(ctx: Host): Promise<Selection[]> {
  const c = ctx.get('modelController') as { catalog?(): Promise<Directory> } | undefined
  const directory = c?.catalog
    ? await c.catalog()
    : await (ctx.get('sessionController') as { modelCatalog?(): Promise<Directory> } | undefined)?.modelCatalog?.()
  return (directory?.groups ?? []).flatMap((g) =>
    g.models.map((m) => ({
      provider: g.id,
      model: m.id,
      label: m.name || m.id,
      group: g.name || g.id,
      primary: directory?.default?.provider === g.id && directory.default.model === m.id,
    })),
  )
}
export function validGeneration(v: unknown): v is Task {
  const t = v as Task
  if (
    !t ||
    t.op !== 'generate' ||
    Object.keys(t).length !== (t.prior === undefined ? 7 : 8) ||
    !requestOK(t.scope) ||
    'find' in t.scope ||
    'roster' in t.scope
  )
    return false
  const kind = 'employee' in t.scope ? 'person' : 'org'
  return (
    (t.prior === undefined || (t.tab === (kind === 'person' ? 5 : 4) && validSet(t.prior, kind === 'person'))) &&
    [t.question, t.provider, t.model].every((s) => typeof s === 'string' && s.trim() && s.length <= 240) &&
    Number.isInteger(t.tab) &&
    !!tabs[kind][t.tab] &&
    Array.isArray(t.focus) &&
    t.focus.length <= forKind(kind).length &&
    t.focus.every((k) => forKind(kind).includes(k))
  )
}
const vocabulary =
  /工时投入|工作投入|组织结构|人员配置|组织能力|基本信息|关键历练|能力素质|成就信息|画布|画像|概览|解读|组织|部门|团队|员工|人员|岗位|职级|专业|人数|年龄|学历|硕士|以上|司龄|在岗|出差|休假|抽调|状态|异动|轮岗|计划|未来|累计|退休|入职|晋升|资格|测评|考核|成果|任务|签报|报告|研究|工时|时长|强度|饱和度|分布|投入|加班|作息|上下班|上班|下班|最早|最晚|每天|每日|哪个|哪天|本周|有效|完整周|记录日|前一个|前一|上一|逐日|按日|按周|按星期|星期|周几|周一|周五|工作日|周末|均值|均线|平均|日均|人均|中位数|差值|基准|偏离|增幅|增量|增加|减少|最多|最少|最大|最小|从高到低|降序|升序|排序|排名|前三|前五|前十|热图|柱状图|改为|改成|同样|上图|再加|一起|分别|波动|偏高|偏低|最长|最短|最高|最低|多少|忙不忙|负荷|履历|经历|任职|教育|能力|成就|奖惩|工作|变化|趋势|区别|差异|比较|对比|结合|分析|生成|可视化|重点|建议|原因|为什么|总结|归纳|汇报|轨迹|洞察|代表事项|成长|发展|奖励|面谈|提纲|问题|核查|详细|简短|简洁|一句话|两条|三条|哪些|继续|进一步|异常|风险|依据|热力图|折线图|条形图|环形图|表格|指标卡|箱线图|时间轴|这张图|专题|综合|360|前(?:50|[1-4]\d|[1-9])(?!\d)/g
const numbers = (s: string) => s.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? []
export async function generate(
  ctx: Host,
  t: Task,
  signal: AbortSignal,
  query: (r: Record<string, unknown>, s: AbortSignal) => Promise<unknown>,
): Promise<Result> {
  signal.throwIfAborted()
  if (!validGeneration(t)) throw Error('request')
  const { provider, model, scope, tab, focus } = t
  const llm = ctx.get('llm') as Runtime | undefined
  if (!llm?.stream || !(await models(ctx)).some((m) => m.provider === provider && m.model === model))
    throw Error('model')
  await llm.resolveCallConfig({ provider, model })
  const kind = 'employee' in scope ? 'person' : 'org'
  const ids = forKind(kind)
  const terms = t.question.match(vocabulary)?.slice(0, 48) ?? []
  if (!terms.length) throw Error('terms')
  const intent = {
    画像: kind === 'person' ? '员工' : '组织',
    维度: tabs[kind][tab],
    当前卡片: focus,
    用户意图按原顺序: terms,
  }
  async function call(system: string, input: object) {
    signal.throwIfAborted()
    let raw = '',
      done = false
    const seen = new Set<number>()
    for await (const part of llm!.stream({
      provider,
      model,
      signal,
      system,
      maxTokens: 5400,
      messages: [{ role: 'user', content: [{ type: 'text', text: JSON.stringify(input) }] }],
    })) {
      signal.throwIfAborted()
      if (part.type === 'text-delta') {
        seen.add(part.index)
        raw += part.text ?? ''
      }
      if (part.type === 'block-end' && part.block?.type === 'text' && !seen.has(part.index))
        raw += part.block.text ?? ''
      if (part.type === 'finish') done = part.reason?.kind === 'stop'
      if (raw.length > 9000) throw Error('length')
    }
    signal.throwIfAborted()
    if (!done) throw Error('incomplete')
    try {
      return JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
    } catch {
      throw Error('format')
    }
  }
  const x = (await query(scope, signal)) as Data & { edition: string }
  if (
    x.edition !== 'simulation' ||
    x.version !== 'P1-20261219.1' ||
    x.date !== '2026-12-19' ||
    (kind === 'person'
      ? !x.person || x.person.基本信息.工号 !== scope.employee
      : !x.org ||
        !x.count ||
        JSON.stringify(x.path) !== JSON.stringify(scope.path) ||
        JSON.stringify(x.tags) !== JSON.stringify(scope.tags ?? []))
  )
    throw Error('scope')

  const onWork = tab === (kind === 'org' ? 4 : 5)
  let roster: Member[] | undefined
  async function members() {
    const result = (await query({ ...scope, tags: x.tags, roster: true }, signal)) as { roster: Member[] }
    if (result.roster.length !== x.count) throw Error('scope')
    roster = result.roster
  }
  if (onWork && kind === 'org' && x.path.length === 2) await members()
  const options = onWork ? available(x, roster) : []
  const planner =
    '你是人力画像分析规划员。只输出 JSON。按问题选择只读分析，不编造数据。' +
    (onWork
      ? '优先按实际可用字段生成 {"queries":[{"by":"day","metric":"hours","calc":"delta","order":"desc","limit":3,"chart":"bar"}]}。示例仅说明格式，按意图自主设计1至3个查询。by和metric只能取可用组合，day记录日，weekday按星期等权平均，member本部门员工周工时，peer下属组织人均周工时。hours工时，start上班，end下班，n记录人数。calc选择value原值、delta相对上一有效记录日增量(仅day)、medianGap与中位数之差、meanGap与均值之差。order为natural自然顺序、desc降序、asc升序。limit默认0表示全部，前几项为1至50。chart为bar、heat、table或line，line仅可用于自然顺序的day或weekday。只问上班时间用start，只问下班时间用end，要求上下班都分析时分开两个查询。时间走势、变化默认用value展示实际时刻，只有明确要求与上一记录日相减才用delta。只生成指定指标，不搭配无关指标。保留用户要求的图形和排序，追问沿用上图口径。缺少相应数据时不套用示例，改用已有卡片说明限制。饱和度和跨维度问题用已有卡片。'
      : '') +
    '已有卡片格式 {"cards":[{"id":"status","mode":"table"}]}。选1至5张不重复的卡，优先当前维度，严格使用目录的英文id与mode。人员配置问题只选status、moves、rotation、retirement。工时饱和度需同时看周工时与人员状态。'
  const direct =
    /^生成.{1,12}画像$|^AI (?:总结|轨迹洞察|面谈建议)$/.test(t.question) && focus.length > 0 && focus.length <= 5
  const plan = direct
    ? { cards: focus.map((id) => ({ id, mode: catalog[id].modes[0] })) }
    : await call(planner, {
        ...intent,
        ...(onWork ? { 可用组合: options, 上图: t.prior } : {}),
        目录: ids.map((id) => [id, catalog[id].title, catalog[id].modes]),
      })
  let queries: Spec[] | undefined = plan?.queries
  if (
    queries !== undefined &&
    (!onWork || !validSet(queries, kind === 'person') || !queries.length || queries.length > 3 || plan.cards?.length)
  )
    throw Error('plan')
  if (queries) queries = respectRequest(t.question, queries)
  const calculated = queries?.map((s) => compute(x, s, roster))
  const cards: Card[] = queries ? [] : plan?.cards
  if (
    !Array.isArray(cards) ||
    (!queries && !cards.length) ||
    cards.length > 5 ||
    cards.some((c) => !c || !ids.includes(c.id) || !allowed(c.id, c.mode)) ||
    new Set(cards.map((c) => c.id)).size !== cards.length
  )
    throw Error('plan')
  const selected = calculated ? [...new Set(calculated.map((c) => c.id))] : cards.map((c) => c.id)
  const hours = selected.some((k) =>
    ['weekly', 'hours', 'start', 'end', 'compare', 'duty', 'trip', 'travel'].includes(k),
  )
  if (!onWork && hours && kind === 'org' && x.path.length === 2) await members()
  const skills = [kind === 'person' ? 'hr-employee' : 'hr-organization', ...(hours ? ['hr-workload'] : [])]
  const guide = await Promise.all(skills.map((id) => readGuide(id)))
  const facts = {
    快照: x.date,
    在册人数: kind === 'org' ? x.count : undefined,
    证据: Object.fromEntries(
      selected.map((k) => [
        k,
        calculated ? { 数据: calculated.filter((r) => r.id === k).map(expose) } : evidence(x, k, roster),
      ]),
    ),
  }
  const system =
    guide.join('\n') +
    '\n仅输出JSON对象 {"title":"直接回答的短标题","analysis":"用中文根据证据回答当前问题","advice":"可执行的核查建议","sources":["实际引用的工具英文id"]}。标题不超过24字，正文只写一个最有价值的发现和一条证据，限90字；建议限60字，按用户要求给出核查动作。用简洁自然的中文。不复述输入、匿名编号或整列数据，不把匿名化当作数据缺失，不用Markdown。报告或面谈提纲可以展开至450字。仅使用证据中已有的原始数字，不自行计算、不换算日期、不列数字序号、不预测、不编造。数据不足时直接说明。'
  const full =
    kind === 'person' &&
    t.question === '生成员工画像' &&
    selected.includes('results') &&
    selected.includes('experience')
  const instruction = full
    ? '另在同一JSON对象中必须提供strength和development两个对象，各为 {"text":"一句话","id":"一个实际引用的指标英文id"}。两项id均须包含在sources中。strength写一条有直接证据的经历特点或已有积累，不能据记录数推定能力高低。development用开放式问题核实一项发展需求，不能把无记录当缺点。每项只使用自己id下的事实，勿重复正文，避免数字。'
    : ''
  const guard = queries
    ? '只解读本次计算的结果。图表已经在本机计算、排序和展示，无需重复制图。就分布或差异给出明确观察，成员统计仅解读人数、基准和范围，不要求姓名或逐人记录。时刻使用提供的时分，差值可为负。sources只能从这些英文键选择：' +
      selected.join(',')
    : ''
  const prompt = system + instruction + guard
  const summarize = async (correction: string) => {
    const draft = await call(prompt + correction, { ...intent, ...facts })
    const values = [draft?.title, draft?.analysis, draft?.advice]
    const sources: Key[] = draft?.sources
    if (
      values.some((s) => typeof s !== 'string' || !s.trim() || s.length > 1600 || /[<>]/.test(s)) ||
      !Array.isArray(sources) ||
      !sources.length ||
      sources.some((id) => !selected.includes(id))
    )
      throw Error('format')
    if (full)
      for (const item of [draft.strength, draft.development]) {
        if (
          !item ||
          typeof item.text !== 'string' ||
          !item.text.trim() ||
          item.text.length > 240 ||
          /[<>]/.test(item.text) ||
          !sources.includes(item.id)
        )
          throw Error('format')
        const known = numbers(JSON.stringify(facts.证据[item.id].数据))
        if (numbers(item.text).some((n) => !known.includes(n))) throw Error('numbers')
      }
    const known = numbers(JSON.stringify(facts))
    if (numbers(values.join(' ')).some((n) => !known.includes(n))) throw Error('numbers')
    if (
      queries?.some((q) => q.by === 'member') &&
      /(?:缺少|缺失|未提供|没有|不含|无)[^。，]{0,12}(?:数据|逐人|明细|中位数|名单|姓名|个人记录)|无法[^。，]{0,10}(?:计算|排名|排序|展示|绘制|比较|对比)/.test(
        values.join(' '),
      )
    )
      throw Error('format')
    return { draft, sources }
  }
  const { draft, sources } = await summarize('').catch((e: unknown) => {
    if (!queries || !(e instanceof Error) || !['format', 'numbers'].includes(e.message)) throw e
    return summarize(
      '重新根据证据生成。只陈述一项已算出的汇总事实，避免数字。不要声称缺明细或无法排序。严格使用指定的英文来源键。',
    )
  })
  return {
    ...(full
      ? {
          strength: { text: draft.strength.text, id: draft.strength.id },
          development: { text: draft.development.text, id: draft.development.id },
        }
      : {}),
    title: draft.title,
    analysis: draft.analysis,
    advice: draft.advice,
    sources: [...new Set(sources)],
    ...(queries ? { queries } : {}),
    cards: cards.map(({ id, mode }) => ({ id, mode })),
    skills,
    terms,
  }
}
