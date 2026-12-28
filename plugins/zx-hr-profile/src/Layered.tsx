import { InsightLogo } from './InsightLogo'
import { RotationPanel } from './RotationPanel'
import { TravelMap } from './TravelMap'
import { ReviewRadar } from './ReviewRadar'
import { intervalOrder } from './display'

import { Columns, Composition, spectrum } from './Visuals'
import { CardHeader } from './Tile'
import { I } from './Charts'
import { Stats } from './SourceCharts'
import type { Area } from './regions'
import type { Mode } from './studio'
import { panelFacts, panelModes, position, type Panel } from './panel-source'
import { Tags } from './InsightSignals'
import { managementBrief } from './management-brief'
import { TopicBoard, type LinkedSection } from './TopicBoard'
import { topicPage } from './dimension-topics'
import type { Reading as ScopeReading } from './executive-reading'
import { ScopeFacts } from './ScopeFacts'
import { assessment, plain } from './reading-basis'
import { ReadingBody, BriefBody } from './ReadingBody'
import { dimensionBrief, suitableReading } from './dimension-brief'
import { chartGroupInsight, dimensionInsight } from './dimension-insights'
import { GroupInsight, useDimensionGeneration } from './DimensionInsight'
import { Generation, Loading } from './Loading'
import { normalizeReading, isNoAction } from './reading-sections'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import type { Data } from './analysis'
import { Viz } from './BoardViz'
import { catalog, standard, tabs, type Key } from './studio'
import { useSnapshots, type Scope } from './Scope'
import { pageSkills } from './methods'
import { useModels } from './ModelPicker'
import { readingKey, detailKeys, type Packet, type Row, type ReadingSession } from './layered-cache'
import { show, type Chart, type Page } from './layered-model'
import { employeePage } from './layered-employee'
import { organizationPage } from './layered-organization'
import { proofLines } from './reading'

function Table({ card }: { card: Chart }) {
  const [limit, set] = useState(12)
  const [year, select] = useState('')
  const dateKey = card.cols.find((k) => ['年度', '月份', '日期', '出发'].includes(k))
  const getYear = (r: Row) => (dateKey ? String(r[dateKey] ?? '').match(/^\d{4}/)?.[0] : undefined)
  const years = [...new Set(card.rows.map(getYear).filter(Boolean))].sort().reverse()
  const filtered = year && years.includes(year) ? card.rows.filter((r) => getYear(r) === year) : card.rows
  return (
    <div className="ly-scroll">
      {years.length > 1 && (
        <label>
          表内年度　
          <select
            value={year}
            aria-label={card.title + '年度'}
            onChange={(e) => {
              select(e.target.value)
              set(12)
            }}
          >
            <option value="">全部年度</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      )}
      <table>
        <thead>
          <tr>
            {card.cols.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, limit).map((r, i) => (
            <tr key={i}>
              {card.cols.map((k) => (
                <td key={k}>{k === '年度' ? String(r[k] ?? '—') : show(r[k])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {limit < filtered.length && (
        <button onClick={() => set(limit + 50)}>继续显示 · 余 {filtered.length - limit} 条</button>
      )}
    </div>
  )
}
export interface PanelActions {
  links: Panel[]
  modes: Record<string, Mode>
  toggle: (p: Panel) => void
  change: (ref: string, m: Mode) => void
  run: (panels: Panel[], edit?: string) => void
}
function ChartView({
  card,
  goto,
  item,
  actions,
  detail,
  headcount,
  orgHome,
  home,
  tab,
}: {
  tab: number
  home: boolean
  orgHome: boolean
  headcount: number
  card: Chart
  goto: (i: number) => void
  item: Panel
  actions: PanelActions
  detail: boolean
}) {
  const options = panelModes(card)
  const [override, setOverride] = useState(false)
  useEffect(() => setOverride(false), [detail])
  const m = detail && !override ? 'table' : (actions.modes[item.ref] ?? options[0])
  const local = !panelFacts(card)
  const kind = m === options[0] ? card.kind : m === 'list' ? 'timeline' : m
  const [label, ...series] = card.cols
  const [selected, pick] = useState<number>()
  const [order, sort] = useState(card.cols.includes('月工时') ? '日均' : '')
  const ranked = /年龄分布|公司工龄|现部门任职年限|中层登记年龄段/.test(card.title)
    ? [...card.rows].sort((a, b) => intervalOrder(String(a[label])) - intervalOrder(String(b[label])))
    : order
      ? [...card.rows].sort((a, b) => Number(b[order] ?? -Infinity) - Number(a[order] ?? -Infinity))
      : card.rows
  const table = kind === 'table'
  const content = ranked.slice(0, kind === 'bar' ? 12 : card.rows.length)
  const counts: [string, number][] =
    series.length === 1 && series[0] === '人数' && content.every((r) => typeof r.人数 === 'number' && r.人数 >= 0)
      ? content.map((r) => [
          orgHome && card.title.startsWith('党群结构') ? show(r[label]).replace(/（含预备）$/, '') : show(r[label]),
          Number(r.人数),
        ])
      : []
  const composition =
    counts.length > 0 && counts.length <= 6 && /党群结构|性别分布|学历构成|民族|当日人员状态/.test(card.title)
  const row = selected == null ? undefined : content[selected]
  return (
    <section
      className={'vp-panel wk-tile ly-card ly-' + kind}
      data-panel={item.ref}
      data-example={card.title.endsWith(' · 示例') || undefined}
      data-mode={m}
      data-wide={table && card.cols.length > 4}
    >
      <CardHeader
        {...{ m, options, local }}
        title={card.title}
        onTitle={home && card.jump ? () => goto(card.jump!) : undefined}
        linked={actions.links.some((p) => p.ref === item.ref)}
        onLink={() => actions.toggle(item)}
        onMode={(mode) => {
          setOverride(true)
          actions.change(item.ref, mode)
        }}
        onSelect={() => actions.run([item])}
        modify={(text) => actions.run([item], text)}
      />
      {card.cols.includes('月工时') && (
        <div className="ly-key">
          {['月工时', '日均', '人数'].map((v) => (
            <button key={v} aria-pressed={order === v} onClick={() => sort(v)}>
              按{v}排序
            </button>
          ))}
        </div>
      )}
      {order && ranked.length > 1 && (
        <Viz
          title={'11 月部门' + order + ' · 前八'}
          labels={ranked.slice(0, 8).map((r) => String(r.部门).split(' / ').at(-1)!)}
          values={{ [order]: ranked.slice(0, 8).map((r) => (r[order] == null ? null : Number(r[order]))) }}
        />
      )}
      {!card.rows.length ? (
        <p>当前范围暂无记录</p>
      ) : table ? (
        <Table card={{ ...card, rows: ranked }} />
      ) : kind === 'timeline' ? (
        <ol>
          {content.map((r, i) => (
            <li key={i}>
              <time>{show(r[label])}</time>
              <strong>
                {series
                  .map((k) => show(r[k]))
                  .filter((v) => v !== '—')
                  .join(' · ')}
              </strong>
            </li>
          ))}
        </ol>
      ) : kind === 'facts' || kind === 'bridge' ? (
        <div className="vp-list">
          {content.map((r, i) => (
            <div key={i}>
              <i style={{ background: spectrum[i % spectrum.length] }} />
              <span>{show(r[label])}</span>
              <strong>{show(r[series[0]])}</strong>
            </div>
          ))}
        </div>
      ) : composition && (kind === 'ring' || kind === 'bar') ? (
        <Composition
          status={orgHome && card.title === '当日人员状态'}
          rows={counts}
          total={headcount}
          select={(i) => pick(i === selected ? undefined : i)}
        />
      ) : kind === 'bar' && counts.length > 0 && counts.length <= 7 ? (
        <Columns rows={counts} select={(i) => pick(i === selected ? undefined : i)} />
      ) : (
        <>
          <Viz
            title={card.title}
            labels={content.map((r) => (label === '年度' ? String(r[label]) : show(r[label])))}
            kind={kind === 'ring' || kind === 'line' || kind === 'stack' ? kind : 'bar'}
            values={Object.fromEntries(
              series.map((k) => [k, content.map((r) => (r[k] == null ? null : Number(r[k])))]),
            )}
            active={selected}
            pick={(i) => pick(i === selected ? undefined : i)}
          />
          {kind === 'ring' && (
            <div className="ly-key">
              {content.map((r, i) => (
                <button key={i} onClick={() => pick(i)}>
                  {show(r[label])} {show(r[series[0]])}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {row && !table && <small>{card.cols.map((k) => k + ' ' + show(row[k])).join('　')}</small>}
      {!home && card.jump && card.jump !== tab && (
        <button className="ly-enter" onClick={() => goto(card.jump!)}>
          查看维度 <I k="right" s={13} />
        </button>
      )}
    </section>
  )
}
export type RegionExtras = {
  title: string
  cards: ReactNode
  targets: Panel[]
  showDetail: () => void
  note: ReactNode
  detail: ReactNode
}
type Props = {
  x: Data
  scope: Scope
  tab: number
  demo: boolean
  subject?: string
  profile?: ScopeReading
  openEmployee: (code:string)=>void
  enter: (path:number[])=>void
  people?: ReactNode
  showEvidence: boolean
  goto: (i: number) => void
  tree: ReactNode
  zones: Area[]
  drawZone: (z: Area, extra?: RegionExtras, insight?: ReactNode) => ReactNode
  overview?: (sections: ReactNode[]) => ReactNode
  reset: () => void
  actions: PanelActions
  grades: ReactNode
  refresh: () => void
}
function Reading({
  page,
  id,
  x,
  scope,
  tab,
  session,
  refresh,
  demo,
  subject,
  profile,
  people,
  showEvidence,
}: { page: Page; id: string; session: ReadingSession } & Pick<Props, 'x' | 'scope' | 'tab' | 'refresh' | 'demo' | 'showEvidence' | 'subject' | 'profile' | 'people'>) {
  const { selected } = useModels()
  const modelKey = readingKey(id, selected?.provider, selected?.model)
  const [panel, set] = useState(showEvidence ? 'proof' : ''),
    [status, msg] = useState('')
  const task = useRef<AbortController>()
  useEffect(() => () => task.current?.abort(), [modelKey])
  const generation = useDimensionGeneration()
  const saved = session.readings.get(modelKey)
  const result = !demo && saved && suitableReading(saved) ? saved : undefined
  const dimension = profile?.dimensions[tab - 1]
  const basis = subject && dimension ? assessment(subject, tab - 1, profile) : undefined
  const nativeCopy=demo&&tab&&!subject?dimensionInsight(x,tab):undefined
  const review=tab===3?profile?.review:undefined
  const demoCopy = review&&dimension?{
    title:review.title,analysis:plain(review.summary),advice:review.next,evidence:[...dimension.proof,...(basis?.records.slice(review.records.length+review.comments.length).map(row=>row.join(' · '))??[])],
  }:subject && profile && dimension && basis ? {
    ...managementBrief(subject, tab - 1, profile),
    evidence: [plain(dimension.summary), basis.source, ...basis.records.map(row => plain(row.join('　'))), ...dimension.proof.map(plain),
      session.hr && x.person ? '按个人实际承担的职责和生效期间复核。' : basis.limit],
  } : profile?.coverage && dimension && profile.coverage.titles[tab-1] ? {
    title:profile.coverage.titles[tab-1],analysis:plain(dimension.summary),advice:plain(dimension.next),
    evidence:[...new Set([...(nativeCopy?.evidence??[]),...dimension.proof.map(plain)])],
  } : nativeCopy
  const briefing = demoCopy ?? dimensionBrief(x, tab, session.hr)
  const pending = generation.pending || status === '正在解读'
  const followUp = result ? (isNoAction(result.advice) ? '' : result.advice) : briefing.advice
  const emp = !!x.person,
    kind = emp ? 'person' : 'org'
  const title = tab ? tabs[kind][tab] : emp ? '员工' : '组织'
  async function generate() {
    if (demo) {
      set('')
      generation.regenerate()
      return
    }
    if (!selected) return msg('请先在智询中选择可用模型')
    task.current?.abort()
    const c = new AbortController()
    task.current = c
    msg('正在解读')
    try {
      const res = await fetch('api/zx-hr-profile/v1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: c.signal,
        cache: 'no-store',
        body: JSON.stringify({
          op: 'generate',
          provider: selected.provider,
          model: selected.model,
          scope,
          tab,
          revision: x.revision,
          audience: (session.hr ? 'hr' : 'leader') + (session.full ? '-full' : '-brief'),
          question: '生成' + title + '画像',
          focus: tab
            ? standard(kind, tab).order
            : emp
              ? ['service', 'experience', 'cert', 'results', 'duty']
              : ['status', 'rotation', 'retirement', 'coverage', 'weekly'],
        }),
      })
      const v = await res.json()
      if (v?.error === 'scope') return msg('快照版本不一致，请刷新画像')
      if (v?.error === 'model') return msg('模型不可用，请重新选择模型')
      if (v?.error === 'incomplete') return msg('生成失败，模型未返回完整内容，可重试')
      if (v?.error === 'source') return msg('生成失败，快照暂时不可读，请重试')
      if (v?.error === 'unavailable') return msg('生成失败，模型服务暂不可用，请重试或切换模型')
      if (v?.error === 'skill') return msg('技能校验失败，请检查工作台安装包')
      if (['format', 'numbers'].includes(v?.error)) return msg('解读依据或格式未通过校验，请重试')
      if (
        !res.ok ||
        typeof v?.analysis !== 'string' ||
        !v.analysis.trim() ||
        typeof v.title !== 'string' ||
        !v.title.trim() ||
        !v.advice ||
        !Array.isArray(v.sources) ||
        !v.sources.length ||
        !v.sources.every((k: Key) => Object.hasOwn(catalog, k)) ||
        JSON.stringify(v.skills) !== JSON.stringify(pageSkills(kind, tab))
      )
        throw Error()
      if (c.signal.aborted) return

      const copy = normalizeReading(v, true)
      if (!suitableReading(copy)) return msg('模型未给出具体分析，已保留原解读。')
      session.readings.set(modelKey, { ...v, ...copy })
      msg('')
    } catch {
      if (!c.signal.aborted) msg('生成失败，原内容已保留，可重试。')
    }
  }
  const toggle = (v: string) => set(panel === v ? '' : v)
  const draftKey = readingKey(id, panel)
  return (
    <div className="ly-reading" data-specialist={tab>0} data-role={session.hr ? 'hr' : 'leader'}>
      <div className="ly-cap">
        <span className="ly-ai">{!!tab && <InsightLogo/>}{tab ? title + ' · 综合洞察' : 'AI'}</span>
        {profile && dimension && <time>{profile.date}</time>}
      </div>
      {profile && dimension && <Tags r={profile} id={subject} tags={dimension.tags} open={() => set('proof')} />}
      {pending ? <Loading inline /> : result ? <ReadingBody result={result} /> :
        tab && !session.hr && !session.full ? (
          <details className="ly-explanation">
            <summary><strong>{briefing.title}</strong><span>解读与建议 <I k="arrow" s={16}/></span></summary>
            <div className="hr-reading-body"><p>{briefing.analysis}</p>
              {briefing.advice && <p className="hr-insight-attention">{briefing.advice}</p>}
            </div>
          </details>
        ) : <BriefBody result={briefing} emphasizeAttention={demo} />}
      <div className="ly-actions">
        <button disabled={pending} onClick={() => void generate()}>
          {demo ? '重新生成' : result ? '重新解读' : '智询专业解读'}
        </button>
        <button className="ly-source-link" aria-expanded={panel === 'proof'} onClick={() => toggle('proof')}>查看依据</button>
        <button onClick={() => toggle('task')}>拟定跟进</button>
        <button onClick={() => toggle('note')}>{session.hr ? '记下跟进事项' : '记下安排'}</button>
        {!pending && <span role="status">{generation.refreshed ? '洞察已更新' : status}</span>}
        {status.includes('刷新') && <button onClick={refresh}>刷新画像</button>}
      </div>
      {panel === 'proof' ? (
        <Generation delay={demo?720:0}><div className="ly-proof" aria-label="洞察依据">
          {profile?.date ?? x.date} · {session.hr ? '人力' : '领导'}视角
          {people}
          {result && (
            <p>
              调用技能 · {result.skills.join(' / ')}　模型 · {selected?.label}　统计提示 · {page.lead}
            </p>
          )}
          {result ? (
            result.sources.map((k) => (
              <p key={k}>
                {catalog[k as Key].title} · {catalog[k as Key].basis} {proofLines(x, k as Key).join('　')}
              </p>
            ))
          ) : demoCopy ? (
            Array.from(new Set(demoCopy.evidence)).map(line => <p key={line}>{line}</p>)
          ) : (
            <>
              <p>
                {Object.entries(page.metrics)
                  .map(([k, v]) => k + ' ' + show(v))
                  .join('　')}
              </p>
              {page.sections.map((g) => (
                <p key={g.name}>
                  {g.name} · {g.note}
                </p>
              ))}
            </>
          )}
        </div></Generation>
      ) : (
        panel && (
          <Generation key={draftKey} delay={demo&&panel==='task'&&!session.drafts.has(draftKey)?1250:0}><Draft
            key={draftKey}
            initial={session.drafts.get(draftKey) ?? (panel === 'task' ? followUp : '')}
            change={(v) => session.drafts.set(draftKey, v)}
          /></Generation>
        )
      )}
    </div>
  )
}
function Draft({ initial, change }: { initial: string; change: (v: string) => void }) {
  const [value, set] = useState(initial),
    [feedback, notify] = useState('')
  return (
    <div>
      <textarea
        aria-label="本次会话草稿"
        value={value}
        onChange={(e) => {
          set(e.target.value)
          change(e.target.value)
          notify('')
        }}
      />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            notify('已复制')
          } catch {
            notify('请选中文字复制')
          }
        }}
      >
        复制
      </button>
      <button
        onClick={() => {
          set('')
          change('')
          notify('')
        }}
      >
        清除
      </button>
      　仅本次会话暂存，不发送　{feedback}
    </div>
  )
}
export function Layered({
  x,
  scope,
  tab,
  demo,
  subject,
  profile,
  openEmployee,
  enter,
  people,
  showEvidence,
  goto,
  tree,
  grades,
  refresh,
  zones,
  drawZone,
  overview,
  actions,
  reset,
}: Props) {
  const pool = useSnapshots(),
    session = pool.session
  const [full, expand] = useState(session.full),
    [hr, role] = useState(session.hr)
  const { selected } = useModels()
  const emp = !!x.person,
    kind = emp ? 'person' : 'org'
  const detail = detailKeys[kind][tab - 1] ?? (emp ? 'effort' : 'staffing')
  const base = emp ? { employee: scope.employee } : scope
  const req = { ...base, detail }
  const id = readingKey(x.version, x.revision, scope, tab, full, hr)
  // Reading depth must never remove a chart. Keep the original overview request policy.
  const dashboard = tab > 0 && !overview
  const loadCharts = dashboard || full
  const key = readingKey(scope, detail, x.revision)
  const [loaded, save] = useState<{ key: string; facts?: Packet; failed?: boolean }>()
  const [retry, again] = useState(0)
  useEffect(() => {
    if (!loadCharts) return
    let live = true
    pool
      .get(req)
      .then((v) => {
        if (v.detail !== detail || !v.facts || v.revision !== x.revision) throw Error()
        if (live) save({ key, facts: v.facts })
      })
      .catch(() => {
        if (live) save({ key, failed: true })
      })
    return () => {
      live = false
    }
  }, [key, loadCharts, retry])
  const cached = loadCharts ? pool.peek(req) : undefined
  const payload =
    loadCharts && cached?.detail === detail && cached?.revision === x.revision
      ? { key, facts: cached.facts, failed: false }
      : loadCharts && loaded?.key === key
        ? loaded
        : undefined
  // The full packet includes older months. Overlay the same closed months as the home page.
  const details = payload?.facts
  const months = subject && details?.months && x.facts?.months
    ? new Map([...details.months, ...x.facts.months].map(row => [String(row.月份), row]))
    : undefined
  const page = (emp ? employeePage : organizationPage)(x, tab, loadCharts && !!details, hr,
    months ? { ...details, months: [...months.keys()].sort().map(key => months.get(key)!) } : details ?? {})
  const title = tab ? tabs[kind][tab] : emp ? '员工概览' : '组织概览'
  const ready = loadCharts && !!payload?.facts
  const [detailArea, showArea] = useState('')
  const placed = new Set<string>()
  const originals = new Set(zones.flatMap((z) => z.ids))
  // Only replace like-for-like views. Monthly trends and daily records stay distinct.
  const equivalent: Record<string, Key> = {
    年龄分布: 'ages',
    学历构成: 'education',
    当日人员状态: 'status',
    未来三年预计退休: 'retirement',
    专业资格: 'cert',
    历次教育: 'school',
    历年考核等级: 'grades',
  }
  const chartFirst = !emp && tab === 1 && !!tree
  const orgHome = !!overview && !emp
  const homeCharts = emp ? ['专业资格'] : ['未来三年预计退休']
  const cardsForSection = page.sections.map((g, i) => {
    const group = zones.filter((z) => position(kind, tab, z.ids[0], ready) === i)
    const cards = g.cards.flatMap((c, j) => {
      const ref = [tab, Number(ready), i, j].join('.')
      const item = { ref, title: c.title }
      if (c.kind === 'tree') return tree && !chartFirst ? [{ c, item }] : []
      if ((overview && homeCharts.includes(c.title)) || originals.has(equivalent[c.title])) return []
      const signature = JSON.stringify([c.title, c.cols, c.rows])
      if (placed.has(signature)) return []
      placed.add(signature)
      return [{ c, item }]
    })
    return { cards, group, g }
  })
  const focused = demo && subject && profile && tab && !overview
    ? topicPage(subject, tab - 1, profile) : undefined
  const metrics=tab===3&&profile?.review?profile.review.metrics:focused?.metrics.length?focused.metrics:profile?.coverage?.measures[tab-1]
  const native: LinkedSection[] = []
  const sections = cardsForSection.map(({ cards, group, g }) => {
    if (chartFirst && !cards.length && !group.length && g.name === '组织网络') return null
    const selected = cards.filter(({ c }) => panelFacts(c)).map(({ item }) => item)
    const more = detailArea === g.name
    const detail = ready && g.name === '部门能力与考核' && grades
    const tiles = cards.map(({ c, item }) =>
      c.kind === 'tree' ? (
        <div key={item.ref} className="ly-tree">
          {tree}
        </div>
      ) : (
        <ChartView
          tab={tab}
          orgHome={orgHome}
          home={!!overview}
          headcount={x.count}
          key={item.ref}
          card={c}
          {...{ item, actions, goto }}
          detail={more}
        />
      ),
    )
    const note = (
      <>
        {' '}
        <span>{g.note}</span>
      </>
    )
    const tools = (
      <>
        {!demo && !!selected.length && (
          <button
            aria-label={g.name + ' 综合分析'}
            title={selected
              .slice(0, 5)
              .map((c) => c.title)
              .join('、')}
            onClick={() => actions.run(selected.slice(0, 5))}
          >
            <I k="spark" s={16} />
            {selected.length > 5 ? '分析前五图' : '综合分析'}
          </button>
        )}
        {cards.some(({ c }) => c.kind !== 'tree') && (
          <button aria-pressed={more} onClick={() => showArea(more ? '' : g.name)}>
            <I k="table" s={15} />
            {more ? '返回图表' : '明细'}
          </button>
        )}
      </>
    )
    const inline = group.find((z) => z.name === g.name) ?? group[0]
    const insight = (name: string, charts: Chart[], primary = true, note = '') => demo ? (
      <GroupInsight key={id + name} name={name} primary={primary} copy={chartGroupInsight(x, tab, name, charts, note,profile)} />
    ) : undefined
    const groupReading = focused ? <></> : insight(g.name, cards.map(({ c }) => c), true, g.note)
    const main = inline ? (
          drawZone(inline, {
            title: g.name.replace('本月截至 ',Number(x.date.slice(5,7))+' 月截至 '),
            cards: tiles.length ? tiles : null,
            targets: selected,
            showDetail: () => showArea(g.name),
            note,
            detail,
          }, groupReading)
        ) : (
          <section className="wk-region" data-area={g.name}>
            <div className="wk-region-head">
              <h3>{g.name}</h3>
              {tools}
            </div>
            {!!tiles.length && <div className={'wk-grid' + (tiles.length === 1 ? ' single' : '')}>{tiles}</div>}
            {detail}
            {groupReading ?? <div className="ot-note ly-note">
              {!tab && <I k="pin" s={16} />}
              <div>{tab > 0 && <b className="ly-insight-label"><InsightLogo/>智询洞察</b>}{note}</div>
            </div>}
          </section>
        )
    const rest = group.filter((z) => z !== inline)
    if (dashboard) {
      const addSection=(area:Area|undefined,count:number,body:ReactNode)=>{
        const name=area?.name??g.name
        // Keep the map with the original travel charts as the detailed rows load.
        const travel=tab===(emp?5:4)&&area?.ids.includes(emp?'trip':'travel')
        native.push({name,count,
          supplement:travel?<TravelMap x={x} key={readingKey('map',x.version,x.revision,scope)}/>:undefined,
          body:<div className="ly-section" data-section={name}>{body}
          {profile?.coverage&&<ScopeFacts x={x} reading={profile} name={name} charts={body===main?cards.map(({c})=>c):[]} index={tab-1} enter={enter} openEmployee={openEmployee}/>}
        </div>})
      }
      addSection(inline,tiles.length+(inline?.ids.length??0),main)
      for(const z of rest) addSection(z,z.ids.length,
        drawZone(z,undefined,focused?<></>:insight(z.name,[],false)))
      return null
    }
    return (
      <div key={tab + g.name} className="ly-section" data-section={g.name}>
        {main}
        {rest.map((z) => drawZone(z, undefined, insight(z.name, [], false)))}
      </div>
    )
  })
  const reading = (
    <div key="professional-reading" className="canvas-reading" role="region" tabIndex={-1}
      aria-label={title + (tab ? ' 智询洞察' : ' AI 解读')}>
      <Reading
        key={readingKey(id, selected?.provider, selected?.model)}
        {...{ page, id, x, scope: base as Scope, tab, session, refresh, demo, subject, profile, people, showEvidence }}
      />
    </div>
  )
  return (
    <div
      className={orgHome ? 'ly org-home' : overview ? 'ly person-home' : 'ly'}
      data-dimension={title}
      data-mode={full ? '全面' : '精简'}
    >
      <div className="ly-top">
        <h2>{dashboard ? title : '智询分析画布'}</h2>
        {!dashboard && <span title={title + ' · 固定快照 ' + x.date}>可修改图表、选择联动或继续追问</span>}
        <button
          className="vp-ask"
          onClick={(e) =>
            e.currentTarget.closest('.ly')?.querySelector('.canvas-reading')?.scrollIntoView({ block: 'start' })
          }
        >
          {tab ? <InsightLogo size={21}/> : <I k="spark" s={16} />} {tab ? '查看智询洞察' : '查看解读'}
        </button>
        <div className="ly-switch" title={dashboard?'切换解读深度，两档均保留全部图表':undefined}>
          {dashboard&&<span className="tp-depth-label">解读</span>}
          {['精简', '全面'].map((s, i) => (
            <button
              key={s}
              aria-pressed={full === !!i}
              onClick={() => {
                if (full !== !!i) {
                  reset()
                  showArea('')
                  expand((session.full = !!i))
                }
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="ly-switch">
          {['领导视角', '人力视角'].map((s, i) => (
            <button
              key={s}
              aria-pressed={hr === !!i}
              onClick={() => {
                if (hr !== !!i) {
                  reset()
                  role((session.hr = !!i))
                }
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {chartFirst && <div className="ly-tree hp-chart-first">{tree}</div>}
      {!orgHome && <Stats items={metrics?.length ? metrics.map(([name,value]) => [name,value,'']) : Object.entries(page.metrics).map(([k, v]) => [k, show(v), ''])} />}
      {!orgHome && <Generation delay={dashboard&&demo?830:0}>{reading}</Generation>}
      {dashboard&&tab===2&&profile?.rotation&&<RotationPanel rotation={profile.rotation} x={x} enter={enter} visit={openEmployee}/>}
      {dashboard&&tab===3&&profile?.review&&<ReviewRadar key={readingKey('review',x.version,x.revision,scope)} review={profile.review}/>}
      {loadCharts &&
        !payload?.facts &&
        (payload?.failed ? (
          <p role="alert">
            明细未能载入或数据已更新。
            <button
              onClick={() => {
                pool.invalidate(req)
                save(undefined)
                again(retry + 1)
              }}
            >
              重试
            </button>{' '}
            <button onClick={refresh}>刷新画像</button>
          </p>
        ) : (
          <p role="status">正在读取全面明细</p>
        ))}
      {dashboard ? <TopicBoard key={id} page={focused} native={native} full={full}/> : overview ? overview(orgHome ? [reading, ...sections] : sections) : sections}
    </div>
  )
}
