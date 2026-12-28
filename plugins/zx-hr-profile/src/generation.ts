import { resolvePanels,validPanels } from './panel-source.ts'
import { assertBrief, skillFacts, skillKeys } from './skill-facts.ts'
import { normalizeReading, sectionPrompt } from './reading-sections.ts'
import { assertHoursBasis, audienceTask, checkAction, chooseExamples } from './decision.ts'
import { hoursComparison,monthFacts } from './reading.ts'
import { advisoryPolicy, assertAdvisory, naturalTone, suggest } from './advisory.ts'
import { employeeText, concurrentTraining, pageSkills, methodsFor, scopedFacts, readingKeys, unsupportedClaim } from './methods.ts'
import { profileSystem } from './profilePrompt.ts'
import { businessText } from './display.ts'
import { publicCopy, sampleUsage, validAttempt, type Attempt, type Progress } from './stream.ts'
import { offered } from './dimensions.ts'
import { respectRequest, available, compute, expose, validSet, type Spec } from './explore.ts'
import { readGuide } from './bridge.mjs'
import { styles, catalog, forKind, tabs, requestOK, allowed, type Key, type Mode } from './studio.ts'
import { evidence } from './evidence.ts'
import type { Data } from './analysis.ts'
import type { Member } from './portrait.ts'

type Host = { get(key: string): unknown }
type Target = { provider: string; model: string }
type Directory = { default?: Target; groups: { id: string; name: string; models: { id: string; name: string }[] }[] }
export type Selection = Target & { label: string; group: string; primary: boolean }
type Task = Target & {
  revision?:string
  audience?:string
  panels?:string[]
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
  panels?:string[]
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
  usage?: Attempt['usage']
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
    Object.keys(t).length !== (t.prior === undefined ? 7 : 8)+(t.audience===undefined?0:2)+(t.panels===undefined?0:1) ||
    (t.panels!==undefined && (!t.audience||t.prior!==undefined||!t.scope||
       !validPanels(t.panels,Object.hasOwn(t.scope,'employee')?'person':'org'))) ||
    (t.audience!==undefined && (typeof t.revision!=='string'|| !/^[a-f0-9]{32}$/.test(t.revision))) ||
    (t.audience===undefined && t.revision!==undefined) ||
    (t.audience!==undefined && (typeof t.audience!=='string'|| !/^(leader|hr)-(brief|full)$/.test(t.audience))) ||
    !requestOK(t.scope) ||
    'detail' in t.scope ||
    'find' in t.scope ||
    'roster' in t.scope
  )
    return false
  const kind = 'employee' in t.scope ? 'person' : 'org'
  return (
    (t.prior === undefined || validSet(t.prior, kind === 'person')) &&
    [t.question, t.provider, t.model].every((s) => typeof s === 'string' && s.trim() && s.length <= 240) &&
    Number.isInteger(t.tab) &&
    !!tabs[kind][t.tab] &&
    Array.isArray(t.focus) &&
    t.focus.length <= forKind(kind).length &&
    t.focus.every((k) => forKind(kind).includes(k))
  )
}
class OutputLimitError extends Error {}
const vocabulary =
  /工作日工时|集团领导|管理层|业务主管|人力资源|人才培养|人员安排|培养|梯队|调配|交接|排班|建议|统计|各有|份数|数量|文稿|类别|登记录入|对照|重新组织图表|重新解读专题|司龄|整月|现岗|主档|字段|待补充|入司|登记|资格类别|撤销|颁发|任职类型|任职段|异动原因|记录数|差额|相差|在册|占比|覆盖率|比例|按类型|等级|性别|年龄段|专业|学历|学位|职级|类别|分年|按年|年度|按月|年限|考核|分项|本年|关联|排序|跨维度|前三|前五|月份|当前图表|报告|工时投入|工作投入|组织结构|人员配置|组织能力|基本信息|关键历练|360评价|成就信息|画布|画像|概览|解读|组织|部门|团队|员工|人员|岗位|职级|专业|人数|年龄|学历|硕士|以上|司龄|在岗|出差|休假|抽调|状态|异动|轮岗|计划|未来|累计|退休|入职|晋升|资格|测评|考核|成果|任务|签报|报告|研究|工时|时长|强度|饱和度|分布|投入|加班|作息|上下班|上班|下班|最早|最晚|每天|每日|哪个|哪天|本周|有效|完整周|记录日|前一个|前一|上一|逐日|按日|按周|按星期|星期|周几|周一|周五|工作日|周末|均值|均线|平均|日均|人均|中位数|差值|基准|偏离|增幅|增量|增加|减少|最多|最少|最大|最小|从高到低|降序|升序|排序|排名|前三|前五|前十|热图|柱状图|改为|改成|同样|上图|再加|一起|分别|波动|偏高|偏低|最长|最短|最高|最低|多少|忙不忙|负荷|履历|经历|任职|教育|能力|成就|奖惩|工作|变化|趋势|区别|差异|比较|对比|结合|分析|生成|可视化|重点|建议|原因|为什么|总结|归纳|汇报|轨迹|洞察|代表事项|成长|发展|奖励|面谈|提纲|问题|核查|详细|简短|简洁|一句话|两条|三条|哪些|继续|进一步|异常|风险|依据|热力图|折线图|条形图|环形图|表格|指标卡|箱线图|时间轴|这张图|专题|综合|360|前(?:50|[1-4]\d|[1-9])(?!\d)/g
const numbers = (s: string) => s.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? []
export async function generate(
  ctx: Host,
  t: Task,
  signal: AbortSignal,
  query: (r: Record<string, unknown>, s: AbortSignal) => Promise<unknown>,
  send?: (event: Progress) => void,
): Promise<Result> {
  signal.throwIfAborted()
  if (!validGeneration(t)) throw Error('request')
  const { provider, model, scope, tab } = t
  const focus=t.focus.slice()
  const llm = ctx.get('llm') as Runtime | undefined
  if (!llm?.stream || !(await models(ctx)).some((m) => m.provider === provider && m.model === model))
    throw Error('model')
  await llm.resolveCallConfig({ provider, model })
  const kind = 'employee' in scope ? 'person' : 'org'
  if(t.panels && (focus.length+t.panels.length>5||!pageSkills(kind,tab).length))throw Error('scope')
  const originalQuestion=t.question
  if (t.panels&&!t.question.startsWith('调整当前图表 · ')) t={...t,question:'跨维度综合分析 · 解读'}
  if (t.audience&&!t.panels) {
    const page = tab ? tabs[kind][tab] : kind === 'person' ? '员工' : '组织'
    if (t.prior || !pageSkills(kind, tab).length || t.question !== '生成' + page + '画像') throw Error('scope')
  }
  const requestedTab = tabs[kind].findIndex((name) => t.question === '生成' + name + '画像')
  if (
    requestedTab > 0 &&
    requestedTab < tabs[kind].length - 1 &&
    (requestedTab !== tab || !focus.length || focus.some((key) => catalog[key].tab !== requestedTab))
  )
    throw Error('scope')
  const ids = forKind(kind)
  const terms = originalQuestion.match(vocabulary)?.slice(0, 48) ?? []
  if (!terms.length) throw Error('terms')
  const labels = Object.fromEntries(Object.entries(catalog).map(([id, card]) => [id, card.title]))
  const human = (v: string) => {
    const text = reading ? naturalTone(v) : v
    return businessText(reading && kind === 'person' ? employeeText(text) : text, labels)
  }
  const intent = {
    画像: kind === 'person' ? '员工' : '组织',
    维度: tabs[kind][tab],
    当前卡片: focus,
    用户意图按原顺序: terms,
  }
  // Keep tenure attached to the relevant role in prose, never to a potentially ambiguous headline.
  let reading = false
  const careerTitle = (value: string) => /[零〇一二三四五六七八九十百两半\d]+(?:个|余|多)?(?:年|月)/.test(value)
  function invalidHeadline(title: string, keys: Key[]) {
    if (!reading) return false
    if (kind === 'org') return /过半|多数|少数|大部分|绝大|普遍/.test(title)
    return (
      keys.some((id) => ['history', 'changes', 'experience', 'identity', 'service'].includes(id)) && careerTitle(title)
    )
  }
  const attempts: Attempt[] = []
  let measured = true
  let statusFacts = ''
  // The model may pair two valid figures with the wrong categories. Only the local
  // calculation owns quantitative statements in a personnel-status share answer.
  function visibleCopy(copy: { title: string; analysis: string; advice: string }, final = false) {
    const prose = (value: string) => statusFacts && /[\d%％]|百分之|[一二三四五六七八九十]成/.test(value) ? '' : human(value)
    const title = prose(copy.title)
    const analysis = !statusFacts || final || copy.advice ? prose(copy.analysis) : ''
    return {
      title: title || (statusFacts ? '人员状态占比' : ''),
      analysis: [statusFacts, analysis].filter(Boolean).join('\n\n'),
      advice: prose(copy.advice),
    }
  }
  function reportUsage() {
    if (measured && attempts.length && attempts.every(validAttempt)) send?.({ kind: 'attempts', attempts })
  }
  async function call(system: string, input: object, known?: Set<number>, evidenceKeys?: Key[]) {
    let usage: Attempt['usage'] | undefined
    let thinking = false
    let basis = ''
    let previous = ''
    let limited = false
    signal.throwIfAborted()
    let raw = '',
      done = false
    const seen = new Set<number>()
    for await (const part of llm!.stream({
      provider,
      model,
      signal,
      system: profileSystem(kind, tab, system, evidenceKeys),
      maxTokens: 5400,
      messages: [{ role: 'user', content: [{ type: 'text', text: JSON.stringify(input) }] }],
    })) {
      signal.throwIfAborted()
      if (part.type === 'usage') usage = part.usage
      if (!thinking && !reading && part.type === 'reasoning-delta' && part.text) {
        thinking = true
        send?.({ kind: 'thinking', delta: known ? '分析统计依据。\n\n' : '选择画像指标。\n\n' })
      }
      if (part.type === 'text-delta') {
        seen.add(part.index)
        raw += part.text ?? ''
      }
      if (part.type === 'block-end' && part.block?.type === 'text' && !seen.has(part.index))
        raw += part.block.text ?? ''
      if (part.type === 'finish') {
        done = part.reason?.kind === 'stop'
        limited = part.reason?.kind === 'max-tokens'
      }
      if (raw.length > 9000) throw Error('length')
      if (!reading && known && send && part.type === 'text-delta') {
        const { copy, basis: summary } = publicCopy(raw, known)
        if (thinking && summary.length > basis.length && summary.startsWith(basis)) {
          send({ kind: 'thinking', delta: summary.slice(basis.length) })
          basis = summary
        }
        if (
          invalidHeadline(copy.title, evidenceKeys ?? []) ||
          methods.some((method) => unsupportedClaim(method, copy.title + copy.analysis + copy.advice, sameMonth))
        )
          continue
        const next = JSON.stringify(copy)
        if (previous !== next && (copy.title || copy.analysis || copy.advice)) {
          previous = next
          send({ kind: 'text', ...visibleCopy(copy) })
        }
      }
    }
    signal.throwIfAborted()
    if (usage && done) attempts.push({ provider, model, usage: sampleUsage(usage) })
    else measured = false
    if (limited) throw new OutputLimitError('incomplete')
    if (!done) throw Error('incomplete')
    try {
      return JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
    } catch {
      throw Error('format')
    }
  }
  send?.({ kind: 'lookup' })
  const x = (await query(scope, signal).catch((e) => {
    signal.throwIfAborted()
    throw Error('source')
  })) as Data & { edition: string }
  if (
    (t.revision!==undefined && t.revision!==x.revision) ||
    x.edition !== 'simulation' ||
    x.version !== 'V1.3-20261219' ||
    x.date !== '2026-12-19' ||
    (kind === 'person'
      ? !x.person || x.person.基本信息.工号 !== scope.employee
      : !x.org ||
        !x.count ||
        JSON.stringify(x.path) !== JSON.stringify(scope.path) ||
        JSON.stringify(x.tags) !== JSON.stringify(scope.tags ?? []))
  )
    throw Error('scope')

  const panels=t.panels?await resolvePanels(x,scope,t.panels,t.audience!.startsWith('hr'),r=>query(r,signal)):[]
  const native=focus.slice()
  if (panels.length) {
    if(t.question.startsWith('调整当前图表 · ')&&(focus.length||panels.length!==1))throw Error('plan')
    for(const item of panels) if(!focus.includes(item.id))focus.push(item.id)
  }
  const onWork = tab === (kind === 'org' ? 4 : 5)
  let roster: Member[] | undefined
  async function members() {
    const result = (await query({ ...scope, tags: x.tags, roster: true }, signal)) as { roster: Member[] }
    if (result.roster.length !== x.count) throw Error('scope')
    roster = result.roster
  }
  if (onWork && kind === 'org' && x.path.length === 2) await members()
  const timeOnly =
    /工时|工作时长|上班|下班|作息|记录日|按星期/.test(t.question) &&
    !/结合|跨维度|人员配置|在岗人数|资格|测评|异动|关联分析/.test(t.question)
  const fields = timeOnly ? [] : offered(x)
  const options = x.days ? available(x, roster) : []
  const reuse =
    t.prior?.length &&
    ((/^(?:据此|基于(?:以上|这个|这些|上述)|针对(?:这个|这些)|接下来|那|继续).*(?:建议|安排|培养|怎么办|如何|怎么)/.test(
      t.question,
    ) &&
      !/换|改成|跨维度|再加|结合/.test(t.question)) ||
      /^(AI (?:总结|分析|对比|归纳|建议|报告|面谈建议)|解读当前图表|员工面谈提纲|重新解读专题|重新组织图表)$/.test(
        t.question,
      ))
  const statusShare = kind === 'org' && !reuse && !t.audience &&
    /人员状态|在岗(?:人数)?(?:占比|比例)/.test(t.question) && /占比|比例/.test(t.question) &&
    !/跨维度|比较|对比|工时|学历|部门|按年|资格|测评|轮岗|趋势|变化|岗位|年龄|性别|按月|累计|出差次数/.test(t.question) &&
    fields.some(f => f.metric === 'status' && f.share)
  const fieldGuide = fields.length
    ? '也可以按指标表选择 {"queries":[{"by":"field","metric":"指标英文名","calc":"value","order":"natural","limit":0,"chart":"bar"}]}。数值分析、比例、排序、统计、对比、换图优先生成queries。每项必须有6个键。share仅限标记为可除以在册的指标，不先截断分母。delta与line仅限按年序列，line要求natural。时间差用serviceGap，累计和未来轮岗差额用rotationGap。材料本年resultsYear和累计results分开。跨维度选择不同来源。指标表没有该数据时不得改用近似指标。'
    : ''
  const explicit =
    fields.length > 0 &&
    !/饱和|原因分析|面谈|报告|总结|建议|跨维度|解读|结合|核查|工时|作息|上班|下班|出差|休假/.test(t.question) &&
    /统计|按年|分年|对比|比较|差额|相差|条形图|柱状图|折线图|热力图|表格|占比|比例|覆盖率|排序|最多|前[一二三四五六七八九十0-9]|待补充|各有多少|均值|中位数/.test(
      t.question,
    )
  const required =
    kind === 'org' &&
    /资格/.test(t.question) &&
    /测评/.test(t.question) &&
    /覆盖率/.test(t.question) &&
    !/类别|按年|分年|各年/.test(t.question)
      ? 'coverage'
      : kind === 'org' &&
          /轮岗/.test(t.question) &&
          /未来/.test(t.question) &&
          /累计/.test(t.question) &&
          /差/.test(t.question)
        ? 'rotationGap'
        : kind === 'person' && /司龄/.test(t.question) && /现岗/.test(t.question)
          ? /相差|差额|差多少/.test(t.question)
            ? 'serviceGap'
            : 'service'
          : undefined
  if (explicit && required && !fields.some((f) => f.metric === required)) throw Error('insufficient')
  const planner = explicit
    ? '你负责为分析画布规划查询。只返回一个JSON对象，格式为 {"queries":[{"by":"field","metric":"替换为可用指标英文名","calc":"value","order":"natural","limit":0,"chart":"bar"}]}。按用户要求选择一至三个指标。每个查询只输出这六个字段。by必须是字符串field，metric必须从指标表的英文键中直接复制，不能写中文名称或当前卡片名。问题明确要求差额时使用差额指标。比较两个时期时分别选取两项。calc为value原值、meanGap与均值差、medianGap与中位数差、share在册占比（须支持）、delta按年相邻差（须按年）。order为natural、asc或desc。limit默认0，前几名用1到50。chart取bar、table、heat或line，只有按年且自然顺序可选line。无匹配字段时返回空queries。'
    : '你是人力画像分析规划员。只输出 JSON。按问题选择只读分析，不编造数据。' +
      fieldGuide +
      (options.length || fields.length
        ? '工时问题可按实际可用字段生成 {"queries":[{"by":"day","metric":"hours","calc":"delta","order":"desc","limit":3,"chart":"bar"}]}。示例仅说明格式，按意图自主设计1至3个查询。by和metric只能取可用组合，day记录日，weekday按星期等权平均，member本部门员工周工时，peer下属组织人均周工时。hours工时，start上班，end下班，n记录人数。calc选择value原值、delta相对上一有效记录日增量(仅day)、medianGap与中位数之差、meanGap与均值之差。order为natural自然顺序、desc降序、asc升序。limit默认0表示全部，前几项为1至50。chart为bar、heat、table或line，line仅可用于自然顺序的day或weekday。只问上班时间用start，只问下班时间用end，要求上下班都分析时分开两个查询。时间走势、变化默认用value展示实际时刻，只有明确要求与上一记录日相减才用delta。只生成指定指标，不搭配无关指标。保留用户要求的图形和排序，追问沿用上图口径。缺少相应数据时不套用示例，改用已有卡片说明限制。任务量与排班不足，饱和度问题用已有卡片核实。'
        : '') +
      '已有卡片格式 {"cards":[{"id":"status","mode":"table"}]}。选1至5张不重复的卡，优先当前维度，严格使用目录的英文id与mode。人员配置问题只选status、moves、rotation、retirement。工时饱和度需同时看周工时与人员状态。'
  const adviceOnly =
    /建议|如何安排|怎么安排|怎么办/.test(t.question) && !/图|表格|比较|对比|跨维|差额|排序|趋势/.test(t.question)
  // A named topic takes precedence over a substring in its label (轮岗计划 vs 轮岗).
  const remaining = ids.reduce((text, id) => text.replaceAll(catalog[id].title, ''), t.question)
  const requestedCards = ids.filter((id) => t.question.includes(catalog[id].title) || catalog[id].match.test(remaining))
  // The fixed organization hours page has six cards. Canvas edits still allow only five.
  const cardLimit = t.audience && kind === 'org' && onWork ? 6 : 5
  const direct =
    ((adviceOnly && requestedCards.length > 0 && requestedCards.every((id) => focus.includes(id))) ||
      /^生成.{1,12}画像$|^AI (?:总结|轨迹洞察|面谈建议|建议|分析|归纳)$| · (?:解读|建议)$/.test(t.question)) &&
    focus.length > 0 &&
    focus.length <= cardLimit
  const candidates = fields.filter((f) => !required || f.metric === required)
  const planInput = {
    ...intent,
    当前卡片: explicit ? undefined : focus,
    可用组合: explicit ? undefined : options,
    上图: t.prior,
    指标表: candidates.length
      ? Object.fromEntries(
          candidates.map((f) => [
            f.metric,
            { 含义: f.name, 可选share: f.share, 按年: f.timeline, 维度: tabs[kind][f.tab] },
          ]),
        )
      : undefined,
    目录: explicit ? undefined : ids.map((id) => [id, catalog[id].title, catalog[id].modes]),
  }
  const editCard = t.question.startsWith('调整当前图表 · ')
  async function planQuery() {
    if (editCard) {
      if (focus.length !== 1 || t.prior?.length) throw Error('plan')
      const id = focus[0]
      const options = panels[0]?.modes ?? catalog[id].modes
      const choice = await call(
        '仅选择当前卡片的展示方式。优先用户明确指定的方式，取所给模式英文值之一。只输出 {"mode":"所选模式"}。',
        { ...intent, 卡片: panels[0]?.data.图表 ?? catalog[id].title, 模式: Object.fromEntries(options.map((k) => [k, styles[k]])) },
      )
      if (!choice || !options.includes(choice.mode)) throw Error('plan')
      const exact = options.find((k) => t.question.trim().endsWith(styles[k]))
      return { cards: [{ id, mode: exact ?? choice.mode }] }
    }
    if (reuse) return { queries: t.prior }
    if (statusShare) return { queries: [
      { by: 'field', metric: 'status', calc: 'share', order: 'desc', limit: 0, chart: 'bar' },
    ] }
    if (direct) return { cards: focus.map((id) => ({ id, mode: catalog[id].modes[0] })) }
    if (
      timeOnly &&
      /折线图|条形图|柱状图|热力图|表格|均值之差|中位数之差|前一个记录日/.test(t.question) &&
      !/饱和|排班|任务|建议|解释原因/.test(t.question)
    ) {
      const by = /按星期|星期几/.test(t.question)
        ? 'weekday'
        : /按日|逐日|每日|前一个记录日/.test(t.question)
          ? 'day'
          : undefined
      const calc =
        /中位数/.test(t.question) && /差|偏离/.test(t.question)
          ? 'medianGap'
          : /均值/.test(t.question) && /差|偏离/.test(t.question)
            ? 'meanGap'
            : /增量|较前一|较上一|增加最多/.test(t.question)
              ? 'delta'
              : undefined
      const allowedSeries = options.filter(
        (o) =>
          (!by || o.by === by) &&
          (!/工时/.test(t.question) || /上班|下班|打卡人数/.test(t.question) || o.metric === 'hours'),
      )
      if (!allowedSeries.length) throw Error('insufficient')
      const guide =
        '只返回 JSON 对象 {"queries":[{"by":"day","metric":"hours","calc":"value","order":"natural","limit":0,"chart":"bar"}]}。每个查询仅有六项，每项都必填。只用可用组合中的 by 和 metric。day 逐日，weekday 按星期，member 成员，peer 组织。hours 工时，start 上班，end 下班，n 记录人数。上下班两个指标分别生成。calc 用 value 原值，meanGap 与均值之差，medianGap 与中位数之差，delta 较前一记录日变化。order 取 natural、desc 或 asc。limit是整数，默认0。chart 取 line、bar、heat 或 table。折线必须 natural。'
      for (const hint of ['', '上次没有通过校验。遵守指定分组、计算方式和实际可用组合。']) {
        const p = await call(guide + hint, {
          ...intent,
          当前卡片: undefined,
          可用组合: allowedSeries,
          指定分组: by,
          指定计算: calc,
          上图: t.prior,
        })
        const values: Spec[] | undefined = p?.queries
        if (!values || !validSet(values, kind === 'person') || !values.length || values.length > 3 || p.cards?.length)
          continue
        if (
          !values.every(
            (q) => (!calc || calc === q.calc) && allowedSeries.some((o) => o.metric === q.metric && o.by === q.by),
          )
        )
          continue
        try {
          respectRequest(t.question, values)
          return p
        } catch {
          continue
        }
      }
      throw Error('plan')
    }
    if (!explicit) return call(planner, planInput)
    for (const addition of ['', '上次查询未通过校验，仅从给出的指标表选键。没有可用组合则返回空数组。']) {
      const p = await call(planner + addition, planInput)
      const values: Spec[] | undefined = p?.queries
      if (!values || !validSet(values, kind === 'person') || values.length > 3 || p.cards?.length) continue
      if (!values.length) throw Error('insufficient')
      if (values.every((q) => q.by === 'field' && candidates.some((f) => f.metric === q.metric))) return p
    }
    throw Error('plan')
  }
  if (!reuse && !direct && !statusShare) send?.({ kind: 'planning' })
  const plan = await planQuery()
  let queries: Spec[] | undefined = plan?.queries
  if (
    queries !== undefined &&
    (!validSet(queries, kind === 'person') || !queries.length || (!reuse && queries.length > 3) || plan.cards?.length)
  )
    throw Error('plan')

  if (queries && !reuse) queries = respectRequest(t.question, queries)
  if (queries?.some((q) => q.by === 'member') && !roster && kind === 'org' && x.path.length === 2) await members()
  const calculated = queries?.map((s) => compute(x, s, roster))
  if (statusShare && calculated?.length === 1) {
    const rows = calculated[0].rows.map(({label, raw, value}, i) => {
      const name = /^(在岗|出差|休假|未打卡)$/.test(label) ? label : '分组' + (i + 1)
      return name + ' ' + raw + ' 人（' + value + '%）'
    })
    statusFacts = '在册 ' + x.count + ' 人，' + rows.join('，') + '。'
  }
  const cards: Card[] = queries ? [] : plan?.cards
  if (
    !Array.isArray(cards) ||
    (!queries && !cards.length) ||
    cards.length > cardLimit ||
    cards.some((c) => !c || !ids.includes(c.id) || !(panels.length && editCard ? panels[0].modes.includes(c.mode) : allowed(c.id, c.mode))) ||
    new Set(cards.map((c) => c.id)).size !== cards.length
  )
    throw Error('plan')
  // A local display edit consumes a validated chart plan, never an unrelated narrative.
  if (editCard) {
    reportUsage()
    const [{ id, mode }] = cards
    return {
      title: (panels[0]?.data.图表 ?? catalog[id].title) + ' · ' + styles[mode],
      analysis: '只调整当前卡片，保留原统计范围。',
      advice: '',
      sources: [id],
      cards,
      skills: [],
      terms,
    }
  }
  const selected = calculated ? [...new Set(calculated.map((c) => c.id))] : cards.map((c) => c.id)
  const hours = selected.some((k) =>
    ['weekly', 'hours', 'start', 'end', 'compare', 'duty', 'trip', 'travel'].includes(k),
  )
  if (!roster && !onWork && hours && kind === 'org' && x.path.length === 2) await members()
  reading = !queries && !adviceOnly && /画像$|解读|AI (?:分析|轨迹洞察|总结|归纳)/.test(t.question)
  const dimensionRead = reading && !['生成员工画像', '生成组织画像'].includes(t.question)
  const methods = dimensionRead ? methodsFor(kind, selected) : []
  const sameMonth = methods.includes('hr-competency') && concurrentTraining(x)
  const skills = !reading
    ? []
    : methods.length
      ? methods
      : [kind === 'person' ? 'hr-employee' : 'hr-organization', ...(hours ? ['hr-workload'] : [])]
  const specific = methods.length === 1 && t.question === '生成' + tabs[kind][tab] + '画像' ? methods[0] : undefined
  const pageRead = !!t.audience && !panels.length
  const evidenceIds = panels.length ? selected : pageRead ? skillKeys(x,specific,selected,t.audience!.startsWith('hr')) : readingKeys(x, specific, selected)
  if (t.audience && !panels.length && JSON.stringify(skills) !== JSON.stringify(pageSkills(kind,tab))) throw Error('scope')
  const hr = t.audience?.startsWith('hr-')
  const guide = await Promise.all(skills.map(async (id) => {
    const body = await readGuide(id)
    if (!t.audience) return body
    // Filter only after integrity verification. Free-form canvas questions retain the original guide.
    return chooseExamples(body, t.audience).split('\n').filter(line => !/^(人力|领导)视角｜/.test(line) ||
      (t.audience && line.startsWith(hr ? '人力视角｜' : '领导视角｜'))).join('\n')
  }))
  const comparison = t.audience && !panels.length && kind === 'org' && evidenceIds.includes('weekly') ? hoursComparison(x) : undefined
  const pageData = (k: Key) => {
    if(pageRead && tab===0 && kind==='org' && (k==='rotation'||k==='retirement')){
      const num=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>=0?n:undefined
      const overlap=num(x.org?.[1]?.轮岗与预计退休交集)
      const plans=num(x.org?.[1]?.快照次日至次年末计划轮岗人数)
      if(plans!=null && overlap!=null && x.retire!=null && overlap<=Math.min(plans,x.retire))
        return {数据:k==='rotation'?{从现在到次年末计划轮岗人数:plans,次年:Number(x.date.slice(0,4))+1,同时在预计退休名单人数:overlap}:{未来三年预计退休人数:x.retire,同时在计划轮岗名单人数:overlap}}
    }
    const extra = pageRead && specific ? skillFacts(x,k,!!hr) : undefined
    if(extra && k==='weekly' && hr)return {数据:extra}
    if (comparison && k==='weekly') return { 数据: { 最近两完整月: monthFacts(x).slice(-2), 按人数工作日和日均顺序分解估算: comparison, ...extra } }
    if(extra) return {数据:extra}
    return scopedFacts(specific,k,evidence(x,k,roster))
  }
  const facts = {
    快照: x.date,
    在册人数: kind === 'org' ? x.count : undefined,
    证据: Object.fromEntries(
      evidenceIds.map((k) => [
        k,
        panels.length ? {
          数据: panels.filter(item=>item.id===k).map(item=>item.data),
          联动原图: native.includes(k)?evidence(x,k,roster):undefined,
        } : calculated
          ? { 数据: calculated.filter((r) => r.id === k).map(expose) }
          : pageData(k),
      ]),
    ),
  }
  const system =
    '你是集团人力资源专家，向集团领导提供决策支持。' +
    (t.question.startsWith('跨维度综合分析')
      ? '先指明各组选中指标能共同回答什么，逐组引用证据。仅有汇总不能推断某一类员工的表现或相关性。'
      : '') +
    (t.question.endsWith(' · 解读')
      ? '围绕这组材料回答一个管理问题，用可比数据说明业务意义。不同期间不能推导因果，不逐图复述。'
      : '') +
    (adviceOnly
      ? '用户要求管理行动。标题直接写建议，先回答如何做。分析只用关键事实解释决策，建议给出谁来牵头、实施动作和如何判断效果，勿以补录或核对数据作为主要建议。'
      : '') +
    (/培养|梯队|接班/.test(t.question)
      ? '重点讨论轮岗学习目标、导师带教、接任准备或独立履职验证，选择与证据直接相关的行动。'
      : '') +
    (kind === 'person'
      ? '站在员工发展和主管面谈角度，结合已有经历，给出具体的辅导或实践机会。'
      : x.path.length >= 2
        ? '站在部门负责人角度，说明岗位配置、专业培养或人员负荷是否需要干预，给出干预条件。'
        : '站在集团领导角度，关注人才梯队、资源调配、能力覆盖和交接连续性。') +
    '先回答问题，再说明对管理的影响。明确索要建议时给出有依据的用人选择和适用范围，避免项目计划、排班细节和技术操作。差异很小时说明是否值得调整，不必制造风险。资料不足时明确需要的业务信息。不要只建议核查数据，不依据工时判断绩效或直接作人事决定。直接引用工具提供的时分，不计算时差，不拆分日期，不将总数加千位分隔符。英文来源键只写入sources与id，正文写中文业务名称。\n' +
    '\n仅输出JSON对象 {"title":"直接回答的短标题","analysis":"用中文根据证据回答当前问题","advice":"具体的人力管理建议","sources":["实际引用的工具英文id"]}。标题不超过24字，分析以关键证据为主，建议说明后续如何检验，合计尽量在300字以内。用简洁自然的中文。不复述输入、匿名编号或整列数据，不把匿名化当作数据缺失，不用Markdown。报告或面谈提纲可以展开至450字。仅使用证据中已有的原始数字，不自行计算、不换算日期、不列数字序号、不预测、不编造。数据不足时直接说明。'
  const full =
    !t.audience &&
    kind === 'person' &&
    t.question === '生成员工画像' &&
    selected.includes('results') &&
    selected.includes('experience')
  const narrative =
    kind === 'person' && (full || tab === 2) && selected.some((id) => id === 'experience' || id === 'history')
      ? '以职业经历为主线，标题只概括业务方向，不写任何时间或年限，不能把总司龄归到某一领域。综合用主要岗位的累计年限交代背景。再用转岗前后的代表性项目说明一条有依据的联系，突出积累和新任务，不要穿插培训考核或堆工时。不能说过往某领域经验已应用于新项目，除非有直接证据。参与不代表负责。建议从新任务出发，紧扣当前视角。'
      : ''
  const instruction = full
    ? '另在同一JSON对象中必须提供strength和development两个对象，各为 {"text":"一句话","id":"一个实际引用的指标英文id"}。两项id均须包含在sources中。strength写一条有直接证据的经历特点或已有积累，不能据记录数推定能力高低。development用建议语气写一个具体的成长练习，不能把无记录当缺点。每项只使用自己id下的事实，勿重复正文，避免数字。'
    : ''
  const guard = queries
    ? '只解读本次计算的结果。图表已经在本机计算、排序和展示，无需重复制图。就分布或差异给出明确观察，成员统计仅解读人数、基准和范围，不要求姓名或逐人记录。时刻使用提供的时分，差值可为负。sources只能从这些英文键选择：' +
      selected.join(',')
    : ''
  const readingSystem = [
    '本次是画像解读。以人力专家向领导汇报的口吻写。只讲最有用的一件事。涉及任职时总结不写年限，避免把总司龄归到一个领域。',
    sectionPrompt,
    panels.length ? '仅解读所选图表和联动原图。技能登记等级不能证明实际胜任。技能名称仅给出关键词，不能当作已有工作成果。建议训练时明确只是假设的练习，不预设已发生的任务。有效行数是展示记录行数，不能当人数、次数、时长或覆盖率。分类被隐去时不能推测类别、个人、部门、因果关系或总量。结合本次关注点，用实际指标说明能判断什么，简明提出条件和可执行安排。' : '',
    '任职时长用提供的整年或约年，无年数时原样使用月数。只用给出的数字，不计算，不拆分统计口径。不要列出字段名、编号、括注、数据键、工时流水账或时间清单。引用只填入sources。缺少可比数据时只列举有记录的事实。不同来源没有关联键时不得归因、合并数量或把个人材料归给某个项目。',
    '参与不代表主导。不能把计划当成结果。拟议的安排不能写成已经发生。',
    ...guide,
    t.audience && audienceTask(kind, !!hr, tab === 0),
    pageRead && specific==='hr-org-hours' && hr && '人力版有时长分组时，总结直接写达到该时长的人数变化，知悉用占比和全体日均分钟差。没有明确任务冲突，advice必须仅填目前无需特别关注。不要追加解释。',
    pageRead && specific==='hr-staffing' && evidenceIds.length===1 && evidenceIds[0]==='rotation' && '本次只讲分年轮岗安排。不能推断人员交集或人员流失。领导关心如何保持业务连续，人力关心分批带教的时机。',
    pageRead && specific==='hr-competency' && (hr
      ? '360评价的人力版：指出本轮高分项和各组评分差异，结合分组意见提出一项可观察的培养目标。缺少评分时只陈述已有反馈。'
      : '360评价的领导版：标题讲评价人认可的表现，知悉说明分项分数和各方意见。仅在有具体建议时写下一项工作怎么改。禁止把培训、资格、工时或绩效换算成评分。'),
    pageRead && specific==='hr-career' && '总结讲跨岗位延续的业务经验。知悉只比较转岗前后各一项实践。无需安排时不提行动。',
    pageRead && specific==='hr-org-capability' && '总结要能独立读懂，写清是哪种经历或哪批人。不能说“两类经历”“有人”“难辨”等含糊短语。',
    pageRead && '最终要求：总结讲清人的专业积累或业务变化，分工和练习只能写在关注。知悉给一两条能支撑总结的事实，不重复标题。严禁套用示例、补造经历或叫读者查资料。用“这位员工”或省略主语，不写姓名。证据不足以支持具体行动时直接结束。',
    pageRead && evidenceIds.length===1 && evidenceIds[0]==='grades' && '本次重点是连续年度考核，按给出的此前连续年数和等级、最新年度和等级概括变化。知悉给出两年分数即可。没有具体事项，关注填目前无需特别关注。',
    t.audience && (t.audience.endsWith('full')
      ? '全面解读。结合多项记录判断，选出最有用的一两条依据即可。'
      : '精简解读。只保留一条关键依据。'),
    comparison && '比较月份引用weekly，用具体月份。总量才用万小时，工作日变化可以解释总量，不能解释日均变化。不要把人均、总量和人数混写。8小时24分是统计分组，不是加班界线。',
    '不要虚构任务、负责人或日期，以任职标准、调配条件或培养目标说明建议适用范围。',
    sameMonth ? '培训与项目存在同月记录。不用特意提同月，严禁推断先后或应用关系。' : '',
    methods.length
      ? '以上案例全是虚构的。只借鉴推理过程和具体的写法，不能搬用标题、工作细节、数据或结论。下方用户消息的证据是唯一事实来源。从中挑出最有解释力的联系，写出适合这个对象的解读。直接说明特点和理由，判断条件用“如果”引出。从管理者视角，用姓名或岗位标明责任人。只描述已记录的操作。不得出现案例标签。'
      : '',
    advisoryPolicy,
    '最后通读一遍。不要写快照、记录里、某某段、覆盖广这类报表术语。建议只出现在关注里。删掉听不懂的术语、重复数字和没有依据的安排。总结一句，知悉一句也可以，关注没有待办就明确无需特别关注。',
  ].join('\n')
  const prompt =
    (reading ? readingSystem : system) +
    (reading && !methods.length && !t.audience ? narrative : '') +
    instruction +
    (specific ? '只分析选定的证据。忽略未纳入的卡片，不能推断其他记录为空。' : '') +
    '本次sources只能使用' +
    evidenceIds.join(',') +
    '。' +
    guard +
    (queries ? '分享比例的分母为全部在册。匿名分组只能引用顺序与统计数，不能猜测分类。对比不同单位时分别陈述。' : '')
  if (queries?.length && !reuse) send?.({ kind: 'chart', queries })
  const checkedNumbers = new Set(numbers(JSON.stringify(facts)))
  const summarize = async (correction: string) => {
    send?.({ kind: correction ? 'retry' : 'writing' })
    const draft = await call(
      prompt + correction + (pageRead?'严格遵守：建议写不具体就省去。advice要么以建议或可以考虑开头，要么精确填写“目前无需特别关注。”，不要在后面补充任何文字。':'') +
        (reading ? '请依次先写title、analysis、advice三个字符串，再写来源和其余字段。' :
          '在原有JSON中新增首字段basis，用一句纯中文向用户说明本题采用的统计口径或分析依据，不含数字、英文、姓名、内部指令和思维过程。接着依次写title、analysis、advice三个字符串，再写来源和其余字段。') +
        (statusFacts ? '人数与占比由程序在正文列出。标题、分析、建议各写一句简短中文，不再复述数字，建议只给一条。' : ''),
      { ...intent, 当前卡片: specific ? evidenceIds : focus, ...facts },
      checkedNumbers,
      evidenceIds,
    )
    const values = [draft?.title, draft?.analysis, draft?.advice]
    const sources: Key[] = draft?.sources
    if (
      values.some((s) => typeof s !== 'string' || !s.trim() || s.length > 1600 || /[<>]/.test(s)) ||
      !Array.isArray(sources) ||
      !sources.length ||
      sources.some((id) => !evidenceIds.includes(id))
    )
      throw Error('format')
    if (
      reading &&
      kind === 'org' &&
      selected.some((id) => id === 'coverage' || id === 'reviews') &&
      /(?:测评|资格|兼有|交集|双证|二者兼有)[^。\n]{0,28}(?:担任导师|负责带教|带教仅|作为导师|优先带教)/.test(
        values.join(' '),
      )
    )
      throw Error('format')
    if (comparison) for (const value of values) assertHoursBasis(value, comparison.总小时变化约)
    if (methods.some((method) => unsupportedClaim(method, values.join(' '), sameMonth))) throw Error('format')
    if (invalidHeadline(draft.title, selected)) throw Error('format')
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
    const cited = Object.fromEntries(sources.map((id: Key) => [id, facts.证据[id]]))
    const known = numbers(JSON.stringify({ ...facts, 证据: cited }))
    if (numbers(values.join(' ')).some((n) => !known.includes(n))) throw Error('numbers')
    if (
      queries?.some((q) => q.by === 'member') &&
      /(?:缺少|缺失|未提供|没有|不含|无)[^。，]{0,12}(?:数据|逐人|明细|中位数|名单|姓名|个人记录)|无法[^。，]{0,10}(?:计算|排名|排序|展示|绘制|比较|对比)/.test(
        values.join(' '),
      )
    )
      throw Error('format')
    if (reading) {
      assertAdvisory(draft.analysis)
      Object.assign(draft, normalizeReading(draft, !!t.audience))
      if (pageRead) assertBrief(draft, sources)
      assertAdvisory(draft.title)
      draft.advice = suggest(draft.advice, !!t.audience)
      checkAction(kind, t.audience, draft.advice)
      if (full) {
        assertAdvisory(draft.strength.text)
        draft.development.text = suggest(draft.development.text)
      }
    }
    return { draft, sources }
  }
  const { draft, sources } = await summarize('').catch((e: unknown) => {
    signal.throwIfAborted()
    if (reading && e instanceof OutputLimitError)
      return summarize(
        '上一次达到输出上限。直接返回完整 JSON，保留所有必填字段及引用。简洁回答。知悉保留关键依据。无须处理时只写“目前无需特别关注。”',
      )
    if ((!queries && !adviceOnly && !reading) || !(e instanceof Error) || !['format', 'numbers'].includes(e.message))
      throw e
    return summarize(
      reading
        ? (pageRead?'先概括经历、特长或变化。禁止把分工作为标题、要求查资料。必须紧扣当前维度，拿不准的安排直接省去。':'')+'上次未通过校验。总结、知悉、关注三项各一段。总结用一句短话，知悉只留最重要的事实，关注有具体安排才写，没有就写“目前无需特别关注。”保留当前视角。不要提问或查材料。只写有记录的事实，以管理者为读者，用姓名或岗位称呼员工，不预设其做过修改或作出决定，解释用“可能”，建议用“可以考虑”，避免定性和指令。只说有记录的项目角色，不能声称已掌握方法、已经主导或成果已经被采用。员工标题不得写时间或年限。组织标题不用多数、少数、大部分、普遍。不要按记录组合指定带教关系。仅用证据中的数值，不换算、不取整，完整填写所有字段和来源。'
        : '重新根据证据生成。仅使用定性观察和对应的行动建议，正文各字段不写阿拉伯数字，不换算时刻或差额。不要声称缺明细或无法排序。严格使用指定的英文来源键。',
    )
  })
  reportUsage()
  // A partial sentence can imply a verdict before the qualifying clause arrives.
  if (reading) send?.({kind:'text',title:human(draft.title),analysis:human(draft.analysis),advice:human(draft.advice)})
  return {
    ...(full
      ? {
          strength: { text: human(draft.strength.text), id: draft.strength.id },
          development: { text: human(draft.development.text), id: draft.development.id },
        }
      : {}),
    ...(t.panels ? {panels:panels.map(item=>item.data.图表)} : {}),
    ...visibleCopy(draft, true),
    sources: [...new Set(sources)],
    ...(queries ? { queries } : {}),
    cards: cards.map(({ id, mode }) => ({ id, mode })),
    skills,
    terms,
  }
}
