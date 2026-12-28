import { LeaderBrief } from './LeaderBrief'
import brand from './brand.png'
import { employeeAnswer, employeeEvidence } from './employee-evidence'
import { answerFor, evidenceReport, period, plain, workPlot } from './reading-basis'
import { hasCoverage, scopeAnswer, scopeQuestions, scopeRelease } from './scope-insights'
import { exampleReading, liveReading, recommendedQuestions, selectedExample } from './executive-reading'
import { leaderView } from './leader'
import { Comparison } from './ReadingVisuals'
import type { CSSProperties } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Data, Peer } from './analysis'
import { I } from './Charts'
import { ChatQuestions } from './ChatQuestions'
import { Generation, Loading } from './Loading'
import { InsightNumbers } from './InsightText'
import { generateInsightPlot, generationDelay, type GenerationReason, type InsightPlot } from './insight-generation'
import { playDemo } from './demo-playback'
import type { TurnInfo } from './portrait-chat'
import { PortraitConversation, PortraitTurn } from './PortraitConversation'
import { canComplete, insightQuestions, insightReport, insightTopics, type Indicator } from './insight-page'
import { crossDimensionInsight } from './cross-dimension-insight'
import { tabs } from './studio'

import { TagAnalysis } from './TagAnalysis'

export type InsightState = {
  tagId: string
  setTagId: (id: string) => void
  active: boolean
  available: boolean
  setInsights: (v: boolean) => void
  topic: string
  setTopic: (v: string) => void
}

type Props = {
  toolbar: (actions: React.ReactNode) => React.ReactNode
  openEmployee: (code: string) => void
  x: Data
  name: string
  insight: InsightState
  chat: ReturnType<typeof useInsightChat>
  goto: (i: number, showEvidence?: boolean) => void
  enter: (path: number[]) => void
}
type View = { topic: string; question?: string }
type Job = { id: number; started: number; target: View; previous?: View; reason: GenerationReason; discuss: boolean; response?: string }
type Turn = { view: View; question: string; reply: string; info: TurnInfo; stopped?: boolean }

function chartTopic(item: Indicator, person: boolean) {
  if (/工时|饱和|投入/.test(item.title)) return '工作投入'
  if (/出差|差旅/.test(item.title)) return person ? '工作投入' : '出差与调配'
  if (/轮岗|退休/.test(item.title)) return person ? '岗位经历' : '接续与备份'
  if (/分布|结构/.test(item.title)) return person ? undefined : '组织结构'
  if (/考核|360/.test(item.title)) return person ? '考核与 360' : undefined
  if (/岗位|现岗/.test(item.title)) return person ? '岗位经历' : undefined
  if (/培训|课程/.test(item.title)) return '能力培养'
}

function QuestionChart({
  plot,
  drill,
  showReading,
}: {
  plot: InsightPlot
  drill: (path: number[]) => void
  showReading: boolean
}) {
  const max = Math.max(1, plot.benchmark?.value ?? 0, ...plot.rows.flatMap((row) => [row.value, row.comparison ?? 0]))
  const width = (n: number) => (100 * n) / max + '%'
  const display = (n: number) =>
    n.toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + (plot.unit === '%' ? '%' : ' ' + plot.unit)
  return (
    <section className="ix-question-chart" aria-label="问题生成图表">
      <header>
        <div>
          <h4>{plot.title}</h4>
          <p>{plot.period}</p>
        </div>
        {plot.benchmark && (
          <span className="ix-benchmark">
            {plot.benchmark.label} {display(plot.benchmark.value)}
          </span>
        )}
      </header>
      {plot.comparisonLabel && plot.rows.some((row) => row.comparison != null) && (
        <p className="ix-key">
          <span>个人</span>
          <span>{plot.comparisonLabel}</span>
        </p>
      )}
      <ul className="ix-bar-list">
        {plot.rows.map((row, index) => (
          <li key={index}>
            <div className="ix-bar-name">
              <strong>{row.label}</strong>
              {row.detail && <small>{row.detail}</small>}
            </div>
            <div className="ix-bar-track" aria-hidden="true">
              <i style={{ width: width(row.value) }} />
              {row.comparison != null && <i className="ix-bar-baseline" style={{ width: width(row.comparison) }} />}
              {plot.benchmark && <em style={{ left: width(plot.benchmark.value) }} />}
            </div>
            <div className="ix-bar-value">
              <strong>{display(row.value)}</strong>
              {row.comparison != null && <small>{display(row.comparison)}</small>}
            </div>
            {row.path && (
              <button className="ix-text-button" aria-label={'下钻生成 ' + row.label} onClick={() => drill(row.path!)}>
                下钻生成 <I k="right" s={12} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {showReading && (
        <p className="ix-chart-reading">
          <I k="report" s={16} />
          <span>{plot.note}</span>
        </p>
      )}
    </section>
  )
}

function Trend({ values }: { values: number[] }) {
  const min = Math.min(...values),
    max = Math.max(...values)
  const pts = values.map((v, i) => [
    3 + (154 * i) / Math.max(1, values.length - 1),
    46 - (38 * (v - min)) / (max - min || 1),
  ])
  return (
    <svg className="ix-trend" viewBox="0 0 160 55" aria-hidden="true">
      <polygon points={'3,53 ' + pts.join(' ') + ' 157,53'} fill="currentColor" opacity=".09" />
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.7" fill="var(--surface)" stroke="currentColor" strokeWidth="1.6" />
      ))}
    </svg>
  )
}
function Glyph({ item }: { item: Indicator }) {
  if (item.series?.length && item.series.length > 1) return <Trend values={item.series} />
  const percent = Number((item.value + ' ' + item.caption).match(/([\d.]+)%/)?.[1])
  if (percent <= 100)
    return (
      <svg
        aria-hidden="true"
        className="ix-donut"
        viewBox="0 0 42 42"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
      >
        <circle cx="21" cy="21" r="16" opacity=".13" />
        <circle
          cx="21"
          cy="21"
          r="16"
          strokeLinecap="round"
          transform="rotate(-90 21 21)"
          pathLength="100"
          strokeDasharray={percent + ' 100'}
        />
      </svg>
    )
  return (
    <span className="ix-symbol">
      <I k={item.title.includes('重合') ? 'people' : item.tab === 2 ? 'work' : item.tab === 3 ? 'degree' : 'medal'} />
    </span>
  )
}

function Chart({ item, onOpen }: { item: Indicator; onOpen: () => void }) {
  const series = item.series
  const distribution = item.title.includes('分布')
  const list = series && !distribution ? item.details.slice(0, series.length) : item.details
  return (
    <button className="ix-chart" onClick={onOpen}>
      <strong>
        {item.title}
        <I k="right" />
      </strong>
      {series && !distribution ? (
        <>
          <div className="ix-plot">
            <Trend values={series} />
          </div>
          <div className="ix-axis">
            {list.map((line, j) => (
              <span key={j}>{Number(line.slice(5, 7))} 月</span>
            ))}
          </div>
          <small>
            {item.value} {item.unit} · {item.caption}
          </small>
        </>
      ) : distribution && series ? (
        <div className="ix-bars">
          {series.slice(0, 5).map((v, i) => (
            <div key={i}>
              <span title={list[i]}>{list[i].split('　')[0]}</span>
              <i>
                <b style={{ width: (100 * v) / Math.max(...series) + '%' }} />
              </i>
              {v}
            </div>
          ))}
        </div>
      ) : (
        <div className="ix-details">
          {list.slice(0, 5).map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>
      )}
    </button>
  )
}

function Evidence({
  item,
  scope,
  close,
  goto,
  drill,
}: {
  item: Indicator
  scope: string
  close: () => void
  goto: (n: number) => void
  drill?: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      className="ix-evidence"
      aria-label="查看依据"
      ref={dialog}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === dialog.current) close()
      }}
    >
      <div>
        <header>
          <b>{item.title}</b>
          <button aria-label="关闭依据" onClick={close}>
            <I k="x" />
          </button>
        </header>
        <Generation key={item.title}><div className="ix-facts">
          <p>{scope}</p>
          {item.details.map((v, i) => (
            <p key={i}>{v}</p>
          ))}
        </div></Generation>
        <footer>
          <button onClick={close}>返回洞察</button>
          {drill && <button onClick={drill}>下钻生成</button>}
          <button className="ix-primary" onClick={() => goto(item.tab)}>
            查看维度明细 <I k="right" />
          </button>
        </footer>
      </div>
    </dialog>
  )
}

function Structure({ x, name, enter, goto }: Pick<Props, 'x' | 'name' | 'enter' | 'goto'>) {
  const [unit] = x.path
  const branch = x.path.length === 1
  const department = x.path.length === 2
  const groups = (branch ? x.depts : x.units).flatMap((g, index) =>
    g.label && g.count > 0 && (branch || !x.rollups?.some((r) => r.index === index))
      ? [{ label: g.label, count: g.count, index }]
      : [],
  )
  const chain = x.facts?.chain?.[0]
  return (
    <section className="ix-structure">
      <header>
        <h4>组织结构</h4>
        <button onClick={() => goto(1)}>
          查看结构明细 <I k="right" s={13} />
        </button>
      </header>
      <div className="ix-structure-root">
        <I k="tree" s={18} /> <strong>{name}</strong>
        <span>{x.count.toLocaleString('zh-CN')} 人</span>
      </div>
      {department ? (
        <div className="ix-structure-nodes">
          <span>正职 · {chain?.总监 ? '已登记' : '暂无登记'}</span>
          <span>副职 · {chain?.副总监 ? '已登记' : '暂无登记'}</span>
          <span>工作组 · {selectedExample(x)==='dept'?'4 组':chain?.工作组 == null ? '暂无登记' : chain.工作组 + ' 组'}</span>
        </div>
      ) : (
        <div className="ix-structure-nodes">
          {groups.map((g) => {
            const path = !branch ? [g.index] : [unit, g.index]
            const node = (
              <>
                <strong>{g.label}</strong>
                <small>{g.count} 人</small>
              </>
            )
            return (
              <button key={g.index} aria-label={g.label + ' 洞察'} onClick={() => enter(path)}>
                {node}
                <I k="right" s={13} />
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

const patterns: [RegExp, string][] = [
  [/组织架构|组织结构|工作组|部门构成|学历|年龄|年轻/, '组织结构'],
  [/编制|缺员|缺编|缺多少|缺人/, '编制与缺口'],
  [/轮岗|退休|备份|接续|交接/, '接续与备份'],
  [/出差|差旅|派驻/, '出差与调配'],
  [/工时|投入|饱和|加班|同岗|工作时间/, '工作投入'],
  [/360|考核|绩效|环评|测评|上级评价|下级评价|评语/, '考核与 360'],
  [/经历|转岗|任职/, '岗位经历'],
  [/培训|培养|课程/, '能力培养'],
  [/项目|成果|重点工作|跟进|研究/, '重点工作'],
  [/近期|变化/, '近期变化'],
]

// The home page and its suggested questions share one conversation.
function profileReply(r: ReturnType<typeof exampleReading>, clean: string) {
  const exact = r.questions.find(([q]) => q === clean)
  if (exact) return plain(exact[1])
  if (/加班|负荷|饱和度|360|上级评价|同级评价|下级评价/.test(clean) && r.dimensions.length === 5) return answerFor(r, 4, clean).join(' ')
  const terms = [...new Set([...clean].slice(1).map((_, i) => clean.slice(i, i + 2)).filter(s => /^[\u4e00-\u9fa5]{2}$/.test(s)))]
  const best = r.questions.map(([title, answer]) => ({
    answer, score: terms.reduce((sum, term) => sum + (title.includes(term) ? 4 : answer.includes(term) ? 1 : 0), 0),
  })).sort((a, b) => b.score - a.score)[0]
  if (best?.score >= 4) return plain(best.answer)
}

// The shared toolbar opens this conversation only while the insight page is mounted.
export function useInsightChat(active: boolean) {
  const top = useRef<HTMLDivElement>(null)
  const [presenting, setPresenting] = useState(false)
  const [chatOpen, toggle] = useState(false)
  const panel = chatOpen && !presenting
  useEffect(() => {
    if (!active) {
      toggle(false)
      setPresenting(false)
    }
  }, [active])

  function focusChat() {
    setPresenting(false)
    toggle(true)
    requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('.ix-chat [aria-label="输入画像问题"]')?.focus({preventScroll:true}))
  }
  return { top, panel, presenting, setPresenting, toggle, focusChat }
}

export function InsightPage({ x, name, insight, chat, goto, enter, openEmployee, toolbar }: Props) {
  const person = !!x.person
  const full = canComplete(x)
  const topics = insightTopics(person)
  const setTopic = insight.setTopic
  const initialTopic = topics.includes(insight.topic) ? insight.topic : '全景'
  const [current, present] = useState<{ view: View; generation: number }>()
  const [pending, schedule] = useState<Job | undefined>(() => ({
    id: 1, started: Date.now(),
    target: { topic: initialTopic },
    reason: 'entry',
    discuss: false,
  }))
  const [item, open] = useState<Indicator>()
  const { top, panel, presenting, setPresenting, toggle, focusChat } = chat
  const example = selectedExample(x)
  const [expandedReading, depth] = useState(false)
  const [folded, fold] = useState(false)
  const [library, setLibrary] = useState(false)
  const [alternate, rephrase] = useState(false)
  const reading=useMemo(()=>example?exampleReading(example,alternate,x):hasCoverage(x)||(x.person&&!x.tags?.length&&(x as Data&{release?:string}).release===scopeRelease)?liveReading(x,name):undefined,[example,alternate,x,name])
  const date=example?period:x.date
  const comparison = useMemo(()=>library && example==='group' ? leaderView(x) : undefined,[library,example,x])
  function reportFor(value:string){
    return example&&reading?evidenceReport(example,reading,value):insightReport(x,value,full)
  }
  function plotFor(value:string,query?:string){
    if(!example||value==='考核与 360')return generateInsightPlot(x,name,value,full,query)
    if(example==='group'&&(value==='工作投入'||value==='出差与调配'))return generateInsightPlot(x,name,value,full,query)
    return value==='工作投入'?workPlot(example,query):undefined
  }
  useEffect(() => {
    if (!presenting) return
    const exit = (event:KeyboardEvent) => {
      if (event.key === 'Escape' && !item) setPresenting(false)
    }
    window.addEventListener('keydown',exit)
    return () => window.removeEventListener('keydown',exit)
  },[presenting,item])
  const [draft, edit] = useState('')
  const [past, save] = useState<Turn[]>([])
  const [stack, history] = useState<View[]>([])
  const [expanded, expand] = useState(false)
  const id = useRef(1)
  const timer = useRef<() => void>()
  const [partial, showPartial] = useState('')
  function demoInfo(job: Job): TurnInfo {
    return { id: job.id, started: job.started, modelTurn: true,
      reasoning: '按当前画像的“' + job.target.topic + '”预设和统计数据整理。' }
  }
  const log = useRef<HTMLDivElement>(null)
  const topic = current?.view.topic ?? initialTopic
  const r = useMemo(() => reportFor(topic), [x, topic, full,reading])
  const question = current?.view.question
  const panorama = topic==='全景' && !question
  const plot = useMemo(() => plotFor(topic,question), [x, name, topic, full, question])
  const cross = useMemo(() => !example && topic === '全景' && !question ? crossDimensionInsight(x, insight.available) : undefined,
    [x, topic, question, insight.available])
  const dimensions = tabs[person ? 'person' : 'org']
  const summary = question && plot ? [plot.note] : cross ? [cross.summary] : r.lines
  const suggested = person
    ? ['近期变化', '工作投入', '考核与 360', '重点工作', '岗位经历', '能力培养']
    : ['工作投入', '出差与调配', '近期变化', '组织结构', '接续与备份', '编制与缺口', '重点工作', '能力培养']
  const questionFor = (t: string) => {
    if (!person && x.path.length === 2) {
      if (t === '工作投入') return '部门饱和度怎么变化？'
      if (t === '出差与调配') return '本部门出差有什么变化？'
    }
    return insightQuestions[t]
  }
  const compareQuestion = person ? example ? name + '的饱和度和部门相差多少？' : name + '的工时饱和度高于部门中位数吗？' : '各单位的工时饱和度差多少？'
  const showStructure = !person && (topic === '全景' || topic === '组织结构')
  const charts = showStructure ? r.charts.filter((chart) => !/分布|部门结构/.test(chart.title)).slice(0, 2) : r.charts
  const scroll = () => top.current?.closest('.hr-content')?.scrollTo(0, 0)

  useEffect(() => {
    if (!pending) return
    const { target, previous, reason, discuss } = pending
    let reply = pending.response ?? ''
    if (pending.response===undefined && discuss && target.question) {
      const result = reportFor(target.topic)
      const figure = plotFor(target.topic,target.question)
      reply = figure?.note || [result.lines[0], result.lines[1], result.watch[0]?.text]
        .filter((line, index, list) => !!line && list.indexOf(line) === index).join('\n') || result.notice
    }
    timer.current = playDemo(reply, generationDelay[reason], showPartial, () => {
      if (id.current !== pending.id) return
      if(pending.response!==undefined){
        save(list=>[...list.slice(-19),{view:target,question:target.question!,reply,
          info:{...demoInfo(pending),ended:Date.now()}}])
        schedule(undefined)
        return
      }
      if (
        previous &&
        reason !== 'entry' &&
        reason !== 'regenerate' &&
        (previous.topic !== target.topic || previous.question !== target.question)
      ) {
        history((list) => [...list.slice(-19), previous])
      }
      if (discuss && target.question) {
        save((list) => [
          ...list.slice(-19),
          { view: target, question: target.question!, reply, info: { ...demoInfo(pending), ended: Date.now() } },
        ])
      }
      if(reason==='regenerate') rephrase(value=>!value)
      present({ view: target, generation: pending.id })
      setTopic(target.topic)
      schedule(undefined)
    }, reason === 'question' ? 'chat' : 'canvas')
    return () => timer.current?.()
  }, [pending, x, full, name, setTopic])

  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [pending, past, panel, partial])

  function run(target: View, reason: GenerationReason, discuss = false) {
    if (pending) return
    showPartial('')
    schedule({ id: ++id.current, started: Date.now(), target, previous: current?.view, reason, discuss })
    if (discuss) {
      edit('')
      setPresenting(false)
      toggle(true)
    }
    open(undefined)
    scroll()
  }

  function showTopics() {
    setLibrary(true)
    requestAnimationFrame(()=>top.current?.querySelector('.ix-explore')?.scrollIntoView({block:'center'}))
  }

  function stop() {
    if (!pending || pending.reason === 'entry') return
    timer.current?.()
    ++id.current
    if (pending.discuss && pending.target.question) {
      const target = pending.target
      save((list) => [...list.slice(-19), { view: target, question: target.question!, reply: partial, stopped: true, info: { ...demoInfo(pending), ended: Date.now(), interrupted: true } }])
    }
    schedule(undefined)
  }

  function restore(view: View) {
    timer.current?.()
    schedule(undefined)
    present({ view, generation: ++id.current })
    setTopic(view.topic)
    open(undefined)
    scroll()
  }

  function home() {
    history([])
    save([])
    edit('')
    restore({ topic: '全景' })
  }

  function drillScope(path: number[], focus = '全景') {
    if (path.join() === x.path.join()) return
    if(pending)stop()
    setTopic(focus)
    enter(path)
  }

  function drill(item: Indicator) {
    const destination = chartTopic(item, person)
    if (destination) run({ topic: destination, question: '下钻分析' + item.title }, 'drill', panel)
  }

  function ask(value: string) {
    const question = value.trim()
    if (!question || pending) return
    const preset = question === compareQuestion ? '工作投入' : topics.find((t) => questionFor(t) === question)
    const destination = preset ?? patterns.find(([re, t]) => topics.includes(t) && re.test(question))?.[1]
    const unsupported = /工资|薪酬|健康|家庭|离职风险|淘汰|排名|性格/.test(question)
    const records = person && !unsupported && !preset ? employeeAnswer(reading?.employee ?? employeeEvidence(x), question) : undefined
    const reply = (!unsupported && (!preset||!example&&reading?.coverage) && scopeAnswer(reading,question)) || records?.map(plain).join(' ') || (example && reading && !unsupported && !preset ? profileReply(reading, question) : undefined)
    if (reply || !destination || unsupported) {
      showPartial('')
      edit('')
      focusChat()
      schedule({id:++id.current,started:Date.now(),target:{topic,question},reason:'question',discuss:true,
        response:reply??'暂不支持这个问题。可展开“推荐问题”继续提问。'})
      return
    }
    run({ topic: destination, question }, 'question', true)
  }

  const visibleQuestions = !example&&reading?.coverage&&panorama ? scopeQuestions(reading).slice(0,7) : [
    ...(example==='group'&&reading&&panorama?recommendedQuestions(example,reading).slice(0,4):[]),
    ...(reading?.review&&panorama?['360评价中，哪些表现得到认可？']:[]),
    ...(x.path.length === 0 && question !== compareQuestion ? [compareQuestion] : []),
    ...suggested.filter(t=>t!==topic&&(!(example==='group'&&panorama)||['工作投入','出差与调配','近期变化'].includes(t))).map(questionFor),
  ]
  const prompts = (
    <div className="ix-prompts" aria-label="推荐问题">
      {visibleQuestions.map((question) => (
        <button key={question} disabled={!!pending} onClick={() => ask(question)}>
          {question} <I k="right" s={12} />
        </button>
      ))}
    </div>
  )
  return (<>
    {!presenting && toolbar(
        <div className="ix-head">
          <button type="button" className="lb-present" aria-pressed={presenting} onClick={()=>setPresenting(true)}>
            <I k="grid" s={15}/>汇报模式
          </button>
          <details className="ix-data">
            <summary>数据说明</summary>
            <div>
              <strong>
                {name} · {date}
              </strong>
              {example?<p>统计至 11 月末。折算饱和度按有效工时除以有效人日与 7 小时的乘积计算，核准加班单列。未来任务以计划日期标注，试排不改动排班记录。</p>:<>
                <p>工时变化使用有记录的完整月。轮岗与退休按各自计划期间统计。各项可查看口径和记录。</p>
                {r.notice && <p>{r.notice}</p>}
              </>}
            </div>
          </details>
          {current && (
            <button
              className="ix-regenerate"
              disabled={!!pending}
              onClick={() => run(current.view, 'regenerate', panel && !!current.view.question)}
            >
              <I k="restore" s={15} /> 重新生成
            </button>
          )}
          {topic !== '全景' && (
            <button onClick={home}>
              <I k="back" />
              返回全景
            </button>
          )}
        </div>
    )}
    <div
      className="ix"
      data-presenting={presenting}
      ref={top}
      data-topic={topic}
      data-generating={pending?.reason}
      data-generation={current?.generation}
    >
      {presenting && <div className="ix-report-bar">
        <strong>{name}</strong><span>{date}</span>
        <button type="button" onClick={()=>setPresenting(false)}><I k="x" s={18}/>退出汇报</button>
      </div>}
      {panel && (
        <aside className="hr-rail ai-panel ix-chat" aria-label="洞察对话">
          <div className="ai-panel-header">
            <div className="ai-panel-title"><img src={brand} width={20} alt="" />智询</div>
            <div className="ai-panel-header-actions">
              <button className="ai-header-btn" aria-label="新建对话" disabled={!!pending}
                onClick={() => {save([]); edit(''); focusChat()}}>
                <I k="newChat" />
              </button>
              <button className="ai-header-btn" aria-label="收起洞察对话" onClick={() => toggle(false)}>
                <I k="closePane" />
              </button>
            </div>
          </div>
          <small>
            {name} · {date}
          </small>
          <PortraitConversation native
            draft={draft}
            edit={edit}
            placeholder="输入当前画像的问题"
            busy={!!pending}
            submit={() => ask(draft)}
            cancel={stop}
            tools={<div className="hr-chat-tools"><span title={name}>{name}</span></div>}
          >
            <div className="hr-transcript">
              <div className="hr-chat" ref={log} role="log">
                <div className="hr-messages">
                  {past.map((v, j) => (
                    <div key={v.info.id}>
                      <PortraitTurn historical question={v.question} info={v.info} lines={v.stopped ? [v.reply, '已停止'] : [v.reply]}>
                        <div className="hw-chat">
                      <p>{v.question}</p>
                      <b>智询</b>
                      {v.reply && <p>{v.reply}</p>}
                        </div>
                      </PortraitTurn>
                      {v.stopped && (
                        <small>
                          已停止{' '}
                          <button disabled={!!pending} onClick={() => ask(v.question)}>
                            重试
                          </button>
                        </small>
                      )}
                    </div>
                  ))}
                  {pending?.discuss && pending.target.question && (
                    <PortraitTurn question={pending.target.question} info={demoInfo(pending)} running lines={[partial]}>
                    <div className="hw-chat">
                      <p>{pending.target.question}</p>
                      {partial || <Loading inline announce={false} />}
                    </div>
                    </PortraitTurn>
                  )}
                  {visibleQuestions.length > 0 && (
                    <ChatQuestions turn={pending?.id ?? past.at(-1)?.info.id}>{prompts}</ChatQuestions>
                  )}
                </div>
              </div>
            </div>
          </PortraitConversation>
        </aside>
      )}
      <div className="ix-main">
        {pending?.response===undefined && ((pending && pending.reason !== 'entry') || stack.length > 0 || current?.view.question) && (
          <div className="ix-state">
            <span>
              {pending ? (pending.target.question ?? pending.target.topic) : (current?.view.question ?? topic)}
            </span>
            {pending ? (
              <button onClick={stop}>停止</button>
            ) : (
              stack.length > 0 && (
                <button
                  onClick={() => {
                    const previous = stack.at(-1)
                    if (previous) restore(previous)
                    history(stack.slice(0, -1))
                  }}
                >
                  上一步
                </button>
              )
            )}
            <button onClick={home}>回到本期洞察</button>
          </div>
        )}
        {pending && pending.response===undefined ? (
          <div className="ix-canvas ix-generating">
            <Loading />
          </div>
        ) : (
          current && (
            <div className="ix-result" key={current.generation}>
              {panorama && <LeaderBrief key={example??'live'} x={x} name={name} report={r} cross={cross}
                evidence={open} enter={path=>{setPresenting(false); drillScope(path)}} navigate={tab=>goto(tab)}
                discuss={question=>question?ask(question):focusChat()} prompts={panel?null:prompts} example={example} visit={code=>{setPresenting(false);openEmployee(code)}} alternate={alternate}
                full={expandedReading} depth={depth} folded={folded} fold={fold} topics={showTopics}/>}
              {panorama && <button className="rd-details" aria-expanded={library}
                onClick={()=>setLibrary(!library)}>{library?'收起':'展开'}分析依据与专题 <I k="arrow" s={14}/></button>}
              {(!panorama || library) && <>
              <article className="ix-canvas" aria-label="智询洞察画布" data-cross-dimension={!!cross}>
                <section className="ix-summary">
                  <h3>{topic === '全景' ? '分析依据' : topic + ' · 智询总结'}</h3>
                  <ol>
                    {summary.map((line, i) => (
                      <li key={i}>
                        <em>{i + 1}</em>
                        <span>
                          <InsightNumbers text={line} />
                        </span>
                      </li>
                    ))}
                  </ol>
                  {!!x.published?.length && (
                    <dl className="portrait-results" aria-label="已发布标签">
                      {x.published.map((item, i) => (
                        <div key={i} title={'版本 ' + item.version}>
                          <dt>{item.label}</dt>
                          <dd>{item.value ?? '资料不足'}
                            {!!item.evidence?.length && <details><summary>查看依据 · v{item.version}</summary>{item.evidence.join(' · ')}</details>}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {r.notice && (
                    <p className="ix-notice">
                      <I k="report" s={16} />
                      {r.notice}
                    </p>
                  )}
                </section>
                {panorama && comparison && <Comparison view={comparison} enter={drillScope} show={()=>open({
                  title:'日均工时与折算饱和度', value:comparison.now.rate.toFixed(1),unit:'%',caption:comparison.now.key,tab:person?5:4,
                  details:['按有效工作日和每日 7 小时折算，仅作投入比较。',...comparison.series.map(m=>
                    m.key+' · '+m.hours+' 小时 / '+m.days+' 人日 · '+m.rate.toFixed(1)+'%')]
                })}/>}
                {!!x.tagAnalysis?.length && <TagAnalysis selected={insight.tagId} choose={insight.setTagId} x={x} enter={drillScope} employee={openEmployee} />}
                {plot && (
                  <QuestionChart plot={plot} showReading={!question} drill={(path) => drillScope(path, '工作投入')} />
                )}
                {cross ? (
                  <div className="ix-finds ix-cross" aria-label="跨维度总结">
                    {cross.groups.map((group) => (
                      <section key={group.name} data-watch={!!group.attention} data-change={group.icon === 'restore'}>
                        <header>
                          <h3><I k={group.icon} s={18} />{group.name}</h3>
                        </header>
                        {group.findings.map((item) => (
                          <div key={item.title}>
                            <strong className="ix-finding-title">{item.title}</strong>
                            <p><InsightNumbers text={item.text} /></p>
                            <nav className="ix-cross-links" aria-label={item.title + '的维度依据'}>
                              {item.dimensions.map((tab) => (
                                <button key={tab} onClick={() => goto(tab, true)} aria-label={'查看' + dimensions[tab] + '依据'}>
                                  {dimensions[tab]} <I k="right" s={12} />
                                </button>
                              ))}
                            </nav>
                          </div>
                        ))}
                      </section>
                    ))}
                  </div>
                ) : <div className="ix-finds">
                  {[
                    { name: '优势', icon: 'trend', items: r.pros },
                    { name: '变化', icon: 'restore', items: r.changes },
                    { name: '需关注', icon: 'pin', items: r.watch },
                  ].map((col, idx) => (
                    <section key={col.name} data-watch={idx === 2} data-change={idx === 1}>
                      <header>
                        <h3>
                          <I k={col.icon} s={18} />
                          {col.name}
                        </h3>
                      </header>
                      {!col.items.length && <p className="ix-empty">当前范围暂无足够的可核对记录。</p>}
                      {col.items.map((m, j) => (
                        <div key={j}>
                          <strong className="ix-finding-title">{m.title}</strong>
                          <button onClick={() => open(m.basis)}>
                            查看依据
                            {idx === 2 && <I k="right" s={12} />}
                          </button>
                          <p>{idx === 2 ? <InsightNumbers text={m.text} /> : m.text}</p>
                        </div>
                      ))}
                    </section>
                  ))}
                </div>}
              </article>
              {!panel && (!panorama || example) && (
                <section className="ix-follow">
                  <h3>继续追问</h3>
                  {prompts}
                </section>
              )}
              {r.cards.length > 0 && (
                <>
                  <h3 className="ix-section-title">重点关注</h3>
                  <div className="ix-grid" style={{ '--ix-count': r.cards.length } as CSSProperties}>
                    {r.cards.map((c) => (
                      <button key={c.title} className="ix-kpi" onClick={() => open(c)}>
                        <span>
                          {c.title} <I k="right" s={13} />
                        </span>
                        <strong data-long={c.value.length > 8}>
                          {c.value}
                          <small>{c.unit}</small>
                        </strong>
                        <small className={c.direction ? 'ix-delta' : undefined}>
                          {c.direction && <span aria-hidden="true">{c.direction === 'up' ? '↑' : '↓'}</span>}
                          {c.caption}
                        </small>
                        <Glyph item={c} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {(showStructure || charts.length > 0) && (
                <>
                  <h3 className="ix-section-title">核心图表</h3>
                  {showStructure && <Structure {...{ x, name, goto }} enter={drillScope} />}
                  {charts.length > 0 && (
                    <div className="ix-plots">
                      {charts.map((c) => (
                        <section key={c.title} className="ix-output">
                          <Chart item={c} onOpen={() => open(c)} />
                          {chartTopic(c, person) && (
                            <button
                              className="ix-text-button"
                              aria-label={'下钻生成 ' + c.title}
                              onClick={() => drill(c)}
                            >
                              <I k="spark" s={14} /> 下钻生成
                            </button>
                          )}
                        </section>
                      ))}
                    </div>
                  )}
                </>
              )}
              {!person && !x.path.length && topic === '全景' && x.units.length > 0 && (
                <section className="ix-units">
                  <header>
                    <h3>集团本部及各单位情况</h3>
                    <button onClick={() => expand(!expanded)}>
                      {expanded ? '收起明细' : '展开明细'}
                      <I k="arrow" />
                    </button>
                  </header>
                  <div>
                    {(x.units as Peer[]).map((u, i) =>
                      !u.label || !u.count || x.rollups?.some((v) => v.index === i) ? null : (
                        <button key={i} onClick={() => drillScope([i])}>
                          <b>{u.label}</b>
                          <span>
                            在册 {u.count} 人 {u.present != null && ' · 在岗 ' + u.present + ' 人'}
                          </span>
                          {expanded && <small>完整周人均 {u.hours == null ? '暂无记录' : u.hours + ' 小时'}</small>}
                          <I k="right" />
                        </button>
                      ),
                    )}
                  </div>
                </section>
              )}
              <section className="ix-explore">
                <h3>专题解读</h3>
                <div className="ix-topics">
                  {topics.map((t) => (
                    <button key={t} aria-pressed={topic === t} onClick={() => run({ topic: t }, 'topic')}>
                      {t}
                    </button>
                  ))}
                </div>
              </section>
              <footer>
                <button onClick={() => goto(0)}>
                  查看完整概览 <I k="right" />
                </button>
                <button onClick={() => goto(r.cards[0]?.tab ?? 1)}>
                  查看维度明细 <I k="right" />
                </button>
              </footer>
              </>}
            </div>
          )
        )}
      </div>
      {item && (
        <Evidence
          item={item}
          scope={name + ' · 截至 ' + date}
          close={() => open(undefined)}
          goto={goto}
          drill={chartTopic(item, person) ? () => drill(item) : undefined}
        />
      )}
    </div>
  </>)
}
