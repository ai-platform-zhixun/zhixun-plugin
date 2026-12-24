import brand from './brand.png'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Home } from './Home'
import {
  I,
  Bars,
  Ring,
  Plot,
  Cal,
  Contrast,
  Career,
  Evidence,
  Outcomes,
  Info,
  Summary,
  Tiles,
} from './Charts'
import {
  manager,
  positionTrack,
  education,
  employmentDates,
  samples,
  dimensions,
  prompts,
  summary,
  matchQuestion,
  staff,
  jobs,
  status,
  work,
  tenure,
  moves,
  weekly,
  person,
  type View,
  type Kind,
  type Metric,
} from './model'

const totals: Metric[] = [
  ['在册人数', '24', '与上期持平'],
  ['在岗人数', '21', '占比 87.5%'],
  ['出差人数', '2', '占比 8.3%'],
  ['休假人数', '1', '占比 4.2%'],
  ['近四周人均周工时', '42 小时', '↑ 2 小时　较前四周'],
  ['工时统计人数', '22', '连续八周记录完整'],
]
const ptotals: Metric[] = [
  ['集团工龄', '5 年 3 个月', '2021 年 9 月入职'],
  ['现岗年限', '2 年 3 个月', '2024 年 9 月转岗'],
  ['牵头工作', '2 项', '本年累计'],
  ['参与工作', '4 项', '本年累计'],
  ['近三年获奖', '3 项', '含团队奖 1 项'],
  ['近四周平均周工时', '41 小时', '↑ 1 小时　较前四周'],
]
const hours: Metric[] = [
  ['人均周工时增幅', '+5.0%', '近四周对比前四周'],
  ['每周新增工时', '44 小时', '按同一批 22 人计算'],
  ['交付组周工时峰值', '46.6 小时', '11 月 30 日当周'],
  ['运行组人均周工时', '40 小时', '连续四周持平'],
]
function Grid({ children, cls = '' }: { children: ReactNode; cls?: string }) {
  return <div className={'hr-grid ' + cls}>{children}</div>
}
function Content({ view, kind, count, ai }: { view: View; kind: Kind; count: number; ai: boolean }) {
  const emp = kind === '员工'
  const head = <Tiles items={emp ? ptotals.slice(2) : totals.slice(0, 4)} />
  const team = <Ring title="组织结构" items={staff} />
  const attendance = <Ring title="人员状态" items={status} />
  const experience = <Bars title="重点工作" items={work} sub="有经验人数" icon="work" />
  const positions = <Bars title="岗位分布" items={jobs} sub="24 人" icon="people" />
  const tenureBars = <Bars title="任职年限" items={tenure} sub="24 人" icon="clock" />
  const changes = <Bars title="人员变动" items={moves} sub="本年累计" icon="user" />
  const plot = <Plot emp={emp} count={count} />
  const calendar = <Cal count={count} />
  switch (view) {
    case '组织结构':
      return (
        <>
          {head}
          <Grid>
            {team}
            {changes}
          </Grid>
          <Grid>
            {positions}
            {tenureBars}
          </Grid>
        </>
      )
    case '人员配置':
      return (
        <>
          {head}
          <Grid>
            {attendance}
            {positions}
          </Grid>
          <Grid>
            {tenureBars}
            {changes}
          </Grid>
        </>
      )
    case '组织能力':
      return (
        <>
          <Grid>
            {experience}
            {positions}
          </Grid>
          <Grid>
            {tenureBars}
            {team}
          </Grid>
        </>
      )
    case '工时投入':
      return (
        <>
          <Tiles items={hours} />
          <Grid cls="chartpair">
            {plot}
            {calendar}
          </Grid>
          <Contrast count={count} />
        </>
      )
    case '基本信息':
      return (
        <>
          <Tiles items={ptotals.slice(0, 2)} />
          <Info />
          <Career />
        </>
      )
    case '关键历练':
      return (
        <>
          <Career />
          <Outcomes />
          <Evidence />
        </>
      )
    case '能力素质':
      return (
        <>
          <Evidence />
          <Outcomes />
          <Career />
        </>
      )
    case '成就信息':
      return (
        <>
          {head}
          <Outcomes />
          <Evidence />
        </>
      )
    case '工作投入':
      return (
        <>
          <Tiles
            items={[
              ptotals[5],
              ['前四周平均周工时', '40 小时', '10 月 26 日至 11 月 22 日'],
              ['部门平均周工时', '42 小时', '近四周'],
              ['最近一周', '39 小时', '12 月 14 日当周'],
            ]}
          />
          {plot}
        </>
      )
    case '全部信息':
      if (emp)
        return (
          <>
            {head}
            {!ai && <Outcomes />}
            <Career />
            <Grid cls="chartpair">
              {plot}
              <Evidence />
            </Grid>
          </>
        )
      if (ai)
        return (
          <>
            {head}
            <Grid>
              {team}
              {positions}
            </Grid>
            <Grid>
              {experience}
              {plot}
            </Grid>
          </>
        )
      return (
        <>
          <Grid cls="overview">
            <Tiles items={totals} />
            {plot}
            {calendar}
          </Grid>
          <Grid>
            {team}
            {attendance}
          </Grid>
          <Grid cls="four">
            {experience}
            {positions}
            {tenureBars}
            {changes}
          </Grid>
        </>
      )
  }
}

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
    ? [ptotals[0], ptotals[1]]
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
              <path
                fill="#233956"
                d="M28 44c-7-21 0-32 16-34q15-3 20 7 10 4 4 27l-5-14-6-6q-6 9-23 9l-3 12z"
              />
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
            <b>
              {value.split(/(\d+)/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part.trim()))}
            </b>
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
                ['在岗人数', totals[1][1] + ' 人'],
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
function Assistant({ kind, hide, show }: { kind: Kind; hide: () => void; show: (v: View) => void }) {
  const [draft, edit] = useState('')
  const [error, warn] = useState('')
  const [turns, setTurns] = useState<{ question: string; view: View }[]>([])
  const history = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [turns])
  function ask(text: string) {
    const question = text.trim()
    if (!question) return
    const view = matchQuestion(kind, question)
    if (!view) {
      warn('未找到对应维度，请换个问法。')
      return
    }
    setTurns((items) => [...items, { question, view }])
    warn('')
    edit('')
    show(view)
  }
  return (
    <>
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
        {turns.length === 0 ? (
          <div className="ai-chat-empty">
            <div className="ai-chat-empty-title">让 AI 帮你读懂{kind}画像</div>
            <div className="ai-chat-empty-body">
              {kind === '员工' ? '查看关键历练、项目成果与工作投入' : '了解团队构成、人员配置与工时变化'}
            </div>
            <div className="ai-starter-list">
              {dimensions[kind].map((d) => (
                <button className="ai-starter" key={d} onClick={() => ask(prompts[d][0])}>
                  {prompts[d][0]}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div role="log">
            {turns.map(({ question, view }, index) => (
              <div key={index} className="hr-turn">
                <p>{question}</p>
                <strong>{summary(view, kind)[0]}</strong>
                <p>{summary(view, kind)[1]}</p>
                <button onClick={() => show(view)}>
                  查看{view}
                  <I k="right" s={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        className="ai-input-box"
        onSubmit={(e) => {
          e.preventDefault()
          ask(draft)
        }}
      >
        <textarea
          ref={input}
          aria-label="输入画像问题"
          rows={2}
          placeholder={'输入你想了解的' + kind + '画像问题'}
          maxLength={240}
          value={draft}
          onChange={(e) => {
            edit(e.target.value)
            warn('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              ask(draft)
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
    </>
  )
}
type Mode = 'AI 总结' | 'AI 趋势' | 'AI 对比' | '维度'
type PortraitProps = {
  kind: Kind
  board: boolean
  setBoard: (b: boolean) => void
  back: () => void
  change: (k: Kind) => void
}
export function Portrait({ kind, board, setBoard, back, change }: PortraitProps) {
  const [mode, setMode] = useState<Mode>('AI 总结')
  const [view, setView] = useState<View>('全部信息')
  const [rail, toggle] = useState(true)
  const [count, period] = useState(8)
  const emp = kind === '员工'
  const ai = !board
  const scoped = ai && (mode === 'AI 趋势' || mode === 'AI 对比')
  const selected = board ? '全部信息' : view
  const [title, detail] = summary(selected, kind)
  const options: View[] = ['全部信息', ...dimensions[kind]]
  const canvas = useRef<HTMLElement>(null)
  function closeOverlay() {
    if ((canvas.current?.closest('.hr-container')?.clientWidth ?? 0) <= 920) toggle(false)
  }
  useEffect(closeOverlay, [])
  function show(v: View, action: Mode = v === '全部信息' ? 'AI 总结' : '维度') {
    closeOverlay()
    setBoard(false)
    setView(v)
    setMode(action)
    if (canvas.current) canvas.current.scrollTop = 0
  }
  const commands: [string, string, View, Mode][] = [
    ['AI 总结', 'report', '全部信息', 'AI 总结'],
    ['AI 趋势', 'trend', emp ? '工作投入' : '工时投入', 'AI 趋势'],
    ['AI 对比', 'compare', emp ? '工作投入' : '工时投入', 'AI 对比'],
    emp ? ['AI 历练梳理', 'work', '关键历练', '维度'] : ['AI 结构分析', 'tree', '组织结构', '维度'],
    emp ? ['AI 成果盘点', 'medal', '成就信息', '维度'] : ['AI 人员盘点', 'people', '人员配置', '维度'],
    ['AI 能力分析', 'sparkle', emp ? '能力素质' : '组织能力', '维度'],
  ]
  return (
    <section className="hr-container">
      <header className="hr-ribbon">
        <div className="ribbon-tabs">
          <button className="hr-back" aria-label="返回首页" title="返回首页" onClick={back}>
            <I k="back" s={18} />
          </button>
          {(['员工', '组织'] as const).map((k) => (
            <button
              key={k}
              className={'ribbon-tab ' + (kind === k ? 'ribbon-tab-file' : '')}
              aria-pressed={kind === k}
              onClick={() => change(k)}
            >
              {k}画像
            </button>
          ))}
          <nav className="hr-dimensions" aria-label="画像维度">
            {options.map((d) => (
              <button
                key={d}
                className={'ribbon-tab' + (ai && selected === d ? ' active' : '')}
                aria-pressed={ai && selected === d}
                onClick={() => show(d)}
              >
                {d}
              </button>
            ))}
            <button
              className={'ribbon-tab hr-board' + (board ? ' active' : '')}
              aria-pressed={board}
              onClick={() => {
                setBoard(true)
                if (canvas.current) canvas.current.scrollTop = 0
              }}
            >
              传统看板
            </button>
          </nav>
          <div className="hr-period">
            <span className="hr-date">
              <I k="calendar" s={15} />
              2026 年{count === 8 ? ' 10 月 26 日' : ' 11 月 23 日'}至 12 月 20 日
            </span>
            <div className="seg" aria-label="工时范围">
              {[4, 8].map((i) => (
                <button key={i} aria-pressed={i === count} onClick={() => period(i)}>
                  {i === 4 ? '近四周' : '近八周'}
                </button>
              ))}
            </div>
          </div>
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
                {commands.map(([name, icon, target, action]) => {
                  const active = action === mode && selected === target
                  return (
                    <button
                      key={name}
                      className={'rb-big ai-entry' + (active && mode !== 'AI 总结' ? ' active' : '')}
                      aria-pressed={active}
                      onClick={() => show(target, action)}
                    >
                      <span className="rb-big-icon">
                        <I k={icon} s={22} />
                      </span>
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>
          </nav>
        )}
      </header>
      <div className="hr-stage">
        {ai && (
          <aside id="hr-inspector" className="ai-panel hr-rail" hidden={!rail}>
            <Assistant kind={kind} hide={() => toggle(false)} show={show} />
          </aside>
        )}
        <main ref={canvas} className="hr-content" aria-label={kind + '画像'}>
          {(ai || emp) && <Identity emp={emp} board={board} />}
          <div className="hr-canvas">
            <article className="hr-body" data-overview={board} aria-live="polite">
              {ai && (
                <Summary
                  milestones={emp && selected === '全部信息'}
                  title={
                    mode === 'AI 对比'
                      ? emp
                        ? '个人周工时比部门均值少 1 小时'
                        : '交付组比运行组每周人均多 4.4 小时'
                      : mode === 'AI 趋势'
                        ? emp
                          ? '最近一周回落至 39 小时'
                          : '交付组周工时在 11 月 30 日当周达到峰值'
                        : title
                  }
                  detail={detail}
                  delta={selected === '工时投入' ? weekly : selected === '工作投入' ? person : undefined}
                />
              )}
              {scoped ? (
                <>
                  {mode === 'AI 对比' && <Contrast count={count} emp={emp} />}
                  <Plot emp={emp} count={count} />
                  {mode === 'AI 趋势' && !emp && <Cal count={count} />}
                </>
              ) : (
                <Content view={selected} kind={kind} ai={ai} count={count} />
              )}
            </article>
          </div>
        </main>
      </div>
    </section>
  )
}
export function Workbench({ exit }: { exit: () => void }) {
  const [board, setBoard] = useState(false)
  const [active, open] = useState<Kind | null>(null)
  const theme = () => document.body.hasAttribute('data-ds-dark-theme')
  const [dark, setDark] = useState(theme)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(theme()))
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    setDark(theme())
    return () => obs.disconnect()
  }, [])
  return (
    <div className="zx-hr" data-dark={dark}>
      {active ? (
        <Portrait
          key={active}
          kind={active}
          board={board}
          setBoard={setBoard}
          back={() => {
            setBoard(false)
            open(null)
          }}
          change={open}
        />
      ) : (
        <>
          <button className="hr-exit" aria-label="返回主会话" onClick={exit}>
            <I k="back" s={17} />
            返回主会话
          </button>
          <Home start={open} dark={dark} />
        </>
      )}
    </div>
  )
}
