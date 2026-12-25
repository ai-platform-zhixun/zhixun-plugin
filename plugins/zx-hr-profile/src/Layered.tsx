import { ReadingBody } from './ReadingBody'
import { normalizeReading } from './reading-sections'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import type { Data } from './analysis'
import { Viz } from './BoardViz'
import { catalog, standard, tabs, type Key } from './studio'
import { useSnapshots, type Scope } from './Scope'
import { methodLabel, pageSkills } from './methods'
import { useModels } from './ModelPicker'
import { readingKey, detailKeys, type Packet, type Row, type ReadingSession } from './layered-cache'
import { show, type Chart, type Page, sectionPrompt } from './layered-model'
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
function ChartView({ card, goto }: { card: Chart; goto: (i: number) => void }) {
  const [open, toggle] = useState(false)
  const [label, ...series] = card.cols
  const [selected, pick] = useState<number>()
  const [order, sort] = useState(card.cols.includes('月工时') ? '日均' : '')
  const ranked = order
    ? [...card.rows].sort((a, b) => Number(b[order] ?? -Infinity) - Number(a[order] ?? -Infinity))
    : card.rows
  const table = open || card.kind === 'table'
  const content = ranked.slice(0, card.kind === 'bar' ? 12 : card.rows.length)
  const row = selected == null ? undefined : content[selected]
  return (
    <article className={'ly-card ly-' + card.kind}>
      <div className="ly-cap">
        {card.jump ? <button onClick={() => goto(card.jump!)}>{card.title}　›</button> : <b>{card.title}</b>}
        {card.kind !== 'table' && card.rows.length > 0 && (
          <button onClick={() => toggle(!open)}>{open ? '返回' : '明细'}</button>
        )}
      </div>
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
        <p>当前范围暂无可核对记录</p>
      ) : table ? (
        <Table card={{ ...card, rows: ranked }} />
      ) : card.kind === 'timeline' ? (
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
      ) : card.kind === 'facts' || card.kind === 'bridge' ? (
        <dl>
          {content.map((r, i) => (
            <div key={i}>
              <dt>{show(r[label])}</dt>
              <dd>{show(r[series[0]])}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <Viz
            title={card.title}
            labels={content.map((r) => (label === '年度' ? String(r[label]) : show(r[label])))}
            kind={card.kind === 'tree' || card.kind === 'table' ? 'bar' : card.kind}
            values={Object.fromEntries(
              series.map((k) => [k, content.map((r) => (r[k] == null ? null : Number(r[k])))]),
            )}
            active={selected}
            pick={(i) => pick(i === selected ? undefined : i)}
          />
          {card.kind === 'ring' && (
            <div className="ly-key">
              {content.map((r, i) => (
                <button key={i} onClick={() => pick(i)}>
                  {show(r[label])} {show(r[series[0]])}
                </button>
              ))}
            </div>
          )}
          {row && <small>{card.cols.map((k) => k + ' ' + show(row[k])).join('　')}</small>}
        </>
      )}
    </article>
  )
}
type Props = {
  x: Data
  scope: Scope
  tab: number
  goto: (i: number) => void
  tree: ReactNode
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
}: { page: Page; id: string; session: ReadingSession } & Pick<Props, 'x' | 'scope' | 'tab' | 'refresh'>) {
  const { selected } = useModels()
  const modelKey = readingKey(id, selected?.provider, selected?.model)
  const [panel, set] = useState(''),
    [status, msg] = useState('')
  const task = useRef<AbortController>()
  useEffect(() => () => task.current?.abort(), [modelKey])
  const result = session.readings.get(modelKey)
  const emp = !!x.person,
    kind = emp ? 'person' : 'org'
  const title = tab ? tabs[kind][tab] : emp ? '员工' : '组织'
  async function generate() {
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
        typeof v.title !== 'string' || !v.title.trim() ||
        !v.advice ||
        !Array.isArray(v.sources) ||
        !v.sources.length ||
        !v.sources.every((k: Key) => Object.hasOwn(catalog, k)) ||
        JSON.stringify(v.skills) !== JSON.stringify(pageSkills(kind, tab))
      )
        throw Error()
      if (c.signal.aborted) return

      session.readings.set(modelKey, { ...v, ...normalizeReading(v, true) })
      msg('')
    } catch {
      if (!c.signal.aborted) msg('生成失败，原内容已保留，可重试。')
    }
  }
  const toggle = (v: string) => set(panel === v ? '' : v)
  const draftKey = readingKey(id, panel)
  return (
    <div className="ly-reading" data-role={session.hr ? 'hr' : 'leader'}>
      <div className="ly-cap">
        <span>
          {result ? '智询专业解读 · 模型分析' : '数据摘要 · 未生成解读'}　{session.hr ? '人力' : '领导'}视角
        </span>
        {result && <span>{result.skills.map(methodLabel).join(' · ')}</span>}
      </div>
      {result ? (
        <ReadingBody result={result} />
      ) : (
        <>
          <strong>
            <span data-level={page.lead}>【{page.lead}】</span>
            {page.title}
          </strong>
          <p>{page.note}</p>
        </>
      )}
      <div className="ly-actions">
        <button disabled={status === '正在解读'} onClick={() => void generate()}>
          {result ? '重新解读' : '智询专业解读'}
        </button>
        <button onClick={() => toggle('proof')}>查看依据</button>
        <button onClick={() => toggle('task')}>拟定跟进</button>
        <button onClick={() => toggle('note')}>{session.hr ? '记下跟进事项' : '记下安排'}</button>
        <span role="status">{status}</span>
        {status.includes('刷新') && <button onClick={refresh}>刷新画像</button>}
      </div>
      {panel === 'proof' ? (
        <div className="ly-proof">
          {x.date} · 拟真快照 · {session.hr ? '人力' : '领导'}视角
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
        </div>
      ) : (
        panel && (
          <Draft
            key={draftKey}
            initial={session.drafts.get(draftKey) ?? (panel === 'task' ? result?.advice || page.action : '')}
            change={(v) => session.drafts.set(draftKey, v)}
          />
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
export function Layered({ x, scope, tab, goto, tree, grades, refresh }: Props) {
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
  const key = readingKey(scope, detail, x.revision)
  const [loaded, save] = useState<{ key: string; facts?: Packet; failed?: boolean }>()
  const [retry, again] = useState(0)
  useEffect(() => {
    if (!full) return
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
  }, [key, full, retry])
  const cached = full ? pool.peek(req) : undefined
  const payload =
    full && cached?.detail === detail && cached?.revision === x.revision
      ? { key, facts: cached.facts, failed: false }
      : full && loaded?.key === key
        ? loaded
        : undefined
  const page = (emp ? employeePage : organizationPage)(x, tab, full && !!payload?.facts, hr, payload?.facts ?? {})
  const title = tab ? tabs[kind][tab] : emp ? '员工概览' : '组织概览'
  return (
    <div className="ly" data-dimension={title} data-mode={full ? '全面' : '精简'}>
      <div className="ly-top">
        <h2>{title}</h2>
        <span>固定快照 · {x.date}</span>
        <button
          onClick={(e) => e.currentTarget.closest('.ly')?.nextElementSibling?.scrollIntoView({ block: 'start' })}
        >
          智询分析画布 ↓
        </button>
        <div className="ly-switch">
          {['精简', '全面'].map((s, i) => (
            <button key={s} aria-pressed={full === !!i} onClick={() => expand((session.full = !!i))}>
              {s}
            </button>
          ))}
        </div>
        <div className="ly-switch">
          {['领导视角', '人力视角'].map((s, i) => (
            <button key={s} aria-pressed={hr === !!i} onClick={() => role((session.hr = !!i))}>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="ly-metrics" data-size={Object.keys(page.metrics).length}>
        {Object.entries(page.metrics).map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{show(v)}</b>
          </div>
        ))}
      </div>
      <Reading
        key={readingKey(id, selected?.provider, selected?.model)}
        {...{ page, id, x, scope: base as Scope, tab, session, refresh }}
      />
      {full &&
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
      {page.sections.map((g) => (
        <section key={tab + g.name} className="ly-section">
          <h3>{g.name}</h3>
          <div className="ly-grid" data-count={g.cards.length}>
            {g.cards.map((c) =>
              c.kind === 'tree' ? (
                <div key={c.title} className="ly-tree">
                  {tree}
                </div>
              ) : (
                <ChartView card={c} key={c.title} goto={goto} />
              ),
            )}
          </div>
          {full && g.name === '部门能力与考核' && grades}
          <div className="ly-note">
            <b>图表说明　</b>
            {g.note} {sectionPrompt(g.name, hr)}
          </div>
        </section>
      ))}
    </div>
  )
}
