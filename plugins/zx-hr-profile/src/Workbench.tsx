import {WorkbenchViewport} from './WorkbenchZoom'
import {WorkPlanScope} from './WorkPriorities'
import { SnapshotProvider, type Entry } from './Scope'
import brand from './brand.png'
import { useState, useEffect, useRef } from 'react'
import { Home } from './Home'
import { RoleCatalog, type GroupV2 } from './PortraitSession'
import { OrganizationKnowledge, type Session } from './knowledge/OrganizationKnowledge'
import { AnalysisDemo as AnalysisEngine } from './AnalysisDemo'
import { I } from './Charts'
import { ChatQuestions } from './ChatQuestions'
import { Report } from './Report'
import { HoursCharts } from './HoursCharts'
import {
  useHours,
  HoursTools,
  HoursDate,
  HoursMenu,
  HoursOrg,
  Topics,
  HoursChat,
  hoursHint,
  type Hours,
} from './HoursControls'
import { intent } from './hours'
export { Report }
import {
  manager,
  positionTrack,
  education,
  employmentDates,
  toolsFor,
  type Focus,
  samples,
  dimensions,
  questionsFor,
  type ProfileQuestion,
  summary,
  resolveQuestion,
  staff,
  status,
  type Kind,
  type View,
  type Dimension,
} from './model'
function ProfileBackdrop() {
  return (
    <svg className="hr-skyline" viewBox="0 0 260 116" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill="currentColor"
        opacity=".10"
        d="M0 68h14V56h12v13h8V40l19-5v38h7V54h12v21h32v24h55V70h23V52h12v30h13V46l20 6v23h10V64h23v52H0Z"
      />
      <path
        fill="currentColor"
        opacity=".17"
        d="M0 116V48l24 9v59m4 0V78h16V65l23-8v59m116 0V79l14-5v42m5 0V59l11-4v61m4 0V35l14-7 10 8v80m4 0V71l15-4v49"
      />
      <path
        stroke="currentColor"
        fill="none"
        strokeWidth="1.1"
        opacity=".27"
        d="M5 57v52m5-50v50m5-48v48m5-46v46m29-39v38m5-40v40m5-42v42m5-43v43m157-70v65m5-67v67m5-70v70m5-67v67m-28-42v44m43-30v34m5-35v35"
      />
    </svg>
  )
}
type Fact = readonly [string, string]
function ProfileGroup({ icon, title, rows }: { icon: string; title: string; rows: readonly Fact[] }) {
  return (
    <div className="hr-group">
      <h3>
        <I k={icon} s={18} />
        {title}
      </h3>
      {rows.map(([label, value]) => (
        <div className="kv" key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  )
}
function Identity({ emp, board }: { emp: boolean; board: boolean }) {
  const total = staff.reduce((n, [, count]) => n + count, 0)
  const metrics = emp
    ? [
        ['集团工龄', '5 年 3 个月'],
        ['现岗年限', '2 年 3 个月'],
      ]
    : [
        ['在册人数', total + ' 人'],
        ['下设团队', staff.length + ' 个'],
      ]
  return (
    <section className="identity" aria-label="对象资料" data-board={board}>
      <div className="who">
        <ProfileBackdrop />
        <div className="avatar">
          {emp ? (
            <svg role="img" aria-label="林澈头像" viewBox="0 0 96 96">
              <path fill="#bcd6f8" d="M0 0h96v96H0z" />
              <path fill="#eab590" d="M37 50h22v24H37z" />
              <path
                fill="#ffd6b8"
                d="M28 31c0-26 40-26 40 0v11c5-4 6 8-1 8-1 8-12 15-19 15S30 58 29 50c-7-2-6-14-1-8z"
              />
              <path fill="#233956" d="M28 44c-7-21 0-32 16-34q15-3 20 7 10 4 4 27l-5-14-6-6q-6 9-23 9l-3 12z" />
              <path
                stroke="#603d32"
                strokeWidth="2.2"
                d="M39 41v2m18-2v2m-13 11q4 2 8 0"
                strokeLinecap="round"
                fill="none"
              />
              <path fill="#25497d" d="M5 96q3-21 31-26l12 5 12-5q28 5 31 26z" />
              <path fill="#fff" d="M34 68l14 7 14-7-7 28H41z" />
              <path fill="#4076c1" d="M43 78l5-3 5 3-3 5 3 13H43l3-13z" />
            </svg>
          ) : (
            <I k="org" s={44} />
          )}
        </div>
        <div>
          <h2>{emp ? samples.员工.name : samples.组织.name}</h2>
          {emp && <p>业务分析师</p>}
        </div>
      </div>
      <div className="hr-stats">
        {metrics.map(([label, value]) => (
          <div className="hr-stat" key={label}>
            <span>{label}</span>
            <b>{value.split(/(\d+)/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part.trim()))}</b>
          </div>
        ))}
      </div>
      <div className="hr-facts">
        {emp ? (
          <>
            <ProfileGroup
              title="任职信息"
              icon="work"
              rows={[
                ['所在部门', samples.组织.name],
                ['所在团队', '交付组'],
                ['直属上级', manager],
                ['现任职级', '专业四级'],
                ...(board ? [positionTrack] : []),
              ]}
            />
            <ProfileGroup title="教育背景" icon="degree" rows={education} />
            {board && <ProfileGroup title="任职时间" icon="calendar" rows={employmentDates} />}
          </>
        ) : (
          <>
            <ProfileGroup
              title="组织信息"
              icon="org"
              rows={[
                ['上级组织', '业务中心'],
                ['部门负责人', manager],
                ['在岗人数', status[0][1] + ' 人'],
              ]}
            />
            <div className="hr-group">
              <h3>
                <I k="tree" s={18} />
                团队构成
              </h3>
              {staff.map(([name, count, index]) => (
                <div className="hr-team" key={name}>
                  <div className="kv">
                    <span>{name}</span>
                    <b>{count} 人</b>
                  </div>
                  <div className="hr-ratio">
                    <i
                      style={{
                        width: (count / total) * 100 + '%',
                        background: index === 0 ? 'var(--blue)' : 'var(--jade)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
function LinkedReading({ dim, kind, show }: { dim: Dimension; kind: Kind; show: (dim: Dimension) => void }) {
  const [headline, detail] = summary(dim, kind)
  const [cursor, advance] = useState(0)
  const complete = cursor >= detail.length
  // Reveal the local result. Skip animation for reduced motion and cancel on navigation.
  useEffect(() => {
    if (complete) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      advance(detail.length)
      return
    }
    const start = performance.now()
    let frame: number
    function reveal(now: number) {
      const next = Math.min(detail.length, Math.ceil(Math.max(0, now - start) / 28))
      advance(next)
      if (next < detail.length) frame = requestAnimationFrame(reveal)
    }
    frame = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(frame)
  }, [complete, detail])
  return (
    <section className="hr-linked" aria-label={dim + '解读'} aria-busy={!complete}>
      <div>
        <I k="sparkle" s={19} />
        {dim}解读{!complete && <button onClick={() => advance(detail.length)}>全部显示</button>}
      </div>
      <strong>{headline}</strong>
      <p>{detail.slice(0, cursor)}</p>
      <button onClick={() => show(dim)}>
        查看{dim}
        <I k="right" s={15} />
      </button>
    </section>
  )
}
export function Assistant({
  hours,
  reading,
  clearReading,
  kind,
  view,
  board,
  open,
  hide,
  show,
}: {
  hours?: Hours
  kind: Kind
  view: View
  board: boolean
  open: boolean
  hide: () => void
  reading: Dimension | null
  clearReading: () => void
  show: (view: View, focus?: Focus) => void
}) {
  const [draft, edit] = useState('')
  const [error, warn] = useState('')
  const [turns, setTurns] = useState<ProfileQuestion[]>([])
  const history = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const chat = history.current
    if (chat)
      chat.scrollTop = hours
        ? 0
        : reading
          ? (chat.querySelector<HTMLElement>('.hr-linked')?.offsetTop ?? 0)
          : turns.length
            ? chat.scrollHeight
            : 0
  }, [turns, view, board, open, reading, hours?.turn])
  if (board) return null
  const subject = reading ?? view
  const overview = subject === '全部信息' || subject === '概览'
  const last = turns[turns.length - 1]
  const questions = questionsFor(kind, subject).filter(
    ({ question }) => reading || overview || question !== last?.question,
  )
  function ask(item: ProfileQuestion) {
    setTurns((items) => [...items, item])
    warn('')
    show(item.view, item.focus)
  }
  function submit() {
    if (!draft.trim()) return
    if (hours) {
      const action = intent(draft)
      if (action) {
        hours.run(action, draft.trim())
        edit('')
        warn('')
        return
      }
      if (!/^(概览|全部信息|组织结构|人员配置|组织能力)$/.test(draft.trim())) {
        warn('请询问本期工时、换图、团队对比或保存专题。')
        return
      }
    }
    const item = resolveQuestion(kind, draft)
    if (!item) {
      warn('未找到对应维度，请换个问法。')
      return
    }
    edit('')
    ask(item)
  }
  return (
    <aside id="hr-inspector" className="ai-panel hr-rail" hidden={!open}>
      <div className="ai-panel-header">
        <div className="ai-panel-title">
          <img width={20} src={brand} alt="" />
          智询
        </div>
        <div className="ai-panel-header-actions">
          <button
            className="ai-header-btn"
            aria-label="新建对话"
            title="新建对话"
            onClick={() => {
              hours?.clear()
              clearReading()
              setTurns([])
              warn('')
              edit('')
              input.current?.focus()
            }}
          >
            <I k="newChat" s={16} />
          </button>
          <button className="ai-header-btn" aria-label="收起智询" title="收起智询" onClick={hide}>
            <I k="closePane" s={16} />
          </button>
        </div>
      </div>
      <div className="hr-chat" ref={history}>
        {hours ? (
          <HoursChat h={hours} />
        ) : (
          <>
            {turns.length === 0 ? (
              reading ? null : (
                <div className="ai-chat-empty">
                  <div className="ai-chat-empty-title">
                    {overview ? '让 AI 帮你读懂' + kind + '画像' : '让 AI 帮你分析' + view}
                  </div>
                  {overview && (
                    <div className="ai-chat-empty-body">
                      {kind === '员工' ? '查看关键历练、项目成果与工作投入' : '了解团队构成、人员配置与工时变化'}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div role="log">
                {turns.map(({ question, view: target, focus }, index) => {
                  const [title, detail] = focus ? [focus.title, focus.detail] : summary(target, kind)
                  return (
                    <div key={index} className="hr-turn">
                      <p>{question}</p>
                      <strong>{title}</strong>
                      <p>{detail}</p>
                      <button onClick={() => show(target, focus)}>
                        查看{target}
                        <I k="right" s={14} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
            {reading && <LinkedReading key={reading} dim={reading} kind={kind} show={show} />}
            <ChatQuestions turn={turns.length || reading || undefined}>
              <div className="ai-starter-list" role="group" aria-label={subject + '常用问题'}>
                {questions.map((item) => (
                  <button className="ai-starter" key={item.question} onClick={() => ask(item)}>
                    {item.question}
                  </button>
                ))}
              </div>
            </ChatQuestions>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        className="ai-input-box"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <textarea
          ref={input}
          aria-label="输入画像问题"
          rows={2}
          placeholder={
            hours ? hoursHint(hours) : overview ? '输入你想了解的' + kind + '画像问题' : '询问' + subject + '相关问题'
          }
          maxLength={240}
          value={draft}
          onChange={(e) => {
            edit(e.target.value)
            warn('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="ai-input-footer">
          <I k={kind === '员工' ? 'user' : 'org'} s={16} />
          {samples[kind].name}
          <button className="ai-send-btn" type="submit" aria-label="提问" disabled={!draft.trim()}>
            <I k="send" s={23} />
          </button>
        </div>
      </form>
    </aside>
  )
}
type PortraitProps = {
  kind: Kind
  board: boolean
  setBoard: (b: boolean) => void
  back: () => void
}
export function Portrait({ kind, board, setBoard, back }: PortraitProps) {
  const [{ view, focus }, select] = useState<{ view: View; focus?: Focus }>({ view: '概览' })
  const [rail, toggle] = useState(false)
  const [reading, setReading] = useState<Dimension | null>(null)
  function read(dim: Dimension | null) {
    setReading(dim)
    if (dim) toggle(true)
  }

  const emp = kind === '员工'
  const ai = !board
  const selected = board ? '全部信息' : view

  const commands = toolsFor(kind, view)
  const options: View[] = ['概览', ...dimensions[kind], '全部信息']
  const canvas = useRef<HTMLElement>(null)
  const time = ai && !emp && view === '工时投入'
  const h = useHours(time, canvas, () => toggle(true))
  function closeOverlay() {
    if ((canvas.current?.closest('.hr-container')?.clientWidth ?? 0) <= 920) toggle(false)
  }
  function show(next: View, tool?: Focus) {
    closeOverlay()
    setReading(null)
    if (!emp && next === '工时投入' && tool) h.run(tool.visual === 'comparison' ? 'weekly' : 'both', tool.title)
    select({ view: next, focus: tool })
    if (canvas.current) canvas.current.scrollTop = 0
  }
  function switchBoard() {
    setReading(null)
    select({ view: '概览' })
    setBoard(!board)
    if (canvas.current) canvas.current.scrollTop = 0
  }
  return (
    <section className="hr-container" data-hours={time || undefined}>
      <header className="hr-ribbon">
        <div className="ribbon-tabs">
          <button className="hr-back" aria-label="返回首页" title="返回首页" onClick={back}>
            <I k="back" s={18} />
          </button>
          <button className="hr-board" aria-pressed={board} onClick={switchBoard}>
            传统看板
            <span aria-hidden="true" />
          </button>
          {time && <HoursDate h={h} />}
        </div>
        {ai && (
          <nav className="ribbon-body" aria-label="画像功能">
            <div className="ribbon-group">
              <div className="ribbon-group-items">
                <button
                  className={'rb-big ai-entry' + (rail ? ' active' : '')}
                  aria-expanded={rail}
                  aria-controls="hr-inspector"
                  onClick={() => toggle(!rail)}
                >
                  <span className="rb-big-icon">
                    <img src={brand} width={24} alt="" />
                  </span>
                  智询
                </button>
                {time ? (
                  <HoursTools h={h} />
                ) : (
                  commands.map(({ name, icon, view: target, focus: action }) => {
                    const active = action === focus && selected === target
                    return (
                      <button
                        key={name}
                        className={'rb-big ai-entry' + (active && action ? ' active' : '')}
                        aria-pressed={active}
                        onClick={() => show(target, action)}
                      >
                        <span className="rb-big-icon">
                          <I k={icon} s={22} />
                        </span>
                        {name}
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </nav>
        )}
      </header>
      <div className="hr-stage">
        {time && <HoursMenu h={h} />}
        <Assistant
          hours={time ? h : undefined}
          reading={reading}
          clearReading={() => setReading(null)}
          kind={kind}
          view={view}
          board={board}
          open={rail}
          hide={() => toggle(false)}
          show={show}
        />
        <main ref={canvas} className="hr-content" aria-label={kind + '画像'}>
          {time ? (
            <>
              <div className="hw-top">
                <HoursOrg h={h} />
                <nav className="hw-tabs" aria-label="画像维度">
                  {options.map((d) => (
                    <button key={d} aria-pressed={selected === d} onClick={() => show(d)}>
                      {d}
                    </button>
                  ))}
                </nav>
                <Topics h={h} />
              </div>
              {(h.message || h.error) && (
                <div role={h.error ? 'alert' : 'status'} className="hw-toast">
                  <I k={h.error ? 'x' : 'check'} />
                  {h.error || h.message}
                  <button aria-label="关闭提示" onClick={h.dismiss}>
                    <I k="x" s={18} />
                  </button>
                </div>
              )}
              <div className="hw-body">
                <HoursCharts {...h} />
              </div>
            </>
          ) : (
            <>
              {(ai || emp) && <Identity emp={emp} board={board} />}
              <div className="hr-canvas">
                {ai && (
                  <nav className="hr-dimensions" aria-label="画像维度">
                    {options.map((d) => (
                      <button
                        key={d}
                        className={'ribbon-tab' + (selected === d ? ' active' : '')}
                        aria-pressed={selected === d}
                        onClick={() => show(d)}
                      >
                        {d}
                      </button>
                    ))}
                  </nav>
                )}
                <Report
                  reading={reading}
                  onReading={read}
                  kind={kind}
                  view={selected}
                  board={board}
                  focus={ai ? focus : undefined}
                  show={show}
                />
              </div>
            </>
          )}
        </main>
      </div>
    </section>
  )
}
export function Workbench({ exit, entry }: { exit: () => void; entry: Entry }) {
  const [engine, setEngine] = useState<{group?: GroupV2;session:Session}>()
  const [catalogOpen, showCatalog] = useState(false)
  const theme = () => document.body.hasAttribute('data-ds-dark-theme')
  const [dark, setDark] = useState(theme)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(theme()))
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    setDark(theme())
    return () => obs.disconnect()
  }, [])
  return (
    <SnapshotProvider entry={entry}><WorkPlanScope>
      <WorkbenchViewport dark={dark}>
        {engine ? <>
          <AnalysisEngine back={()=>setEngine(undefined)} openCatalog={engine.group ? ()=>showCatalog(true) : undefined}
            organization={engine.group && <OrganizationKnowledge group={engine.group} session={engine.session}/>}/>
          {catalogOpen && engine.group && <RoleCatalog catalog={engine.group.catalog} back={()=>showCatalog(false)}/>}
        </> : <Home exit={exit} engine={group=>setEngine({group,session:{standards:new Map()}})}/>}
      </WorkbenchViewport>
    </WorkPlanScope></SnapshotProvider>
  )
}
