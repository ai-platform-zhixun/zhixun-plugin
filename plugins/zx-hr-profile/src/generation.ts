import { readGuide } from './bridge.mjs'
import { catalog, forKind, tabs, requestOK, allowed, type Key, type Mode } from './studio.ts'
import { evidence } from './evidence.ts'
import type { Data } from './analysis.ts'
import type { Member } from './portrait.ts'

type Host = { get(key: string): unknown }
type Target = { provider: string; model: string }
type Directory = { default?: Target; groups: { id: string; name: string; models: { id: string; name: string }[] }[] }
export type Selection = Target & { label: string; group: string; primary: boolean }
type Task = Target & { op: 'generate'; scope: Record<string, unknown>; question: string; tab: number; focus: Key[] }
type Card = { id: Key; mode: Mode }
type Observation = { text: string; id: Key }
export type Result = {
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
    Object.keys(t).length !== 7 ||
    !requestOK(t.scope) ||
    'find' in t.scope ||
    'roster' in t.scope
  )
    return false
  const kind = 'employee' in t.scope ? 'person' : 'org'
  return (
    [t.question, t.provider, t.model].every((s) => typeof s === 'string' && s.trim() && s.length <= 240) &&
    Number.isInteger(t.tab) &&
    !!tabs[kind][t.tab] &&
    Array.isArray(t.focus) &&
    t.focus.length <= forKind(kind).length &&
    t.focus.every((k) => forKind(kind).includes(k))
  )
}
const vocabulary =
  /工时投入|工作投入|组织结构|人员配置|组织能力|基本信息|关键历练|能力素质|成就信息|画布|画像|概览|解读|组织|部门|团队|员工|人员|岗位|职级|专业|人数|年龄|学历|硕士|以上|司龄|在岗|出差|休假|抽调|状态|异动|轮岗|计划|未来|累计|退休|入职|晋升|资格|测评|考核|成果|任务|签报|报告|研究|工时|时长|强度|饱和度|分布|投入|加班|作息|上下班|上班|下班|最早|最晚|每天|每日|哪个|哪天|本周|有效|完整周|中位数|偏高|偏低|最长|最短|最高|最低|多少|忙不忙|负荷|履历|经历|任职|教育|能力|成就|奖惩|工作|变化|趋势|区别|差异|比较|对比|结合|分析|生成|可视化|重点|建议|原因|为什么|总结|归纳|汇报|轨迹|洞察|代表事项|成长|发展|奖励|面谈|提纲|问题|核查|详细|简短|简洁|一句话|两条|三条|哪些|继续|进一步|异常|风险|依据|热力图|折线图|条形图|环形图|表格|指标卡|箱线图|时间轴|这张图|专题|综合|360/g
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
  const direct =
    /^生成.{1,12}画像$|^AI (?:总结|轨迹洞察|面谈建议)$/.test(t.question) && focus.length > 0 && focus.length <= 5
  const plan = direct
    ? { cards: focus.map((id) => ({ id, mode: catalog[id].modes[0] })) }
    : await call(
        '你是人力画像分析规划员。只输出 JSON {"cards":[{"id":"status","mode":"table"}]}。按问题选择1至5个不重复的只读指标工具，严格使用目录里的英文id及对应mode，按照重要性排序。具体问题优先于当前画布，追问沿用当前卡片。人员配置问题只选status、moves、rotation、retirement。优先选择2至3个指标。比较分类优先bar，时间优先line，具体数据才用table。不要选无关卡片。概览画像要覆盖多个维度。只需解读一张卡时沿用该卡片。工时饱和度需同时看周工时与人员状态。',
        { ...intent, 目录: ids.map((id) => [id, catalog[id].title, catalog[id].modes]) },
      )
  const cards: Card[] = plan?.cards
  if (
    !Array.isArray(cards) ||
    !cards.length ||
    cards.length > 5 ||
    cards.some((c) => !c || !ids.includes(c.id) || !allowed(c.id, c.mode)) ||
    new Set(cards.map((c) => c.id)).size !== cards.length
  )
    throw Error('plan')
  const selected = cards.map((c) => c.id)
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
  const hours = selected.some((k) =>
    ['weekly', 'hours', 'start', 'end', 'compare', 'duty', 'trip', 'travel'].includes(k),
  )
  let roster: Member[] | undefined
  if (hours && kind === 'org' && x.path.length === 2) {
    const result = (await query({ ...scope, tags: x.tags, roster: true }, signal)) as { roster: Member[] }
    if (result.roster.length !== x.count) throw Error('scope')
    roster = result.roster
  }
  const skills = [kind === 'person' ? 'hr-employee' : 'hr-organization', ...(hours ? ['hr-workload'] : [])]
  const guide = await Promise.all(skills.map((id) => readGuide(id)))
  const facts = {
    快照: x.date,
    在册人数: kind === 'org' ? x.count : undefined,
    证据: Object.fromEntries(selected.map((k) => [k, evidence(x, k, roster)])),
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
  const draft = await call(system + instruction, { ...intent, ...facts })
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
    cards: cards.map(({ id, mode }) => ({ id, mode })),
    skills,
    terms,
  }
}
