import { PortraitConversation, PortraitTurn } from './PortraitConversation'
import { appendTurn, chatReply, scopeHint, type Turn, type TurnInfo } from './portrait-chat'
import { ReadingBody } from './ReadingBody'
import { readingSections } from './reading-sections'
import { proofLines } from './reading'
import { linked, attention } from './leadership'
import { questions, peerSummary, titles } from './management'
import { ClassicBoard, Grades } from './ClassicBoard'
import { media, readAnswer, type Copy, type Progress } from './stream'
import { prompts, fields } from './dimensions'
import { QueryView } from './QueryView'
import { charts, validSpec, compute, specTitle, type Spec } from './explore'
import { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react'
import brand from './brand.png'
import { I } from './Charts'
import { ChatQuestions } from './ChatQuestions'
import { ProfileRibbon } from './ProfileRibbon'
import { EmployeeOverview } from './EmployeeOverview'
import { Stats } from './SourceCharts'
import {
  catalog,
  forKind,
  groups,
  restore,
  standard,
  styles,
  suggest,
  tabs,
  tags,
  type Key,
  type Mode,
  type Plan,
} from './studio'
import { localAlias } from './canvas'
import { ModelPicker, Generated, useDirectory } from './ModelPicker'
import type { Result } from './generation'
import { currentGrid, mode, modes, insight, sheet, peers, type Data } from './analysis'
import {
  kindOf,
  who,
  summary,
  metrics,
  read,
  describe,
  report,
  queryReport,
  download,
  exportChart,
  topic,
  type Saved,
} from './logic'
import { actions, areas, areaFacts, partFor, resolveCard, tableArea, type Action, type Area } from './regions'
import { Identity, Effort, Tree, useRoster } from './PortraitViews'
import { loadIntent, workload, type WorkView } from './portrait'
import { Tile } from './Tile'
import { snapshotAnswer } from './snapshot-answer'
import { Layered,type RegionExtras } from './Layered'
import { dimensionAnswer, dimensionQuestions, hasDimensionDemo } from './dimension-insights'
import { playDemo } from './demo-playback'
import { generationDelay } from './insight-generation'
import { Loading } from './Loading'
import { useSnapshots,type Scope } from './Scope'
import type { Panel } from './panel-source'
import { GroupBoard } from './GroupBoard'
import { InsightPage, useInsightChat, type InsightState } from './InsightPage'
import { hasCoverage, scopeAnswer, scopeRelease } from './scope-insights'
import { selectedExample, liveReading, exampleReading, recommendedQuestions } from './executive-reading'
import { PeopleLinks } from './LeaderBrief'
import { answerFor, assessment, monthlyProfile, period } from './reading-basis'

type Props = {
  insight: InsightState
  board: boolean
  plain: (value: boolean) => void
  openEmployee: (code: string) => void
  origin?: string
  x: Data
  back: () => void
  scope: Scope
  select: (s: Scope) => void
  refresh: () => void
  seed?: Plan
  rerun: (p: Plan) => void
  tab: number
  nav: (i: number) => void
}
export function Studio({
  insight: insightState,
  x: snapshot,
  board,
  plain,
  scope,
  select,
  back,
  refresh,
  tab,
  nav,
  seed,
  rerun,
  openEmployee,
  origin,
}: Props) {
  const readingId=board?undefined:selectedExample(snapshot)
  const x=useMemo(()=>monthlyProfile(snapshot,readingId),[snapshot,readingId])
  const kind = kindOf(x),
    emp = kind === 'person',
    name = who(x),
    list = tabs[kind],
    all = forKind(kind)
  const storage =
    'zx-hr-profile:plans:simulation:' + x.version + ':' + (x.scope ?? scope.path.join('.') + '-' + scope.tags.join('.'))
  const [boardPage, setBoardPage] = useState(0),
    [rail, show] = useState(false)
  const insightChat = useInsightChat(insightState.active)
  const canOpenChat = insightState.active ? !insightChat.panel && !insightChat.presenting : !rail
  const [plans, setPlans] = useState<Record<number, Plan>>(seed ? { [seed.tab]: seed } : {})
  const [history, remember] = useState<Plan[]>([])
  const methodStorage = 'zx-hr-profile:methods:simulation:v1:' + kind
  const [saved, shelve] = useState(() => [...read(storage, kind), ...read(methodStorage, kind).filter((s) => s.method)])
  const [menu, popup] = useState(''),
    [msg, notify] = useState('')
  const [filter, choose] = useState(scope.tags)
  const [active, focus] = useState<Key>()
  const [evidenceTab, showEvidenceTab] = useState<number>()
  const [draft, edit] = useState(''),
    [q, setQuestion] = useState(''),
    [response, setResponse] = useState<string[]>()
  const [conversationId, newConversation] = useState(0)
  const sequence = useRef(0)
  const [info, setInfo] = useState<TurnInfo>()
  function say(question: string) {
    setQuestion(question)
    setInfo(question ? { id: ++sequence.current, started: Date.now() } : undefined)
  }
  function answer(lines?: string[], interrupted = false) {
    setResponse(lines)
    if (!lines) return
    const ended = Date.now()
    setInfo(current => current && { ...current, ended, interrupted })
  }
  const [busy, waiting] = useState(false)
  const [mentionedSubject, mention] = useState('')
  const [reportType, write] = useState('')
  const cancel = useRef<AbortController>()
  const main = useRef<HTMLElement>(null),
    navigation = useRef<HTMLDivElement>(null),
    chat = useRef<HTMLDivElement>(null)
  // The host ribbon is outside the scrollport. The tabs inside it can wrap as chat opens.
  useLayoutEffect(() => {
    const view = main.current
    const tabs = navigation.current
    if (!emp || insightState.active || !view || !tabs) return
    const fitProfile = () => {
      const gap = Math.max(6, parseFloat(getComputedStyle(tabs).marginBottom))
      const top = tabs.offsetHeight + gap
      const room = view.clientHeight - top - parseFloat(getComputedStyle(view).paddingBottom)
      view.style.setProperty('--profile-top', top + 'px')
      view.style.setProperty('--profile-height', Math.max(0, room) + 'px')
    }
    const observer = new ResizeObserver(fitProfile)
    observer.observe(view)
    observer.observe(tabs, { box: 'border-box' })
    fitProfile()
    return () => {
      observer.disconnect()
      view.style.removeProperty('--profile-top')
      view.style.removeProperty('--profile-height')
    }
  }, [emp, insightState.active, board])
  const p = board ? standard(kind, tab) : (plans[tab] ?? standard(kind, tab))
  const subject=p.topic?undefined:readingId
  const profile=useMemo(()=>board||p.topic?undefined:subject?exampleReading(subject,false,x):hasCoverage(x)||(x.person&&!x.tags?.length&&(x as Data&{release?:string}).release===scopeRelease)?liveReading(x,name):undefined,[board,p.topic,subject,x,name])
  const dimensionDemo = !!profile || (!board && !p.topic && hasDimensionDemo(x,insightState.available,tab))
  const dataDate=subject?period:x.date
  const tools = actions(kind, tab)
  const showAreas = !board && (tab !== 0 || p.topic)
  const [links, link] = useState<Key[]>([])
  const {session}=useSnapshots()
  const [panels,setPanels]=useState<Panel[]>([])
  const [panelModes,setPanelModes]=useState<Record<string,Mode>>({})
  const retryPanels=useRef<Panel[]>([])
  const count=links.length+panels.length
  const togglePanel=(item:Panel)=>{
    if(panels.some(p=>p.ref===item.ref))setPanels(panels.filter(p=>p.ref!==item.ref))
    else if(count<5)setPanels([...panels,item])
    else notify('最多联动五张图表')
  }
  const changePanel=(ref:string,m:Mode)=>setPanelModes(prev=>({...prev,[ref]:m}))
  const zones = showAreas
    ? areas(kind, p)
        .map((z) =>
          !emp && scope.path.length === 2 && !p.topic ? { ...z, ids: z.ids.filter((id) => id !== 'compare') } : z,
        )
        .filter((z) => z.ids.length)
    : []
  const [selectedArea, setArea] = useState('')
  const area = zones.find((z) => z.name === selectedArea)
  const target = active ?? area?.ids[0] ?? p.order[0],
    def = catalog[target],
    choices = modes(target, p.part[target])
  const overview = tab === 0 || tab === list.length - 1
  const hours = !emp && tab === 4
  const home = tab === 0 && !p.topic && JSON.stringify(p) === JSON.stringify(standard(kind, 0))
  const structure = !emp && tab === 1 && !p.topic
  const department = !emp && scope.path.length === 2
  const inHours = hours && !p.topic
  const workTab = emp ? tab === 5 : hours
  const roster = useRoster(x, department && !insightState.active)
  const [workView, present] = useState<WorkView>('all')
  const load = workload(roster.list ?? [])
  const medianText = load.median == null ? '暂无有效周记录' : '周工时中位数 ' + Number(load.median.toFixed(2)) + ' 小时'
  const limit = '缺少任务预计工时和可用工时，无法判断工作饱和度。'
  const spanText =
    load.valid.length > 1
      ? '本周记录相差 ' + Number((load.valid[0].hours! - load.valid.at(-1)!.hours!).toFixed(2)) + ' 小时。'
      : ''
  const loadNote = spanText + '请结合排班和休假核查，仅有一个完整周。'
  const summaryText =
    home && !emp
      ? [
          name + '在册 ' + x.count + ' 人，在岗率 ' + (((x.status.在岗 ?? 0) * 100) / x.count).toFixed(1) + '%',
          '出差 ' +
            (x.status.出差 ?? 0) +
            ' 人，休假 ' +
            (x.status.休假 ?? 0) +
            ' 人。未来三年预计退休 ' +
            (x.retire ?? '—') +
            ' 人。',
        ]
      : home && x.person
        ? [
            name + ' · ' + (x.person.基本信息.登记岗位 ?? '岗位未登记'),
            '历任 ' +
              (x.person.关键历练.内部主任职不同岗位名称数 ?? '—') +
              ' 个主职岗位，登记专业资格 ' +
              (x.person.能力素质.资格登记条数 ?? '—') +
              ' 条。最近完整周工时 ' +
              (x.person.工作投入.完整周合计小时 ?? '—') +
              ' 小时。',
          ]
        : structure
          ? [
              name + ' · ' + x.count + ' 人',
              department
                ? '按姓名或岗位查找员工，查看履历、成果与工作投入。'
                : '按在册人数查看组织分布。点击名称进入画像，展开下级查看部门。',
            ]
          : inHours && department && roster.list
            ? [medianText + '，' + load.high.length + ' 人高于中位数，' + load.low.length + ' 人低于中位数', loadNote]
            : summary(x, p)
  function selectOrganization(path: number[]) {
    if (insightState.active) insightState.setTopic('全景')
    select({ ...scope, path })
  }
  function enterProfile(path: number[]) {
    insightState.setTopic('全景')
    insightState.setInsights(true)
    enter(path)
  }
  function enter(path: number[]) {
    if (path.join() === x.path.join()) return goto(0)
    nav(0)
    select({ ...scope, path })
  }
  function workQuestion(text: string, action: ReturnType<typeof loadIntent>) {
    clear()
    if (!department) {
      nav(1)
      feedback(text, ['请先从组织架构选择部门，查看该部门的人员工时。', limit])
      return
    }
    if (plans[4]?.topic) update(standard(kind, 4))
    else nav(4)
    present(!action || action === 'capacity' ? 'all' : action)
    feedback(text, [
      action === 'capacity'
        ? limit
        : action === 'heat'
          ? '已切换到 12 月 7 日至 11 日的日班记录。'
          : action === 'high'
            ? '已筛选周工时高于中位数的员工。'
            : action === 'low'
              ? '已筛选周工时低于中位数的员工。'
              : '已按周工时从长到短展示。',
      roster.list
        ? medianText + '，共 ' + load.valid.length + ' 人有完整周记录。排班、休假和任务安排都会影响工时。'
        : '统计当前部门和所选人员有记录的完整周。',
    ])
  }
  const groupText = scope.tags.map((i) => tags[i]).join(' ∩ ')
  const analysis = report(x, p, reportType === '员工面谈提纲')
  const a = x.path[0]
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        popup('')
        write('')
      }
    }
    document.addEventListener('keydown', esc)
    return () => {
      cancel.current?.abort()
      document.removeEventListener('keydown', esc)
    }
  }, [])
  const [turns, rememberTurns] = useState<Turn[]>([])
  const following = useRef(true)
  const retrying = useRef(false)
  const [detached, detach] = useState(false)
  const last = useRef<string[]>()
  useEffect(() => {
    if (!q || !response || last.current === response) return
    last.current = response
    const retry = retrying.current
    retrying.current = false
    rememberTurns(rows => appendTurn(rows, { question: q, lines: response, info }, retry))
  }, [q, response, info])
  const priorTurns = q && response && turns.at(-1)?.lines === response ? turns.slice(0, -1) : turns
  function followLatest() {
    following.current = true
    detach(false)
    const el = chat.current
    if (el) el.scrollTop = el.scrollHeight
  }
  useLayoutEffect(() => {
    followLatest()
    const el = chat.current
    if (!el) return
    const resize = new ResizeObserver(() => {
      if (following.current) el.scrollTop = el.scrollHeight
    })
    resize.observe(el)
    if (el.firstElementChild) resize.observe(el.firstElementChild)
    return () => resize.disconnect()
  }, [rail, board, insightState.active, conversationId])
  const chatModels = useDirectory(true)
  const { selected, choices: directory } = chatModels
  const [generated, renderResult] = useState<Result>()
  const [localTurn, setLocalTurn] = useState(false)
  const [failed, setFailed] = useState(false)
  const [applied, applyDone] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [liveCopy, streamCopy] = useState<Copy>()
  const [stage, setStage] = useState('正在读取本地数据')
  const [liveCharts, setLiveCharts] = useState<Spec[]>([])
  useLayoutEffect(() => {
    if (following.current && chat.current) chat.current.scrollTop = chat.current.scrollHeight
  }, [liveCopy, info?.reasoning, turns, busy, q, response, rail])
  function updateStream(event: Progress) {
    if (event.kind === 'thinking') {
      setInfo(current => current && { ...current, reasoning: (current.reasoning ?? '') + event.delta })
      return
    }
    if (event.kind === 'attempts') {
      setInfo(current => current && { ...current, attempts: event.attempts })
      return
    }
    if (event.kind === 'usage') {
      setInfo(current => current && { ...current, usage: event.usage })
      return
    }
    if (event.kind === 'text') {
      streamCopy(event)
      return
    }
    if (event.kind === 'chart') {
      setLiveCharts(event.queries)
      return
    }
    if (event.kind === 'retry') {
      streamCopy(undefined)
      setInfo(current => current && { id: current.id, started: current.started, modelTurn: current.modelTurn })
    }
    setStage(
      {
        lookup: '正在读取本地数据',
        planning: '正在选择指标和图表',
        writing: '正在生成解读',
        retry: '正在重新生成回答',
      }[event.kind],
    )
  }
  useEffect(() => {
    if (!busy) return
    const started = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [busy, q])
  useEffect(() => {
    clear()
  }, [selected?.provider, selected?.model])
  const [pickedQuery, pickQuery] = useState(0)
  const [proof, showProof] = useState<Key>()
  const [comparison, showComparison] = useState(false)
  const summariesByArea = useRef(new Map<string, Result>())
  const areaKey = (zone: string) =>
    JSON.stringify([
      storage,
      x.revision,session.full,session.hr,
      x.date,
      selected?.provider,
      selected?.model,
      tab,
      zone,
      zone==='同级组织比较' ? [p.peerMetric,mode(p,'compare')] : null,
      zones.find((z) => z.name === zone)?.ids.map((id) => [id, p.part[id] ?? 0]),
    ])
  useEffect(() => {
    if (!seed || !selected || board || seed.tab !== tab) return
    const timer = setTimeout(
      () => void generate(seed.queries?.length ? '重新解读专题' : 'AI 总结', seed.order, seed.queries ?? []),
      450,
    )
    return () => clearTimeout(timer)
  }, [seed])
  const narrative = generated
    ? [
        ...(generated.skills.length
          ? readingSections(generated).map(([key, value]) => key + '　' + value)
          : [generated.title, generated.analysis, generated.advice]),
        '依据 · ' + (generated.panels??generated.sources.map((k) => catalog[k].title)).join('、') + ' · ' + x.date,
      ]
    : analysis
  const explaining =
    q === '解读当前图表' || q === '重新解读专题' || /^AI (?:总结|归纳|建议|分析|对比|报告)$/.test(q) || !!reportType
  const previews = applied || explaining ? [] : (generated?.queries ?? [])
  const bound = p.queries ?? []
  const current = previews.length ? previews : bound
  const selectedQuery = current[pickedQuery] ?? current[0]
  const reportSpecs = reportType && generated?.queries?.length ? generated.queries : [...previews, ...bound]
  const draftReport = [
    name + ' · ' + (reportType || '画像分析') + ' · ' + x.date,
    ...narrative,
    ...queryReport(x, reportSpecs, roster.list),
  ]
  const querySource = (spec: Spec) =>
    spec.by === 'field'
      ? fields[spec.metric].id
      : emp
        ? 'duty'
        : spec.by === 'member'
          ? 'weekly'
          : spec.by === 'peer'
            ? 'compare'
            : spec.metric === 'start' || spec.metric === 'end'
              ? spec.metric
              : 'hours'
  function evidenceFor(id: Key) {
    showProof(proof === id ? undefined : id)
  }
  function drawQueries(items: Spec[], preview: boolean, ids?: Key[]) {
    const cards = items.map((spec, i) => {
      const id = querySource(spec)
      if (ids ? !ids.includes(id) : !preview && showAreas && p.order.includes(id) && !p.topic) return null
      return (
        <QueryView
          key={i}
          spec={spec}
          x={x}
          preview={preview}
          computing={busy && items === liveCharts}
          members={roster.list}
          selected={current === items && pickedQuery === i}
          onFocus={() => {
            if (current === items) pickQuery(i)
          }}
          onRead={() => {
            if (preview) return evidenceFor(id)
            if (selected) void generate('解读当前图表', [id], [spec])
            else notify('当前使用本地数据分析')
          }}
          change={(v) => changeQuery(i, preview, v)}
          remove={() => changeQuery(i, preview)}
        />
      )
    })
    return cards.some(Boolean) ? <div className={'qx-results' + (p.single ? ' single' : '')}>{cards}</div> : null
  }
  function changeQuery(i: number, preview: boolean, v?: Spec) {
    const items = [...(preview ? previews : bound)]
    if (v) items[i] = v
    else items.splice(i, 1)
    if (preview && generated) {
      if (items.length && v && v.chart !== previews[i].chart) renderResult({ ...generated, queries: items })
      else if (items.length) void generate('重新组织图表', items.map(querySource), items)
      else clear()
    } else {
      clear()
      update({ ...p, queries: items })
    }
  }
  function usePlan(result: Result, mode: 'add' | 'local' | 'topic' = 'add') {
    const source = result.queries?.map(querySource) ?? result.cards.map((c) => c.id)
    const distinct = [...new Set(source)]
    const cross = distinct.some((id) => catalog[id].tab !== tab) && !overview
    if (mode === 'local' && distinct.some((id) => !p.order.includes(id)))
      return notify('当前区域不含该指标，请选择追加或专题')
    if (result.queries?.length) {
      const retained =
        mode === 'topic' ? [] : mode === 'local' ? bound.filter((s) => !distinct.includes(querySource(s))) : bound
      if (retained.length + result.queries.length > 6) return notify('已达到六张分析图，请先移除不需要的图')
      try {
        for (const spec of result.queries) compute(x, spec, roster.list)
      } catch {
        return notify('当前范围的有效记录不足，无法应用')
      }
      const queries = [...result.queries, ...retained]
      if (mode === 'topic') update({ ...standard(kind, tab), order: distinct, topic: true, queries })
      else update({ ...p, topic: p.topic || cross, queries })
      showComparison(false)
      pickQuery(0)
      if (mode === 'local')
        requestAnimationFrame(() =>
          main.current?.querySelector('[data-source="' + distinct[0] + '"]')?.scrollIntoView({ block: 'nearest' }),
        )
      applyDone(true)
      return
    }
    const next: Plan =
      mode === 'local' ? { ...p, mode: { ...p.mode } } : { ...standard(kind, tab), topic: true, order: distinct }
    showComparison(false)
    for (const c of result.cards) {
      if (c.mode === 'ring' && currentGrid(x, c.id, next).rows.reduce((s, r) => s + Number(r[1]), 0) !== x.count)
        return notify('分类不完整，请改用表格')
      next.mode[c.id] = c.mode
    }
    update(next)
    applyDone(true)
    focus(undefined)
    setArea('')
    main.current?.scrollTo(0, 0)
  }
  const retryFocus = useRef<Key[]>([])
  const retryPrior = useRef<Spec[]>([])
  async function generate(
    text: string,
    ids = active ? [active] : (area?.ids ?? generated?.sources ?? p.order),
    prior = current,
    targets:Panel[]=[],
    retry = false,
  ) {
    if (dimensionDemo) return askDimension(text)
    setLocalTurn(false)
    retrying.current = retry
    followLatest()
    retryPanels.current=targets
    retryPrior.current = prior
    retryFocus.current = ids
    stop()
    show(true)
    say(text)
    focus(undefined)
    answer(undefined)
    if (
      !targets.length && !text.startsWith('调整当前图表 · ') &&
      !zones.some((z) => text === z.name + ' · 解读' || text === z.name + ' · 建议')
    )
      main.current?.scrollTo(0, 0)
    if (!selected) {
      if (!directory?.length) return playLocal(['当前问题暂无预设解读，可展开“推荐问题”继续提问。'])
      answer(['请在输入框下方选择模型'])
      return
    }
    const c = new AbortController()
    cancel.current = c
    setInfo(current => current && { ...current, modelTurn: true })
    setSeconds(0)
    waiting(true)
    try {
      const r = await fetch('api/zx-hr-profile/v1', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: media },
        signal: c.signal,
        body: JSON.stringify({
          op: 'generate',
          provider: selected.provider,
          model: selected.model,
          scope: emp ? { employee: scope.employee } : scope,
          tab,
          focus: ids,
          ...(targets.length?{panels:targets.map(v=>v.ref),revision:x.revision,
            audience:(session.hr?'hr':'leader')+(session.full?'-full':'-brief')} : {}),
          question: !targets.length && ids.includes('compare') && mode(p,'compare')==='bar' && p.peerMetric ? (text+' · 重点看'+titles[p.peerMetric]).slice(0,240) : text,
          ...(prior.length ? { prior } : {}),
        }),
      })
      const v =
        r.ok && r.headers.get('content-type')?.includes(media)
          ? await readAnswer(r, (event) => {
              if (!c.signal.aborted) updateStream(event)
            })
          : await r.json()
      if (c.signal.aborted) return
      if (!r.ok || v?.error) {
        const messages: Record<string, string> = {
          source: '本地人力数据文件暂不可用，请稍后重试',
          model: '当前模型不可用，请刷新模型目录',
          plan: '模型选择了不可用的图表',
          skill: '解读技能缺失或版本不匹配，请检查人力画像插件后重试',
          format: '模型返回的分析或引用不完整',
          insufficient: '当前范围没有足够的可比记录，请调整指标或分组',
          numbers: '模型回答中的部分数字缺少数据支持',
          incomplete: '模型提前停止',
          scope: '数据范围发生变化，请刷新画像',
        }
        if (v?.error === 'terms' || v?.error === 'insufficient') {
          answer([v.error === 'terms' ? scopeHint : messages.insufficient])
          return
        }
        setFailed(true)
        setInfo(current => current && { ...current, failed: true })
        answer([
          messages[v?.error] ?? (r.status === 429 ? '分析请求较多，请稍后重试' : '生成失败，请检查本地数据文件'),
          '已保留当前画布。',
        ])
        return
      }
      const result: Result = v
      if(targets.length && text.startsWith('调整当前图表 · ')){
        const mode=result.cards[0]?.mode
        if(mode)changePanel(targets[0].ref,mode)
        answer([result.title,result.analysis])
        return
      }
      const zone = zones.find((z) => text === z.name + ' · 解读' || text === z.name + ' · 建议')
      if (zone && (targets.length||result.sources.every((id) => zone.ids.includes(id))))
        summariesByArea.current.set(areaKey(zone.name), result)
      if (zone)
        requestAnimationFrame(() =>
          main.current?.querySelector('[data-area="' + zone.name + '"] .ot-note')?.scrollIntoView({ block: 'nearest' }),
        )
      if (text.startsWith('调整当前图表 · ') && ids.length === 1) {
        const id = ids[0],
          choice = result.cards[0]
        if (choice?.id !== id || result.cards.length !== 1 || !modes(id, p.part[id]).includes(choice.mode)) {
          answer(['当前图表不支持该展示方式', '保留原图，可从卡片上切换其他形式。'])
          return
        }
        if (choice.mode === 'ring' && currentGrid(x, id, p).rows.reduce((s, r) => s + Number(r[1]), 0) !== x.count) {
          answer(['分类未覆盖全部在册人员，已保留原图。'])
          return
        }
        update({ ...p, mode: { ...p.mode, [id]: choice.mode } })
        focus(id)
        applyDone(true)
        requestAnimationFrame(() =>
          main.current?.querySelector('[data-card="' + id + '"]')?.scrollIntoView({ block: 'nearest' }),
        )
      } else if (!zone) renderResult(result)
      answer(result.skills.length
        ? readingSections(result).map(([key, value]) => key + '　' + value)
        : [result.title, [result.analysis, result.advice].filter(Boolean).join('\n\n')])
      if (text !== 'AI 面谈建议' && /面谈|汇报|报告/.test(text) && !text.includes('研究报告'))
        write(/面谈/.test(text) ? '员工面谈提纲' : '分析报告')
    } catch {
      if (!c.signal.aborted) {
        setFailed(true)
        setInfo(current => current && { ...current, failed: true })
        answer(['未能连接画像服务', '请检查客户端连接后重试。'])
      }
    } finally {
      if (!c.signal.aborted) {
        waiting(false)
        streamCopy(undefined)
        setLiveCharts([])
      }
    }
  }
  function askDimension(question: string) {
    stop()
    followLatest()
    show(true)
    retrying.current = false
    setLocalTurn(true)
    say(question)
    answer(undefined)
    const reply=scopeAnswer(profile,question)
    if(reply)return playLocal([reply])
    if(subject){
      const reading=exampleReading(subject,false,x)
      playLocal(answerFor(reading,overview?0:tab-1,question))
    }else playLocal(dimensionAnswer(x, tab, question))
  }
  function playLocal(lines: string[]) {
    const task = new AbortController()
    cancel.current = task
    setLocalTurn(true)
    setInfo(turn => turn && { ...turn, modelTurn: true,
      reasoning: '本期依据 · ' + dataDate + '。' })
    waiting(true)
    const cancelPlayback = playDemo(lines.join('\n\n'), generationDelay.question,
      title => streamCopy({ title, analysis: '', advice: '' }), () => {
        cancel.current = undefined
        streamCopy(undefined)
        answer(lines)
        waiting(false)
      })
    task.signal.addEventListener('abort', cancelPlayback, { once: true })
  }
  function stop() {
    setStage('正在读取本地数据')
    streamCopy(undefined)
    setLiveCharts([])
    cancel.current?.abort()
    waiting(false)
    renderResult(undefined)
    setFailed(false)
    applyDone(false)
    popup('')
    notify('')
    write('')
    setArea('')
    showComparison(false)
    showProof(undefined)
    pickQuery(0)
  }
  function clear() {
    stop()
    say('')
    answer(undefined)
    focus(undefined)
    mention('')
  }
  function goto(t: number, showEvidence = false) {
    clear()
    showEvidenceTab(showEvidence ? t : undefined)
    if (!board) insightState.setInsights(false)
    popup('')
    if (t !== tab) present('all')
    nav(t)
    main.current?.scrollTo(0, 0)
  }
  function toggle(s: string) {
    popup(menu === s ? '' : s)
  }
  function update(next: Plan, keep = true) {
    if (keep) remember((h) => [p, ...h].slice(0, 30))
    setPlans((old) => ({ ...old, [next.tab]: next }))
    nav(next.tab)
  }
  function feedback(question: string, lines: string[], id?: Key) {
    retrying.current = false
    followLatest()
    setLocalTurn(false)
    focus(id)
    say(question)
    if (!directory?.length) {
      cancel.current?.abort()
      answer(undefined)
      playLocal(lines)
    } else answer(lines)
    show(true)
    requestAnimationFrame(() => {
      following.current = true
      if (id) main.current?.querySelector('[data-card="' + id + '"]')?.scrollIntoView({ block: 'nearest' })
      else main.current?.scrollTo(0, 0)
    })
  }
  function replace(next: Plan, title: string) {
    clear()
    update(next)
    feedback(title, summary(x, next))
  }
  function undo() {
    if (!history.length) return
    const prev = history[0]
    remember(history.slice(1))
    clear()
    update(prev, false)
    notify('已撤销上一步')
  }
  function reset() {
    present('all')
    replace(standard(kind, tab), '恢复默认画像')
  }
  function save(items: Saved[]) {
    try {
      const methods = items.filter((v) => v.method).slice(0, 24)
      const topics = items.filter((v) => !v.method).slice(0, 24)
      localStorage.setItem(methodStorage, JSON.stringify(methods))
      localStorage.setItem(storage, JSON.stringify(topics))
      shelve([...methods, ...topics])
      return true
    } catch {
      notify('本机无法保存，请检查存储空间')
      return false
    }
  }
  function record(method = false) {
    const items = [{ plan: p, date: Date.now(), method, star: method }, ...saved]
    if (previews.length) return notify('请先将分析结果应用到画布')
    if (save(items)) {
      popup('')
      notify(method ? '已保存分析方法' : '已保存到我的专题')
    }
  }
  function replay(v: Saved) {
    const checked = restore(v.plan, kind)
    if (!checked) return
    if (v.method) {
      if (checked.queries?.some((s) => (s.by === 'member' && !department) || (s.by === 'peer' && department)))
        return notify('此分析方法需要不同层级的组织')
      clear()
      return rerun(checked)
    }
    replace(checked, '打开已保存画像')
  }
  function route(
    id: Key,
    question: string,
    op?: Mode,
    opts: { part?: number; append?: boolean; sort?: boolean; selected?: string; ai?: boolean } = {},
  ) {
    stop()
    const d = catalog[id]
    let next = p
    if (!p.order.includes(id) || (tab === 0 && !opts.selected && !opts.append && (home || !op))) {
      const t = opts.append || p.topic ? tab : d.tab
      next = plans[t] ?? standard(kind, t)
      if (!next.order.includes(id)) next = { ...next, order: next.order.concat(id) }
    }
    const preserve =
      (!!op && question.includes(d.title) && id === active) ||
      question.startsWith(d.title + ' ·') ||
      question.startsWith('解读' + d.title) ||
      !!opts.selected
    const part = opts.part ?? (preserve ? undefined : partFor(id, question)) ?? next.part[id] ?? 0
    const valid = modes(id, part)
    if (op && !valid.includes(op)) {
      notify(d.title + '不支持这种展示，可查看' + valid.map((m) => styles[m]).join('、'))
      return
    }
    if (opts.sort && !valid.includes('bar')) {
      notify('当前记录请按原口径查看')
      return
    }
    const keep = next.part[id] === part || (!next.part[id] && !part)
    const current = op ?? (keep ? mode(next, id) : valid[0])
    next = {
      ...next,
      part: { ...next.part, [id]: part },
      mode: { ...next.mode, [id]: current },
      sort: opts.sort ? [...new Set([...next.sort, id])] : next.sort,
    }
    if (op === 'ring') {
      const rows = currentGrid(x, id, next).rows
      if (rows.reduce((s, r) => s + Number(r[1]), 0) !== x.count) {
        notify('分类不完整，请查看明细')
        return
      }
    }
    const context =
      active === id &&
      keep &&
      mentionedSubject &&
      (/^(换成|再换|切回|把这张|这张|按人数|占比呢)/.test(question) || (op && question.startsWith(d.title + ' ·')))
        ? mentionedSubject
        : question
    mention(context)
    const info = insight(x, id, next, context)
    const value = opts.selected ? [opts.selected, d.basis] : info
    update(next, JSON.stringify(p) !== JSON.stringify(next))
    if (
      opts.selected ||
      question.startsWith(d.title + ' ·') ||
      (question.startsWith('查看') && opts.part !== undefined)
    ) {
      focus(id)
      say('')
      answer(undefined)
      if (opts.selected) notify(opts.selected)
      return
    }
    feedback(question, value, id)
  }
  function compareMetric(i:number) {
    clear()
    update({...p,peerMetric:i,order:['compare',...p.order.filter(id=>id!=='compare')],mode:{...p.mode,compare:'bar'}})
    main.current?.scrollTo(0,0)
  }
  function chart(id: Key, m: Mode) {
    route(id, catalog[id].title + ' · ' + styles[m], m)
  }
  function modify(action: string, id = target) {
    if (!p.order.includes(id)) return notify('当前画布没有这张图表')
    if (action === '移除' && p.order.length === 1) {
      notify('至少保留一张图表')
      return
    }
    const order = p.order.filter((k) => k !== id)
    if (action === '置顶') order.unshift(id)
    clear()
    update({ ...p, order })
    main.current?.scrollTo(0, 0)
  }
  function compare(question: string) {
    const next = topic(x, p, target)
    replace(next, question)
  }
  function analyseArea(area: Area, op: '解读' | '明细' | '建议' | '依据' = '解读', targets:Panel[]=[]) {
    clear()
    if (op === '解读' || op === '建议') {
      if (op === '解读' && summariesByArea.current.has(areaKey(area.name))) {
        setArea(area.name)
        main.current?.querySelector('[data-area="' + area.name + '"] .ot-note')?.scrollIntoView({ block: 'nearest' })
        return
      }
      void generate(area.name + ' · ' + op, area.ids, [],targets)
      if (selected) setArea(area.name)
      return
    }
    const next = op === '明细' ? tableArea(p, area) : p
    if (op === '明细' && area.ids.some((id) => mode(p, id) !== 'table')) update(next)
    const facts = areaFacts(x, next, area)
    setArea(area.name)
    notify(op === '明细' ? '已将本区切换为表格。其他区域保持原样。' : facts.basis)
    requestAnimationFrame(() =>
      main.current?.querySelector('[data-area="' + area.name + '"]')?.scrollIntoView({ block: 'start' }),
    )
  }
  function clocks(text: string) {
    const base = tab === 4 || p.topic ? p : (plans[4] ?? standard(kind, 4))
    const next: Plan = {
      ...base,
      order: [...new Set<Key>([...base.order, 'start', 'end'])],
      mode: { ...base.mode, start: 'line', end: 'line' },
    }
    clear()
    update(next)
    feedback(
      text,
      [insight(x, 'start', next, '上班最早')[0], insight(x, 'end', next, '下班最晚')[0] + '。按有效打卡日比较。'],
      'start',
    )
  }
  function runAction(a: Action) {
    if (selected && workTab) {
      const prompt =
        a.id === 'compare'
          ? '按下属组织比较人均周工时与中位数之差，按降序画条形图'
          : a.id === 'start'
            ? '按星期分别对比上班和下班时间，用热力图'
            : a.id === 'hours'
              ? '每日工时较前一个记录日的变化，用折线图'
              : a.id === 'duty'
                ? a.part === 3
                  ? '按日显示下班时间变化，用折线图'
                  : '按星期看平均工时，用热力图'
                : '分析出差与休假'
      return void generate(prompt, [a.id])
    }
    if (selected) return void generate(a.label + ' · ' + catalog[a.id].title, [a.id])
    if (a.id === 'start') clocks(a.label)
    else route(a.id, a.label, a.mode, { part: a.part })
  }
  function workSources(): Key[] {
    return emp
      ? ['duty', 'trip']
      : department
        ? ['weekly', 'hours', 'start', 'end', 'travel']
        : ['weekly', 'hours', 'start', 'end', 'compare']
  }
  function toolAction(t: string) {
    stop()
    if (t === 'AI 总结') return void generate(t, workTab ? workSources() : p.order)
    if (t === 'AI 建议' && home && !emp && !active && !generated)
      return void generate(t, ['status', 'rotation', 'retirement', 'coverage', 'weekly'])
    if (t === 'AI 建议' && area && !active) return analyseArea(area, '建议')
    if (t === 'AI 建议' && workTab && !active && !generated) return void generate(t, workSources())
    return void generate(t)
  }
  async function ask(value = draft) {
    const text = value.trim().replace(/\s+/g, '')
    if (!text || busy) return
    if (value === draft) edit('')
    if(subject||profile?.rotation&&/轮岗|轮入|轮出|交流到岗|原岗接手/.test(text)||profile?.review&&/360|分角色反馈/.test(text))return askDimension(value.trim())
    if (x.model === '1.3') {
      const unavailable = [
        [/能力素质|360|分角色反馈/, '能力素质'],
        [/计划轮岗|轮岗计划|待轮岗/, '轮岗计划'],
        [/预计退休|退休日期|退休人数/, '预计退休日期'],
        [/编制|空编|缺编/, '核定编制'],
        [/签报|研究文稿/, '签报和研究文稿分类'],
      ] as const
      const missing = unavailable.find(([pattern]) => pattern.test(text))
      if (missing) {
        clear()
        return feedback(value.trim(), [missing[1] + '未登记，无法按当前数据回答。'])
      }
    }
    if (dimensionDemo) return askDimension(value.trim())
    const localReply = chatReply(text, selected, !!directory)
    if (localReply) {
      // Conversation controls must not replace the analysis, selection, or preview on the canvas.
      followLatest()
      retrying.current = false
      setFailed(false)
      setLocalTurn(true)
      say(value.trim())
      if (directory?.length) answer(localReply)
      else {
        answer(undefined)
        playLocal(localReply)
      }
      return
    }
    if (!directory?.length && !emp && /人员状态|在岗人数|在岗占比|在岗率/.test(text)) {
      clear()
      const count = x.status.在岗 ?? 0
      const rate = x.count ? '，在岗率 ' + (count * 100 / x.count).toFixed(1) + '%' : ''
      return feedback(value.trim(), ['当前组织在册 ' + x.count + ' 人，在岗 ' + count + ' 人' + rate + '。',
        ...Object.entries(x.status).filter(([status]) => status !== '在岗').map(([status, n]) => status + ' ' + n + ' 人')])
    }
    const cachedAnswer = snapshotAnswer(x,text)
    if (cachedAnswer) {
      clear()
      return feedback(text,cachedAnswer)
    }
    if(generated?.panels && /^(这张图|这些图|刚才|结合上|据此|继续|那|如何|怎么|为什么|再|建议|换成|改成|请再)/.test(text)){
      const targets=retryPanels.current
      const change=targets.length===1&&/换成|改成|切换到/.test(text)
      return generate(change?'调整当前图表 · '+text:text,change?[]:retryFocus.current,[],targets)
    }
    const series = previews.length ? previews : bound
    const swap = text.match(
      /^(?:(?:把)?(?:这张图|上图|刚才的图))?(?:再)?(?:换成|改成|切换到|改为)(条形图|柱状图|热力图|折线图|表格)[。！]?$/,
    )
    if (series.length && !active && !area && swap) {
      const chart = (Object.keys(charts) as Spec['chart'][]).find((k) => charts[k] === swap[1]) ?? 'bar'
      const spec = { ...selectedQuery, chart }
      if (!validSpec(spec) || (chart === 'line' && spec.limit === 1))
        return notify('折线图需要按时间顺序排列的多个数据点')
      changeQuery(series.indexOf(selectedQuery), !!previews.length, spec)
      return notify('已切换为' + charts[chart] + '，统计范围保持不变')
    }
    const prior = selectedQuery && /这张|该图|这个|上图|刚才|按同样/.test(text) ? [selectedQuery] : series
    if (series.length && /^(?:按数值|按人数|按结果)?(降序|升序)(?:排列|排序)?$/.test(text)) {
      const next = { ...selectedQuery, order: text.includes('降序') ? 'desc' : 'asc' } as Spec
      if (!validSpec(next)) return notify('折线图需保留时间顺序，请先更换图形')
      return changeQuery(series.indexOf(selectedQuery), !!previews.length, next)
    }
    if (previews.length && text === '应用到画布' && generated) return usePlan(generated)
    if (previews.length && /^(保存|收藏)/.test(text)) return notify('请先将分析结果应用到画布')
    if (!directory) {
      edit(text)
      return notify('正在读取分析设置，请稍后发送')
    }
    if (/薪酬|工资|去年|上个月|上周|明年.*工时|任免|淘汰|名单|辞退|删除全部|不要|取消/.test(text))
      return notify('当前数据与操作范围不支持此请求')
    if (/建议|怎么安排|如何安排|怎么办|面谈|培养|排班|交接/.test(text)) return generate(value.trim(), undefined, prior)
    if (!emp && /组织架构|组织图|部门成员/.test(text)) return goto(1)
    if (inHours && !department && !p.topic && /对比|比较|哪些|哪个|按.*排序/.test(text) &&
        !/结合|综合|联动|差异原因|热图|热力|表格|上月|近|季度|本月|本周|去年|上周|为何|为什么/.test(text)) {
      if (/出差/.test(text) && !/工时|在岗|休假/.test(text)) return compareMetric(/人均/.test(text)?4:1)
      if (/在岗率|在岗覆盖/.test(text) && !/工时|休假/.test(text)) return compareMetric(2)
      if (/人均休假/.test(text) && !/工时|在岗/.test(text)) return compareMetric(3)
    }
    const localCommand =
      /^(撤销|恢复默认|还原画布|保存|收藏|删除|移除|置顶|筛选|单列布局|双列布局|改成单列|换成|改成|切换到|把.*(?:换成|改成)|按人员看|查看.*明细|增加|追加|再加|添加|保留)/.test(
        text,
      ) || list.includes(text)
    if (selected && /^(AI)?(生成)?(领导汇报材料|汇报材料|分析报告|报告|员工面谈提纲|面谈提纲)$/.test(text))
      return generate(text.includes('面谈') ? '员工面谈提纲' : 'AI 报告', undefined, prior)
    if (selected && (!localCommand || /^(增加|追加|再加|添加|保留)/.test(text)))
      return generate(value.trim(), undefined, prior)

    const intent = loadIntent(text)
    if (!emp && intent) return workQuestion(text, intent)
    if (!emp && department && inHours && !active && /^(换成|改成|切换到)(日班|人员)?热力图/.test(text))
      return workQuestion(text, 'heat')
    const named = zones.find((z) => text.includes(z.name))
    if (showAreas && ((named && /^(总结|解读|分析|核查)|区域/.test(text)) || /本区|这个区域|该区域/.test(text))) {
      const z = named ?? area ?? zones.find((z) => active && z.ids.includes(active))
      if (!z) return notify('请先选择一个分析区域')
      return analyseArea(
        z,
        /明细|表格/.test(text) ? '明细' : /建议|核查/.test(text) ? '建议' : /依据|口径/.test(text) ? '依据' : '解读',
      )
    }
    const direct = tools.find((a) => text === a.label.replace(' ', '') || text === a.label.slice(3))
    if (direct) return runAction(direct)
    const dim = list.findIndex((t) => t === text)
    if (dim >= 0) return goto(dim)
    if (/^(总结|概括|归纳)(当前|这个|本)?(页面|画像|维度|画布)$/.test(text) || text === 'AI总结')
      return toolAction('AI 总结')
    if (/^(查看|汇总)?(研究报告|研究文稿)/.test(text)) return route(emp ? 'results' : 'outputs', text)
    if (/^(撤销|撤销上一步|撤销操作)$/.test(text)) return undo()
    if (/恢复默认|还原画布/.test(text)) return reset()
    if (/保存|收藏/.test(text)) return record(/方法|收藏/.test(text))
    if (/面谈/.test(text) && emp) return toolAction('员工面谈提纲')
    if (/报告|汇报/.test(text) && !text.includes('研究报告')) return toolAction('AI 报告')
    if (/单列布局|改成单列|双列布局|两列布局/.test(text)) return update({ ...p, single: /单列/.test(text) })
    if (/(结合|关联分析|交叉分析|跨维度|综合分析)/.test(text)) {
      if (!emp && /工时|差旅|出差/.test(text)) {
        if (/交付组|运行组/.test(text) && !peers(x).some((g) => g.label && text.includes(g.label)))
          return notify('当前组织中没有这个团队，请先选择组织。')
        return replace(topic(x, p, 'compare'), text)
      }
      return compare(text)
    }
    if (!emp && /同时|交集|筛选/.test(text)) {
      const wanted = tags
        .map((tag, i) => (text.includes(tag) || text.includes(tag.replace(/^有/, '')) ? i : -1))
        .filter((i) => i >= 0)
      if (text.includes('资格') && text.includes('360')) wanted.push(8, 9)
      if (wanted.length) return select({ ...scope, tags: [...new Set(wanted)].sort((a, b) => a - b) })
    }
    if (/建议|核查事项/.test(text)) return toolAction('AI 建议')
    if (/归纳/.test(text)) return toolAction('AI 归纳')
    if (!emp && /上下班|作息分析/.test(text)) return clocks(text)
    if (/概览|组织概况|员工概况/.test(text)) return goto(0)
    if (!emp && /部门.*工时差异|工时.*部门.*差异/.test(text) && !/热力|箱线|表格|明细|柱状|条形/.test(text)) {
      const next = topic(x, p, 'compare')
      return replace({ ...next, order: ['compare', 'hours', 'start', 'end', 'status', 'travel'] }, text)
    }
    const instruction = text.replace(/^保留.+?(?=再?加一|增加|追加|添加)/, '')
    const matched = resolveCard(instruction, kind, tab)
    let id = matched ?? target
    if (!emp && /每日工时|人均日工时/.test(text) && !/下班|上班/.test(text)) id = 'hours'
    if (!emp && /在岗.*人数|多少人在岗/.test(text)) id = 'status'
    if (area && !matched && /换成表格|看明细|显示明细/.test(text)) return analyseArea(area, '明细')
    if (/移除|删除/.test(text)) return modify('移除', id)
    if (/置顶|移到最前/.test(text)) return modify('置顶', id)
    if (/总结/.test(text) && !matched) return toolAction('AI 总结')
    const op: Mode | undefined =
      /表格|明细|列表|逐行/.test(text) && !/逐行列出/.test(text)
        ? 'table'
        : /环图|环形|饼图/.test(text)
          ? 'ring'
          : /柱状/.test(text) && modes(id).includes('column')
            ? 'column'
            : /条形|柱状/.test(text)
              ? 'bar'
              : /箱线/.test(text)
                ? 'box'
                : /折线|趋势|走势/.test(instruction) && !/热力|热图/.test(instruction)
                  ? 'line'
                  : /热力|热图|按星期/.test(text)
                    ? 'heat'
                    : /指标卡/.test(text)
                      ? 'metrics'
                      : /清单/.test(text)
                        ? 'list'
                        : /时间轴/.test(text)
                          ? 'timeline'
                          : undefined
    const append = /追加|加一|增加|添加|保留/.test(text)
    const sort = /排序|降序|从多到少/.test(text)
    if (
      !emp &&
      !(/走势/.test(text) && matched && !/离开办公室|到办公室/.test(text)) &&
      /甜甜圈|受教育程度|文凭|岁数|出勤情况|离开办公室|到办公室|圆形占比|横着排|用长条|逐行列出|一行一个|排行|高低顺序|画条线|走势|颜色深浅|矩阵/.test(
        text,
      )
    ) {
      const known = ['education', 'ages', 'status', 'moves', 'coverage', 'outputs', 'hours', 'start', 'end', 'compare']
      const current = known.includes(target) ? (target as Parameters<typeof localAlias>[1]) : undefined
      const alias = localAlias(text, current)
      if (alias)
        return route(
          alias.id,
          text,
          alias.op === 'sort' || alias.op === 'read' || alias.op === 'reset' ? undefined : alias.op,
          { sort: alias.op === 'sort' },
        )
      return notify('请选择当前画像中的图表')
    }
    if (!op && !sort && !matched && !/解读|分析|占比|最多|最少|最早|最晚|变化/.test(text)) {
      const idx = list.findIndex((t) => text.includes(t))
      if (idx >= 0) return goto(idx)
      return generate(text)
    }
    route(id, text, op, { append, sort })
  }
  const chips: [string, () => void][] = []
  const chip = (
    text: string,
    fn: () => void = () => {
      ask(text)
    },
  ) => chips.push([text, fn])
  if(profile?.rotation&&tab===2)chip(profile.rotation.question)
  if(profile?.coverage&&!emp&&tab===1)chip('党员和男女构成如何？')
  if(subject){
    const reading=exampleReading(subject,false,x)
    if(subject==='dept'&&tab===4)chip('哪些员工投入较高？')
    if(!overview)chip(assessment(subject,tab-1,reading).question)
    for(const q of recommendedQuestions(subject,reading,overview?undefined:tab-1).slice(0,5))if(!chips.some(([label])=>q===label))chip(q)
  } else if (dimensionDemo) {
    for (const text of dimensionQuestions(emp, tab)) chip(text)
  } else if (area) {
    chip('查看本区统计依据', () => analyseArea(area, '依据'))
    chip('查看本区数据明细', () => analyseArea(area, '明细'))
    chip('本区有哪些管理建议？', () => analyseArea(area, '建议'))
    for (const id of area.ids) chip(catalog[id].ask, () => route(id, catalog[id].ask))
  } else if (active) {
    chip(def.ask, () => route(active, def.ask))
    if (active === 'hours' && mode(p, 'hours') !== 'heat') chip('把每日工时换成热力图', () => chart('hours', 'heat'))
    if (active === 'hours' && !p.order.includes('end'))
      chip('再加一张下班时间趋势图', () => route('end', '再加一张下班时间趋势图', 'line', { append: true }))
    if (active === 'coverage' || active === 'reviews')
      chip('查看任务和研究文稿', () => route('outputs', '查看任务和研究文稿'))
    if (active === 'compare') chip('比较各部门工作日工时', () => chart('compare', 'heat'))
    for (const m of choices.filter((m) => m !== mode(p, target))) chip('换成' + styles[m], () => chart(target, m))
    if (choices.includes('bar') && !p.sort.includes(target))
      chip('按数值降序', () => route(target, '按数值降序', undefined, { sort: true }))
    const local = zones.find((z) => z.ids.includes(target))
    if (local) chip('总结本区', () => analyseArea(local))
    chip('结合其他维度分析', () => compare('结合其他维度分析'))
    chip('根据结果提出建议', () => toolAction('AI 建议'))
  } else if (tab === 0) {
    if (emp && home) {
      chip(
        '概括这位员工的主要经历',
        () => void generate('生成员工画像', ['service', 'experience', 'cert', 'results', 'grades']),
      )
      chip('有哪些关键岗位变化？', () => void generate('AI 轨迹洞察', ['history', 'changes', 'service']))
      chip('梳理历年考核与奖励', () => void generate('梳理历年考核与奖励', ['grades', 'rewards']))
      chip('结合工作成果准备面谈问题', () => void generate('AI 面谈建议', ['results', 'experience', 'cert']))
    } else if (emp) for (const id of p.order) chip(catalog[id].ask, () => route(id, catalog[id].ask))
    else
      for (const t of [
        '展示组织架构',
        '如何安排轮岗和岗位交接？',
        '目前有多少人在岗？',
        '多少人登记了专业资格？',
        '上下班时间有什么变化？',
      ])
        chip(t)
  } else if (p.topic) {
    if (!emp && p.order.includes('compare')) chip('按星期比较工时', () => chart('compare', 'heat'))
    chip('有哪些行动建议？', () => toolAction('AI 建议'))
    chip('生成分析报告', () => toolAction('AI 报告'))
  } else if (selected && prompts[kind][tab]?.length) {
    for (const text of prompts[kind][tab]) chip(text)
    if (current.length) chip('换成表格')
  } else if (workTab && selected) {
    chip('哪几天工时增加最多？', () => void generate('按日工时较上一记录日增量最大的前3天，用条形图'))
    chip('按星期对比上下班时间', () => void generate('按星期分别对比上班和下班时间，用热力图'))
    if (!emp)
      chip(
        department ? '员工周工时与中位数相差多少？' : '各组织人均周工时差异有多大？',
        () =>
          void generate(
            department ? '员工周工时与中位数之差，按降序画条形图' : '比较下属组织人均周工时与均值之差，用条形图',
          ),
      )
    chip('每日工时与均值差多少？', () => void generate('每日工时与均值之差，用折线图'))
    if (previews.length || bound.length) chip('换成表格')
  } else if (hours) {
    if (department) {
      chip('哪些员工周工时较长？')
      chip('哪些员工周工时较短？')
      chip('按人员看工时热力图')
      chip('部门工作饱和度怎么样？')
    } else {
      chip('哪些团队出差较多？',()=>compareMetric(1))
      chip('哪些团队需要关注在岗覆盖？',()=>compareMetric(2))
    }
    chip('哪一天的工时最长？')
    chip('上下班时间有什么变化？')
    chip('结合人员配置比较工时')
    chip('把每日工时按星期排列')
  } else if (tab === list.length - 1) {
    chip('归纳各维度的主要发现', () => toolAction('AI 归纳'))
    chip('生成汇报材料')
    chip(emp ? '生成员工面谈提纲' : '同时有资格登记和360测评的有多少人？')
  } else {
    if (structure) chip(department ? '查看部门成员' : '展示组织架构')
    for (const id of groups(kind)[tab - 1]) chip(catalog[id].ask, () => route(id, catalog[id].ask))
  }
  const toggleMode = (id: Key, m: Mode) => {
    if (board) setBoardParts((old) => ({ ...old, [id]: 0 }))
    else chart(id, m)
  }
  const [boardParts, setBoardParts] = useState<Plan['part']>({})
  const shown = board ? { ...p, part: boardParts } : p
  const openCard = (id: Key) => {
    stop()
    focus(id)
    answer(undefined)
    say('')
    popup('actions')
  }
  const menuButton = (s: string, f: () => void) => (
    <button
      key={s}
      onClick={() => {
        popup('')
        f()
      }}
    >
      {s}
    </button>
  )
  const heading = emp ? '员工画像' : '组织画像'
  const card = (id: Key) => (
    <Tile
      key={id}
      {...{
        x,
        id,
        board,
        p: shown,
        active: !board && id === active,
        reply: !board && active === id ? response : undefined,
      }}
      peerMetric={shown.peerMetric??0}
      changeMetric={(i)=>{clear();update({...p,peerMetric:i})}}
      onMode={(m) => toggleMode(id, m)}
      onPart={(part) =>
        board
          ? setBoardParts((o) => ({ ...o, [id]: part }))
          : route(id, '查看' + sheet(x, id)[part].name, undefined, { part })
      }
      onSelect={(value) =>
        !value
          ? void generate('解读' + catalog[id].title, [id])
          : route(id, value ? '查看' + catalog[id].title + '选中项' : '解读' + catalog[id].title, undefined, {
              selected: value,
            })
      }
      linked={links.includes(id)}
      onLink={() => (count >= 5 && !links.includes(id) ? notify('最多联动五张图表') : link(linked(links, id)))}
      modify={(value) => void generate('调整当前图表 · ' + catalog[id].title + ' · ' + value, [id], [])}
      manage={() => openCard(id)}
      drill={(i) => {
        if (i >= 0) select({ ...scope, path: a == null ? [i] : [a, i] })
      }}
    />
  )
  const orgTree = !emp && (home || structure) ? <Tree key={x.scope} {...{x,enter,roster}} employee={openEmployee}/> : null
  const layered = !board && !p.topic && tab<list.length-1 && (tab!==0||home)
  const actionsForPanels={
    links:panels,modes:panelModes,toggle:togglePanel,change:changePanel,
    run:(targets:Panel[],edit?:string)=>void generate(
      edit?'调整当前图表 · '+edit:'解读'+targets.map(v=>v.title).join('、').slice(0,220),[],[],targets)
  }
  function drawZone(zone:typeof zones[number],extra?:RegionExtras,insight?:React.ReactNode){
    const stats = areaFacts(x, p, zone)
    const peer = zone.ids.length===1 && zone.ids[0]==='compare' && mode(p,'compare')==='bar'
      ? peerSummary(peers(x),p.peerMetric??0) : undefined
    const targets=extra?.targets.slice(0,Math.max(0,5-zone.ids.length))??[]
    const current = zone.name === area?.name
    const remembered = summariesByArea.current.get(areaKey(zone.name))
    return (
      <div key={zone.name} data-area={zone.name} className="wk-region" data-focused={current}>
        <div className="wk-region-head">
          <h3>{zone.name}{extra&&extra.title!==zone.name&&<small> · {extra.title}</small>}</h3>
          {!insight && <button
            aria-label={zone.name + ' 综合分析'}
            aria-pressed={current}
            title={[...zone.ids.map(id=>catalog[id].title),...targets.map(t=>t.title)].join('、')}
            onClick={() => (current ? clear() : analyseArea(zone,'解读',targets))}
          >
            <I k="spark" s={16} />
            {current ? '收起' : '综合分析'}
            <I k={current ? 'up' : 'arrow'} s={14} />
          </button>}
          {!insight && remembered && <button disabled={busy} onClick={()=>analyseArea(zone,'建议',targets)}>更新建议</button>}
          <button aria-label={zone.name + ' 查看明细'} onClick={() => {extra?.showDetail();analyseArea(zone, '明细')}}>
            <I k="table" s={15} />
            明细
          </button>
        </div>
        {!p.topic && drawQueries(bound, false, zone.ids)}
        <div className={'wk-grid' + (shown.single || (!extra?.cards&&zone.ids.length === 1) ? ' single' : '')}>
          {zone.ids.map(card)}
          {extra?.cards}
        </div>
        {extra?.detail}
        {insight ?? <div className={extra?"ot-note ly-note":"ot-note"}>
          <I k={remembered ? 'spark' : 'pin'} s={16} />
          <div>
            {layered && tab > 0 && <b className="ly-insight-label">智询洞察</b>}
            <b>{remembered?.title ?? peer?.question ?? questions[zone.ids[0]]}</b>
            <span>{remembered?.analysis ?? peer?.brief ?? stats.brief}</span>
            <p>{remembered?.advice ?? peer?.advice ?? attention(zone, x, stats.advice)}</p>
            {!remembered && extra?.note}
            {remembered && !remembered.queries && (
              <details>
                <summary>解读依据</summary>
                {remembered.panels?<p>{[...zone.ids.map(id=>catalog[id].title),...remembered.panels].join('、')} · {x.date}</p>:Array.from(new Set(remembered.sources.flatMap(id => [
                  catalog[id].title + ' · ' + catalog[id].basis, ...proofLines(x,id)
                ]))).map((line,i) => <p key={i}>{line}</p>)}
              </details>
            )}
            {current && (
              <details>
                <summary>统计依据</summary>
                {stats.basis}
              </details>
            )}
          </div>
        </div>}
      </div>
    )
  }
  const currentTab = overview ? heading : list[tab]
  const title = p.topic
    ? '专题分析'
    : JSON.stringify(p) !== JSON.stringify(standard(kind, tab))
      ? '自定义画像'
      : '数据概况'
  const switcher = (
    <>
      <button className="hr-back" aria-label={origin ? '返回' + origin : '返回首页'} onClick={back}>
        <I k="back" />
        {origin && <span>返回{origin}</span>}
      </button>
      <button
        className="hr-board"
        aria-pressed={board}
        onClick={() => {
          clear()
          popup('')
          main.current?.scrollTo(0, 0)
          link([])
          setPanels([])
          nav(0)
          setBoardPage(0)
          setBoardParts({})
          showEvidenceTab(undefined)
          present('all')
          show(false)
          insightState.setTopic('全景')
          insightState.setInsights(board)
          plain(!board)
        }}
      >
        传统看板
        <span />
      </button>
    </>
  )
  const dateButton = (
    <button
      className="qx-date"
      aria-label={'本地数据 ' + dataDate + ' 刷新'}
      title={'本地文件 · ' + dataDate + ' · 点击重新读取当前范围'}
      onClick={refresh}
    >
      <I k="restore" s={16} />
      <span>{insightState.active ? '数据截至　' : '本地数据　'}{dataDate}</span>
    </button>
  )
  return (
    <section data-hours="" data-wk="" data-board={board} data-reading={!board && insightState.active} className="hr-container">
      {!board && <ProfileRibbon initial={emp ? '员工' : '组织'}>{switcher}</ProfileRibbon>}
      <div className="hr-stage">
        {!board && !insightState.active && rail && (
          <aside className="ai-panel hr-rail">
            <div className="ai-panel-header">
              <div className="ai-panel-title">
                <img src={brand} width={20} alt="" />
                智询
              </div>
              <div className="ai-panel-header-actions">
                <button
                  className="ai-header-btn"
                  aria-label="新建对话"
                  onClick={() => {
                    clear()
                    followLatest()
                    rememberTurns([])
                    newConversation(id => id + 1)
                    edit('')
                  }}
                >
                  <I k="newChat" />
                </button>
                <button className="ai-header-btn" aria-label="收起智询" onClick={() => show(false)}>
                  <I k="closePane" />
                </button>
              </div>
            </div>
            <PortraitConversation key={conversationId} native draft={draft} edit={edit} busy={busy} submit={() => void ask()}
              cancel={() => {
                stop()
                const partial = liveCopy ? [liveCopy.title, liveCopy.analysis, liveCopy.advice].filter(Boolean) : []
                answer([...partial, '已停止生成'], true)
              }}
              placeholder={'询问' + (active ? def.title : (area?.name ?? currentTab))}
              tools={<div className="hr-chat-tools">
                <span title={name}>{name}</span>
                {!dimensionDemo && <ModelPicker reset={clear} directory={chatModels} />}
              </div>}>
            <div className="hr-transcript">
            <div
              className="hr-chat"
              data-conversation-scroll=""
              role="log" aria-label="画像会话"
              data-conversation={!!q || !!turns.length}
              ref={chat}
              onScroll={(e) => {
                const el = e.currentTarget
                following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
                detach(!following.current)
              }}
            >
              <div className="hr-messages">
              {priorTurns.map((turn, i) => (
                <PortraitTurn historical key={turn.info?.id ?? i} question={turn.question} lines={turn.lines} info={turn.info}>
                <div className="hw-chat past-turn">
                  <p>{turn.question}</p>
                  <b>
                    <img src={brand} width={20} alt="" />
                    智询
                  </b>
                  <div className="past-title">{turn.lines[0]}</div>
                  <div className="past-body">{turn.lines.slice(1).join('\n')}</div>
                </div>
                </PortraitTurn>
              ))}
              {q ? (
                <div key={info?.id}>
                <PortraitTurn question={q} info={info} running={busy}
                  lines={busy && liveCopy ? [liveCopy.title, liveCopy.analysis, liveCopy.advice] : response ?? []}>
                <div className="hw-chat">
                  <p>{q}</p>
                  <b>
                    <img src={brand} width={22} alt="" />
                    智询
                  </b>
                  {busy && !liveCopy && (dimensionDemo ? <Loading inline /> : (
                    <div className="iq-progress" role="status">
                      <i />
                      {stage} · {seconds} 秒
                    </div>
                  ))}
                  {(busy || localTurn || !generated?.skills.length) && <strong aria-busy={busy}>{emp && q === '生成员工画像' && (busy ? liveCopy?.title : generated) ? name + ' · ' : ''}{busy ? liveCopy?.title : response?.[0]}</strong>}
                  {busy && liveCopy && (
                    <div className="iq-stream" data-live-answer="">
                      {liveCopy.analysis}
                      {liveCopy.advice && <p>{liveCopy.advice}</p>}
                    </div>
                  )}
                  {!busy && (generated && !localTurn ? (
                    <div className="iq-answer">
                      {generated.skills.length ? <ReadingBody result={generated} /> : (
                        <>{generated.analysis}<p>{generated.advice}</p></>
                      )}
                    </div>
                  ) : response?.slice(1).filter(Boolean).map((line, i) => <p key={i}>{line}</p>))}
                </div>
                </PortraitTurn>
                  {failed && (
                    <button
                      type="button"
                      className="px-retry"
                      onClick={() => void generate(q, retryFocus.current, retryPrior.current,retryPanels.current,true)}
                    >
                      重新生成
                    </button>
                  )}
                  {!busy && generated && !localTurn && (
                        <div className="hr-proof-links" aria-label="查看解读依据">
                          {generated.panels ? <span>依据 · {[...generated.panels,...retryFocus.current.map(id=>catalog[id].title)].join('、')} · {x.date}</span> : generated.sources.map((id) => (
                            <button key={id} type="button" aria-pressed={proof === id} onClick={() => {
                              evidenceFor(id)
                              main.current?.scrollTo(0, 0)
                            }}>
                              查看依据 · {catalog[id].title}
                            </button>
                          ))}
                        </div>
                    )}
                </div>
              ) : (
                !turns.length && (
                  <h3 className="hw-empty">{dimensionDemo ? '追问' : '让 AI 帮你分析'}{active ? def.title : (area?.name ?? currentTab)}</h3>
                )
              )}
              {chips.length > 0 && (
                <ChatQuestions turn={info?.id ?? turns.at(-1)?.info?.id ?? (busy || q || turns.length ? 'active' : undefined)}>
                  <div className="hw-suggestions">
                    {chips.slice(0, q ? 3 : 5).map(([t, fn]) => (
                      <button
                        key={t}
                        disabled={busy}
                        onClick={
                          selected &&
                          (area || active) &&
                          !/查看.*(明细|依据|架构|成员)|换成|热力图|再加|排序|按数值/.test(t)
                            ? () => void ask(t)
                            : fn
                        }
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </ChatQuestions>
              )}
              </div>
            </div>
            {detached && <button type="button" className="hr-latest" aria-label="回到最新消息" onClick={followLatest}>↓</button>}
            </div>
            </PortraitConversation>
          </aside>
        )}
        <main className="hr-content" ref={main} aria-label={heading}>
          <div className="hw-top" ref={navigation}>
            {board && <div className="ribbon-tabs">{switcher}</div>}
            {!board && canOpenChat && (
              <button type="button" aria-label="展开智询" title="展开智询" onClick={insightState.active ? insightChat.focusChat : () => show(true)}>
                <img src={brand} width={20} alt="" />
                智询
              </button>
            )}
            <div className="hw-org">
              <button
                aria-label={emp ? '切换员工' : '选择组织'}
                onClick={() => (emp ? select({ path: [], tags: [] }) : toggle('org'))}
              >
                <I k={emp ? 'user' : 'org'} />
                <span>{name}</span>
                <I k="arrow" />
              </button>
            </div>
            {!emp && (
              <button
                aria-label="分析人群"
                className="wk-filter"
                onClick={() => {
                  choose(scope.tags)
                  toggle('filter')
                }}
              >
                <I k="people" s={17} />
                {scope.tags.length ? '已选 ' + scope.tags.length + ' 项' : '人群'}
              </button>
            )}
            <nav className="hw-tabs">
              {!board && insightState.available && <button aria-pressed={insightState.active} onClick={() => {
                clear()
                popup('')
                insightState.setInsights(true)
                main.current?.scrollTo(0, 0)
              }}>智询洞察</button>}
              {list.map((v, i) => (
                <button key={i} aria-pressed={!insightState.active && tab === i} onClick={() => goto(i)}>
                  {v}
                </button>
              ))}
            </nav>
            {(board || insightState.active) && dateButton}
            {!board && !insightState.active && (
              <div className="hw-topics">
                <button onClick={undo} disabled={!history.length}>
                  撤销
                </button>
                <button onClick={reset}>恢复默认</button>
                <button onClick={() => toggle('topics')}>
                  <I k="stack" />
                  我的专题
                </button>
              </div>
            )}
            {menu && (
              <div className="wk-pop" data-place={menu}>
                <button className="wk-close" onClick={() => popup('')} aria-label="关闭">
                  <I k="x" />
                </button>
                {menu === 'org' ? (
                  <>
                    <b>选择组织</b>
                    <button onClick={() => selectOrganization([])}>集团整体</button>
                    {x.rollups?.map(r=><button key={r.label} aria-pressed={a===r.index} onClick={()=>selectOrganization([r.index])}>
                      {r.label}　{r.count} 人
                    </button>)}
                    {x.units.map((u, i) => x.rollups?.some(r=>r.index===i)?null:(
                      <button
                        key={i}
                        disabled={!u.label}
                        aria-pressed={i === a}
                        onClick={() => selectOrganization([i])}
                      >
                        {u.label}{x.rollups?.some(r=>r.label===u.label+'（含下属）')?'（直属）':''}　{u.count} 人
                      </button>
                    ))}
                    {a !== undefined && (
                      <>
                        <b>{x.units[a].label} · 统计部门</b>
                        {x.depts.map((d, i) => (
                          <button
                            key={i}
                            disabled={!d.label}
                            aria-pressed={i === x.path[1]}
                            onClick={() => selectOrganization([a, i])}
                          >
                            {d.label ?? '未登记'}　{d.count} 人
                          </button>
                        ))}
                      </>
                    )}
                  </>
                ) : menu === 'filter' ? (
                  <>
                    <b>同时满足</b>
                    <div className="wk-tags">
                      {tags.map((tag, i) => (
                        <button
                          key={i}
                          aria-pressed={filter.includes(i)}
                          onClick={() => choose(filter.includes(i) ? filter.filter((j) => j !== i) : filter.concat(i))}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                    {menuButton('应用筛选', () => select({ ...scope, tags: [...filter].sort((a, b) => a - b) }))}
                    {menuButton('清除筛选', () => select({ ...scope, tags: [] }))}
                  </>
                ) : menu === 'topics' || menu === 'methods' ? (
                  <>
                    <b>{menu === 'methods' ? '分析方法' : '我的专题'}</b>
                    {menuButton(menu === 'methods' ? '返回我的专题' : '分析方法', () =>
                      popup(menu === 'methods' ? 'topics' : 'methods'),
                    )}
                    {saved.filter((s) => s.method === (menu === 'methods')).length === 0
                      ? menu === 'methods'
                        ? '还没有保存的分析方法'
                        : '当前范围还没有专题'
                      : saved
                          .filter((s) => s.method === (menu === 'methods'))
                          .sort((a, b) => Number(b.star) - Number(a.star))
                          .map((s, i) => (
                            <div key={i} className="wk-saved">
                              <button className="hw-topic" onClick={() => replay(s)}>
                                {s.method ? '重新执行 · ' : ''}
                                {describe(s.plan)}
                                <span>{new Date(s.date).toLocaleString()}</span>
                              </button>
                              <button
                                aria-label={s.star ? '取消收藏' : '收藏'}
                                onClick={() => save(saved.map((t) => (t === s ? { ...s, star: !s.star } : t)))}
                              >
                                {s.star ? '★' : '☆'}
                              </button>
                              <button aria-label="删除专题" onClick={() => save(saved.filter((t) => t !== s))}>
                                <I k="x" />
                              </button>
                            </div>
                          ))}
                  </>
                ) : menu === 'add' ? (
                  <>
                    <b>增加分析内容</b>
                    {all.filter((k) => !p.order.includes(k)).map((k) =>
                      menuButton(catalog[k].title, () => route(k, catalog[k].ask, undefined, { append: true })),
                    )}
                  </>
                ) : menu === 'visual' ? (
                  <>
                    <b>{def.title}</b>
                    {choices.map((m) => menuButton(styles[m], () => chart(target, m)))}
                    {menuButton('导出当前图表', () => main.current && exportChart(x, target, p, main.current))}
                  </>
                ) : (
                  <>
                    <b>{def.title}</b>
                    {menuButton('增加图表', () => popup('add'))}
                    {menuButton('更换展示方式', () => popup('visual'))}
                    {menuButton('置顶', () => modify('置顶'))}
                    {menuButton('移除', () => modify('移除'))}
                    {menuButton(p.single ? '双列布局' : '单列布局', () => update({ ...p, single: !p.single }))}
                    {menuButton('导出当前图表', () => main.current && exportChart(x, target, p, main.current))}
                  </>
                )}
              </div>
            )}
          </div>
          {groupText && (
            <div className="wk-scope">
              {groupText}　·　{x.count} 人
            </div>
          )}
          {!board && !insightState.active && count > 0 && (
            <div className="ot-link">
              <I k="link" s={15} />
              联动
              {panels.map(item=><button key={item.ref} onClick={()=>togglePanel(item)}>{item.title} ×</button>)}
              {links.map((id) => (
                <button key={id} onClick={() => link(linked(links, id))}>
                  {catalog[id].title} ×
                </button>
              ))}
              <button
                disabled={count < 2 || busy}
                onClick={() => void generate('跨维度综合分析 · 解读', links, [],panels)}
              >
                联合分析
              </button>
              <button onClick={() => {link([]);setPanels([])}}>清空</button>
            </div>
          )}
          {msg && (
            <div className="hw-toast" role="status">
              {msg}
              <button onClick={() => notify('')}>
                <I k="x" />
              </button>
            </div>
          )}
          {!(board && home) && !emp && x.path.length > 0 && (
            <div className="px-path">
              <button onClick={() => enter([])}>集团整体</button>
              <I k="right" s={14} />
              <button onClick={() => enter([x.path[0]])}>{x.units[x.path[0]].label}</button>
              {department && (
                <>
                  <I k="right" s={14} />
                  <strong>{name}</strong>
                </>
              )}
            </div>
          )}
          {board && home && (
            <ClassicBoard
              {...{
                x,
                enter,
                goto,
                page: boardPage,
                setPage: setBoardPage,
                employee: openEmployee,
                members: roster.list,
                placeholder: roster.placeholder,
              }}
            />
          )}
          {insightState.active ? (
            <InsightPage {...{x, name, insight: insightState, goto, openEmployee}} chat={insightChat} enter={enter} />
          ) : !(board && home) && (
            <div className={emp ? 'px-person' : 'px-page'}>
              {emp && (
                <div className="hw-body">
                  <Identity {...{ x, goto, origin, back }} />
                </div>
              )}
              <div className="hw-body">
                {!board && reportType && (
                  <section className="wk-document">
                    <header>
                      <h3>{reportType}</h3>
                      <button
                        className="hw-read"
                        onClick={() => download(reportType + '.txt', [groupText, ...draftReport].join('\n'))}
                      >
                        导出报告
                      </button>
                      <button onClick={() => write('')}>关闭报告</button>
                    </header>
                    <article>
                      {draftReport.map((s, i) => (
                        <p key={i}>{s}</p>
                      ))}
                    </article>
                  </section>
                )}
                {!board && busy && (
                  <div className="iq-running" data-query-stage={stage}>
                    <div className="iq-progress">
                      <i />
                      {stage}
                    </div>
                    <span>{liveCopy?.title || q}</span>
                    <span>{liveCharts.length ? liveCharts.length + ' 张分析图' : '本地数据 · ' + x.date}</span>
                  </div>
                )}
                {!board && busy && liveCharts.length > 0 && drawQueries(liveCharts, true)}
                {!board && (!layered || generated) && !generated?.panels && !busy && !(area && generated) && (!emp || !home || (generated && selected)) && (
                  <section className="hw-ai">
                    {generated && selected ? (
                      <Generated
                        x={x}
                        result={generated}
                        label={selected.label}
                        summaryOnly={explaining}
                        compare={() => showComparison(!comparison)}
                        local={
                          (generated.queries?.map(querySource) ?? generated.cards.map((c) => c.id)).every((id) =>
                            p.order.includes(id),
                          )
                            ? () => usePlan(generated, 'local')
                            : undefined
                        }
                        topic={previews.length ? () => usePlan(generated, 'topic') : undefined}
                        evidenceFor={evidenceFor}
                        applied={applied}
                        apply={() => usePlan(generated)}
                      />
                    ) : (
                      <>
                        <div className="vp-brief" aria-label={title}>
                          <h2>
                            {title !== '数据概况' && <strong>{title}　</strong>}
                            {summaryText[0]}
                          </h2>
                          <p>{summaryText[1]}</p>
                        </div>
                        <button className="px-gen vp-action" onClick={() => toolAction('AI 建议')} disabled={busy}>
                          <I k="spark" />
                          管理建议
                        </button>
                        <button
                          className="px-gen"
                          onClick={() =>
                            void generate(
                              '生成' + (overview ? heading : currentTab + '画像'),
                              workTab
                                ? workSources()
                                : home
                                  ? emp
                                    ? ['service', 'experience', 'cert', 'results', 'duty']
                                    : ['status', 'rotation', 'retirement', 'coverage', 'weekly']
                                  : p.order,
                            )
                          }
                          disabled={busy}
                        >
                          <I k="spark" s={17} />
                          {busy ? '分析中' : 'AI 生成画像'}
                        </button>
                      </>
                    )}
                  </section>
                )}
                {!board && generated && comparison && !applied && (
                  <div className="dx-compare">
                    <div>
                      <strong>当前画布</strong>
                      <p>{describe(p)}</p>
                    </div>
                    <div>
                      <strong>本次方案</strong>
                      <p>
                        {previews.length
                          ? previews.map((s) => specTitle(s) + ' · ' + charts[s.chart]).join('、')
                          : generated.cards.map((c) => catalog[c.id].title + ' · ' + styles[c.mode]).join('、')}
                      </p>
                    </div>
                  </div>
                )}
                {!board && proof && generated && (
                  <section className="dx-proof">
                    <header>
                      <strong>{catalog[proof].title} · 数据依据</strong>
                      <button onClick={() => showProof(undefined)}>关闭</button>
                    </header>
                    <p>
                      {x.date}　{catalog[proof].basis}
                    </p>
                    {!generated.queries && proofLines(x, proof).map((line, i) => <p key={i}>{line}</p>)}
                    {generated.queries
                      ? queryReport(
                          x,
                          generated.queries.filter((s) => querySource(s) === proof),
                          roster.list,
                        ).map((s, i) => <p key={i}>{s}</p>)
                      : sheet(x, proof).map((g) => (
                          <details open key={g.name}>
                            <summary>{g.name}</summary>
                            <table>
                              <thead>
                                <tr>
                                  {g.cols.map((c) => (
                                    <th key={c}>{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {g.rows.map((r, i) => (
                                  <tr key={i}>
                                    {r.map((v, j) => (
                                      <td key={j}>{v ?? '—'}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </details>
                        ))}
                  </section>
                )}
                {home && !!x.published?.length && (
                  <dl aria-label="已发布标签" className="portrait-results">
                    {x.published.map((item, i) => (
                      <div key={i} title={'版本 ' + item.version}>
                        <dt>{item.label}</dt><dd>{item.value ?? '资料不足'}
                            {!!item.evidence?.length && <details><summary>查看依据 · v{item.version}</summary>{item.evidence.join(' · ')}</details>}
                          </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {!board && drawQueries(previews, true)}
                {!board && drawQueries(bound, false)}
                {layered ? <Layered key={tab} {...{x,scope,tab,goto,refresh,zones,drawZone,profile,openEmployee,enter:enterProfile}}
                  demo={dimensionDemo}
                  subject={subject}
                  people={subject==='dept' && [2,4].includes(tab) && (
                    <div className="ly-actions">
                      <b>{tab===4?'持续高负荷':'岗位与交接'}</b>
                      <PeopleLinks x={x} visit={openEmployee} people={tab===4?['staff-yue','staff-gao','staff-li']:['staff-jia','staff-yue','staff-zhang']}/>
                    </div>
                  )}
                  showEvidence={evidenceTab === tab}
                  reset={()=>{clear();setPanels([]);link([])}}
                  actions={actionsForPanels}
                  overview={!home?undefined:supplements=>emp?
                    <EmployeeOverview key={x.scope} {...{x,goto,busy,generate,supplements}}/>:
                    <GroupBoard {...{x,goto,board,supplements,orgTree}} ask={(text,_,focus)=>{
                      clear()
                      void generate(text,focus??groups(kind)[list.indexOf(text.slice(2,6))-1]??p.order)
                    }}/>}
                  grades={department && tab===3 ? <Grades members={roster.list} employee={openEmployee} placeholder={roster.placeholder}/>:null}
                  tree={structure?orgTree:department&&hours?
                    <Effort roster={roster} employee={openEmployee} view={workView} change={present}/>:null}/> :
                  <>
                    {structure && orgTree}
                    {!structure && <Stats items={metrics(x, shown)} />}
                    {inHours && department && (
                      <Effort roster={roster} employee={openEmployee} view={workView} change={present} />
                    )}
                    {board || !showAreas ? (
                      <div className={'wk-grid' + (shown.single ? ' single' : '')}>
                        {shown.order.filter((id) => !department || id !== 'compare').map(card)}
                      </div>
                    ) : zones.map(z=>drawZone(z))}
                  </>}
                    {hours && !p.topic && (
                      <details className="wk-log">
                        <summary>逐日明细 · {x.days.length} 个记录日</summary>
                        <div className="wk-scroll">
                          <table>
                            <thead>
                              <tr>
                                {currentGrid(x, 'hours', shown).cols.map((c) => (
                                  <th key={c}>{c}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {currentGrid(x, 'hours', shown).rows.map((r, i) => (
                                <tr key={i}>
                                  {r.map((v, j) => (
                                    <td key={j}>{v}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
              </div>
            </div>
          )}
        </main>
      </div>
    </section>
  )
}
