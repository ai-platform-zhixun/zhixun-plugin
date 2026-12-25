import type { CSSProperties } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Data, Peer } from './analysis'
import { I } from './Charts'
import { PortraitConversation } from './PortraitConversation'
import { canComplete, insightQuestions, insightReport, insightTopics, type Indicator } from './insight-page'

export type InsightState = {
  active: boolean
  setInsights: (v: boolean) => void
  topic: string
  setTopic: (v: string) => void
}

type Props = {
  x: Data
  name: string
  insight: InsightState
  goto: (i: number) => void
  enter: (path: number[]) => void
}
type Turn = { question: string; reply: string; topic: string; stopped?: boolean }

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
}: {
  item: Indicator
  scope: string
  close: () => void
  goto: (n: number) => void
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
        <div className="ix-facts">
          <p>{scope}</p>
          {item.details.map((v, i) => (
            <p key={i}>{v}</p>
          ))}
        </div>
        <footer>
          <button onClick={close}>返回洞察</button>
          <button className="ix-primary" onClick={() => goto(item.tab)}>
            查看维度明细 <I k="right" />
          </button>
        </footer>
      </div>
    </dialog>
  )
}

const patterns: [RegExp, string][] = [
  [/编制|缺员|缺编|缺多少|缺人/, '编制与缺口'],
  [/轮岗|退休|备份|接续|交接/, '接续与备份'],
  [/工时|投入|饱和|加班|同岗|工作时间/, '工作投入'],
  [/360|考核|绩效/, '考核与 360'],
  [/经历|转岗|任职/, '岗位经历'],
  [/培训|培养|课程/, '能力培养'],
  [/项目|成果|重点工作|跟进|研究/, '重点工作'],
  [/近期|变化/, '近期变化'],
]
export function InsightPage({ x, name, insight, goto, enter }: Props) {
  const person = !!x.person
  const full = canComplete(x)
  const topics = insightTopics(person)
  const topic = topics.includes(insight.topic) ? insight.topic : '全景'
  const [item, open] = useState<Indicator>()
  const [panel, toggle] = useState(false)
  const [draft, edit] = useState('')
  const [past, save] = useState<Turn[]>([])
  const [progress, update] = useState<Turn>()
  const [stack, history] = useState<string[]>([])
  const [expanded, expand] = useState(false)
  const [start, origin] = useState(topic)
  const timer = useRef<number>()
  const top = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const r = useMemo(() => insightReport(x, topic, full), [x, topic, full])
  const suggested = (
    person
      ? ['重点工作', '考核与 360', '工作投入', '岗位经历', '能力培养']
      : ['工作投入', '接续与备份', '编制与缺口', '重点工作', '能力培养']
  )
    .filter((t) => t !== topic)
    .slice(0, 3)
  const asked = stack.length ? past.filter((t) => !t.stopped && t.topic === topic).at(-1) : undefined
  const scroll = () => top.current?.closest('.hr-content')?.scrollTo(0, 0)
  useEffect(() => () => window.clearInterval(timer.current), [])
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [progress, past, panel])
  function clear() {
    window.clearInterval(timer.current)
    update(undefined)
    save([])
    history([])
    edit('')
    open(undefined)
    toggle(false)
  }
  function choose(t: string) {
    clear()
    origin(t)
    insight.setTopic(t)
    scroll()
  }
  function stop() {
    window.clearInterval(timer.current)
    if (progress) save((list) => [...list, { ...progress, stopped: true }])
    update(undefined)
  }
  function ask(value: string) {
    const question = value.trim()
    if (!question) return
    stop()
    toggle(true)
    scroll()
    edit('')
    const preset = topics.find((t) => insightQuestions[t] === question)
    const dest = preset ?? patterns.find(([re, t]) => topics.includes(t) && re.test(question))?.[1]
    if (!dest || /工资|薪酬|健康|家庭|离职风险|淘汰|排名|性格/.test(question)) {
      save((list) => [
        ...list,
        { question, topic: '', reply: '本页仅演示当前对象的固定问题。请点选下方问题，或切换关注主题。' },
      ])
      return
    }
    const next = insightReport(x, dest, full)
    const answer = [next.notice, ...next.lines, next.watch[0]?.text].filter(Boolean).join('\n')
    let at = 0
    update({ question, topic: dest, reply: '' })
    timer.current = window.setInterval(() => {
      at += 5
      if (at < answer.length) {
        update({ question, topic: dest, reply: answer.slice(0, at) })
        return
      }
      window.clearInterval(timer.current)
      update(undefined)
      save((list) => [...list.slice(-19), { question, topic: dest, reply: answer }])
      history((list) => [...list.slice(-19), topic])
      insight.setTopic(dest)
      open(undefined)
    }, 52)
  }
  const turns = progress ? [...past, progress] : past
  const prompts = (
    <div className="ix-prompts">
      {suggested.map((t) => (
        <button key={t} onClick={() => ask(insightQuestions[t])}>
          {insightQuestions[t]} <I k="right" s={12} />
        </button>
      ))}
    </div>
  )
  return (
    <div className="ix" ref={top} data-topic={topic}>
      {panel && (
        <aside className="hr-rail ai-panel ix-chat">
          <header>
            <b>
              <I k="spark" /> 智询
            </b>
            <button aria-label="收起洞察对话" onClick={() => toggle(false)}>
              <I k="closePane" />
            </button>
          </header>
          <small>
            {name} · {x.date}
          </small>
          <PortraitConversation
            draft={draft}
            edit={edit}
            placeholder="输入当前画像的问题"
            busy={!!progress}
            submit={() => ask(draft)}
            cancel={stop}
            tools={<span>固定问答</span>}
          >
            <div className="hr-transcript">
              <div className="hr-chat" ref={log} role="log">
                <div className="hr-messages">
                  {turns.map((v, j) => (
                    <div key={j} className="hw-chat">
                      <p>{v.question}</p>
                      <b>智询</b>
                      <p>{v.reply || (!v.stopped ? '正在核对当前范围' : '')}</p>
                      {v.stopped && (
                        <small>
                          已停止 <button onClick={() => ask(v.question)}>重试</button>
                        </small>
                      )}
                    </div>
                  ))}
                  {prompts}
                </div>
              </div>
            </div>
          </PortraitConversation>
        </aside>
      )}
      <div className="ix-main">
        <div className="ix-head">
          <h2>智询洞察</h2>
          <span>
            {name}
            {person ? ' · ' + String(x.person?.基本信息.登记岗位 ?? '') : ''}
          </span>
          <details className="ix-data">
            <summary>数据说明</summary>
            <div>
              <strong>
                {name} · {x.date}
              </strong>
              <p>工时变化使用有记录的完整月。轮岗与退休按各自计划期间统计。各项可查看口径和记录。</p>
              {r.notice && <p>{r.notice}</p>}
            </div>
          </details>
          {topic !== '全景' && (
            <button onClick={() => choose('全景')}>
              <I k="back" />
              返回全景
            </button>
          )}
        </div>
        {(progress || stack.length > 0) && (
          <div className="ix-state" role="status">
            <span>
              {progress ? '上一步结果，正在更新 · ' + progress.question : '正在看 · ' + (asked?.question ?? topic)}
            </span>
            {progress ? (
              <button onClick={stop}>停止</button>
            ) : (
              <button
                onClick={() => {
                  history(stack.slice(0, -1))
                  insight.setTopic(stack.at(-1)!)
                }}
              >
                上一步
              </button>
            )}
            <button onClick={() => choose(start)}>回到本期洞察</button>
          </div>
        )}
        <div className="ix-result" aria-busy={!!progress} key={topic + full}>
          <section className="ix-summary">
            <h3>{topic === '全景' ? '智询总结' : topic + ' · 智询总结'}</h3>
            <ol>
              {r.lines.map((line, i) => (
                <li key={i}>
                  <em>{i + 1}</em>
                  <span>
                    {line
                      .split(/(\d[\d,.]*%?(?: 万)? ?(?:人|个|小时|分钟|个月|项|次|分|学时)|\d+\.\d+%)/g)
                      .map((part, k) => (k % 2 ? <b key={k}>{part}</b> : part))}
                  </span>
                </li>
              ))}
            </ol>
            {r.notice && (
              <p className="ix-notice">
                <I k="report" s={16} />
                {r.notice}
              </p>
            )}
          </section>
          {(r.pros.length > 0 || r.watch.length > 0) && (
            <div className="ix-finds">
              {[
                { name: '优势', icon: 'trend', items: r.pros },
                { name: '需要关注的问题', icon: 'pin', items: r.watch },
              ].map((col, idx) =>
                !col.items.length ? null : (
                  <section key={col.name} data-watch={!!idx}>
                    <header>
                      <h3>
                        <I k={col.icon} s={18} />
                        {col.name}
                      </h3>
                    </header>
                    {col.items.map((m, j) => (
                      <div key={j}>
                        <b>{m.title}</b>
                        <button onClick={() => open(m.basis)}>查看依据</button>
                        <p>{m.text}</p>
                      </div>
                    ))}
                  </section>
                ),
              )}
            </div>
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
                    <small>{c.caption}</small>
                    <Glyph item={c} />
                  </button>
                ))}
              </div>
            </>
          )}
          {r.charts.length > 0 && (
            <>
              <h3 className="ix-section-title">核心图表</h3>
              <div className="ix-plots">
                {r.charts.map((c) => (
                  <Chart key={c.title} item={c} onOpen={() => open(c)} />
                ))}
              </div>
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
                    <button key={i} onClick={() => enter([i])}>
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
                <button key={t} aria-pressed={topic === t} onClick={() => choose(t)}>
                  {t}
                </button>
              ))}
            </div>
            {!panel && prompts}
          </section>
          <footer>
            <button onClick={() => goto(0)}>
              查看完整概览 <I k="right" />
            </button>
            <button onClick={() => goto(r.cards[0]?.tab ?? 1)}>
              查看维度明细 <I k="right" />
            </button>
          </footer>
        </div>
      </div>
      {item && <Evidence item={item} scope={name + ' · 截至 ' + x.date} close={() => open(undefined)} goto={goto} />}
    </div>
  )
}
