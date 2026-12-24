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
            {ai && <Outcomes />}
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
function Identity({ emp }: { emp: boolean }) {
  return (
    <div className="identity">
      <div className="who">
        <div className="avatar">{emp ? '林' : <I k="org" s={31} />}</div>
        <div>
          <h2>{emp ? '林澈' : '运营支持部'}</h2>
          <p>{emp ? '运营支持部 · 业务分析师' : '业务中心'}</p>
        </div>
      </div>
      {(emp
        ? [
            ['现任职级', '专业四级'],
            ['集团工龄', '5 年 3 个月'],
            ['现岗年限', '2 年 3 个月'],
          ]
        : [
            ['在册人数', '24 人'],
            ['下设团队', '2 个'],
            ['工时记录完整', '22 人'],
          ]
      ).map(([k, v]) => (
        <div className="kv" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
function Assistant({ kind, show }: { kind: Kind; show: (v: View) => void }) {
  const [draft, edit] = useState(''),
    [error, warn] = useState(''),
    [chosen, select] = useState('')
  function ask(text: string) {
    const v = matchQuestion(kind, text)
    if (!v) {
      warn('暂未匹配到画像维度，请换个问法或选择常用问题。')
      return
    }
    select(text)
    warn('')
    edit('')
    show(v)
  }
  return (
    <section className="hr-questions">
      <h2>
        <I k="sparkle" />
        常用问题
      </h2>
      {dimensions[kind].map((d) => {
        const q = prompts[d][0]
        return (
          <button key={d} type="button" className={chosen === q ? 'chosen' : ''} onClick={() => ask(q)}>
            {q}
            <I k="right" s={16} />
          </button>
        )
      })}
      {error && <p role="alert">{error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(draft)
        }}
      >
        <textarea
          aria-label="输入画像问题"
          placeholder="输入画像问题"
          value={draft}
          maxLength={240}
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
        <button type="submit" disabled={!draft.trim()} aria-label="提问">
          <I k="send" />
        </button>
      </form>
    </section>
  )
}
const modes = ['AI 画像', 'AI 趋势', 'AI 对比', '传统看板'] as const
type Mode = (typeof modes)[number]
const glyphs: Record<View, string> = {
  全部信息: 'overview',
  组织结构: 'tree',
  人员配置: 'people',
  组织能力: 'layers',
  工时投入: 'clock',
  基本信息: 'user',
  关键历练: 'work',
  能力素质: 'layers',
  成就信息: 'medal',
  工作投入: 'clock',
}

function Portrait({ kind, back, change }: { kind: Kind; back: () => void; change: (k: Kind) => void }) {
  const [mode, setMode] = useState<Mode>('AI 画像')
  const [view, setView] = useState<View>('全部信息')
  const [rail, toggle] = useState(true)
  const [count, period] = useState(8)
  const emp = kind === '员工'
  const scoped = mode === 'AI 趋势' || mode === 'AI 对比'
  const selected = scoped ? (emp ? '工作投入' : '工时投入') : view
  const ai = mode !== '传统看板'
  const [title, detail] = summary(selected, kind)
  const options: View[] = ['全部信息', ...dimensions[kind]]
  const canvas = useRef<HTMLElement>(null)
  function closeOverlay() {
    const shell = canvas.current?.closest('.hr-container')
    if (shell && shell.clientWidth <= 880) toggle(false)
  }
  useEffect(closeOverlay, [])
  function show(v: View, fromQuestion = false) {
    closeOverlay()
    setView(v)
    if (scoped || fromQuestion) setMode('AI 画像')
    if (canvas.current) canvas.current.scrollTop = 0
  }
  function choose(next: Mode) {
    closeOverlay()
    setMode(next)
    if (canvas.current) canvas.current.scrollTop = 0
  }
  return (
    <section className="hr-container">
      <header className="hr-ribbon">
        <div className="hr-command">
          <button className="hr-back" aria-label="返回首页" title="返回首页" onClick={back}>
            <I k="back" />
          </button>
          <nav aria-label="画像功能">
            <button
              className="hr-zx"
              aria-expanded={rail}
              aria-controls="hr-inspector"
              onClick={() => toggle(!rail)}
            >
              <I k="sparkle" s={19} />
              智询
            </button>
            {modes.map((n) => (
              <button key={n} aria-pressed={n === mode} onClick={() => choose(n)}>
                {n}
              </button>
            ))}
          </nav>
          <div className="hr-switch">
            <I k={emp ? 'user' : 'org'} s={18} />
            <select aria-label="切换画像" value={kind} onChange={(e) => change(e.target.value as Kind)}>
              {(['组织', '员工'] as const).map((k) => (
                <option key={k} value={k}>
                  {k}画像　{samples[k].name}
                </option>
              ))}
            </select>
            <I k="arrow" s={16} />
          </div>
        </div>
        <div className="hr-tools">
          <nav aria-label="画像维度">
            {options.map((d) => (
              <button key={d} aria-pressed={d === selected} onClick={() => show(d)}>
                <I k={glyphs[d]} s={23} />
                {d}
              </button>
            ))}
          </nav>
          <div className="hr-period">
            <span className="hr-date">
              <I k="calendar" s={16} />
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
      </header>
      <div className={rail ? 'hr-stage' : 'hr-wide'}>
        <aside id="hr-inspector" className="hr-rail" hidden={!rail}>
          <Identity emp={emp} />
          <Assistant kind={kind} show={(v) => show(v, true)} />
        </aside>
        <main ref={canvas} className="hr-content" aria-label={kind + '画像'}>
          <article className="hr-body" aria-live="polite">
            <h1>
              {samples[kind].name}
              <span>
                {scoped
                  ? mode === 'AI 趋势'
                    ? '工时趋势'
                    : '工时对比'
                  : selected === '全部信息'
                    ? kind + '全景画像'
                    : selected}
              </span>
            </h1>
            {ai && (
              <Summary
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
              <Content view={view} kind={kind} ai={ai} count={count} />
            )}
          </article>
        </main>
      </div>
    </section>
  )
}
export function Workbench({ exit }: { exit: () => void }) {
  const [active, open] = useState<Kind | null>(null)
  const theme = () => document.body.hasAttribute('data-ds-dark-theme')
  const [dark, setDark] = useState(theme)
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(theme()))
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    return () => obs.disconnect()
  }, [])
  return (
    <div className="zx-hr" data-dark={dark}>
      {active ? (
        <Portrait key={active} kind={active} back={() => open(null)} change={open} />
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
