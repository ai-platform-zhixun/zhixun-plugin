import { short } from './GroupBoard'
import { Face } from './Face'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'
import { ModelPicker, useModels } from './ModelPicker'
import {
  fields,
  initial,
  presets,
  validatePlan,
  type DirectoryPage,
  type Field,
  type PageQuery,
  type Sort,
  type ViewPlan,
} from './directory'
import { tags } from './studio'
import { Loading } from './Loading'
import type { SnapshotPool } from './display'

const all = Object.keys(fields) as Field[]
const examples = [
  '列出有资格登记且有360测评的员工，显示部门、岗位、资格登记和360测评',
  '列出有轮岗计划的员工，按计划轮岗日升序排列',
  '显示部门、岗位、周工时、年内出差次数和休假天数，按周工时降序',
]
const units: Partial<Record<Field, string>> = {
  post_years: ' 年',
  company_years: ' 年',
  hours: ' 小时',
  leave_days: ' 天',
  trips: ' 次',
}
type Props = {
  landing?: ReactNode
  back: () => void
  pool: SnapshotPool<DirectoryPage>
  detail: (emp: string, back: () => void) => ReactNode
}
export function Register({ back, pool, detail, landing }: Props) {
  const [plan, change] = useState<ViewPlan>(initial)
  const [prior, remember] = useState<ViewPlan>()
  const [unit, setUnit] = useState(''),
    [dept, setDept] = useState(''),
    [q, search] = useState('')
  const [page, turn] = useState(0),
    [rev, reload] = useState(0)
  const [emp, visit] = useState('')
  const [segment, setSegment] = useState(0),
    [panel, setPanel] = useState(false),
    [orgSearch, orgFind] = useState('')
  const [menu, open] = useState('')
  const [question, ask] = useState(''),
    [busy, run] = useState(false),
    [message, notify] = useState('')
  const [result, show] = useState<{ key: string; value?: DirectoryPage }>()
  const { selected } = useModels()
  const action = useRef<AbortController | null>(null)
  const scroll = useRef(0)
  const table = useRef<HTMLDivElement>(null)
  const directory = useRef<DirectoryPage | undefined>(undefined)
  const req: PageQuery = {
    op: 'directory',
    segment,
    q: q.trim(),
    unit,
    dept,
    tags: [...plan.tags].sort((a, b) => a - b),
    sort: plan.sort,
    desc: plan.desc,
    page,
  }
  const key = JSON.stringify(req)
  const ready = pool.peek(req)
  const current = result?.key === key ? result : ready ? { key, value: ready } : undefined
  const data = current?.value
  function basics(u: string, d: string): ViewPlan {
    if (!u) return initial
    const columns: Field[] = d
      ? ['post', 'grade', 'post_years', 'edu', 'rotation_due', 'work_status']
      : ['dept', 'post', 'grade', 'post_years', 'edu', 'work_status']
    return { ...initial, columns }
  }
  const views = { ...presets, 在册人员: basics(unit, dept) } as Record<string, ViewPlan>
  const active = Object.keys(views).find((p) => views[p].columns.join() === plan.columns.join())
  function adaptScope(u: string, d: string) {
    if (active === '在册人员') change({ ...basics(u, d), tags: plan.tags })
    remember(undefined)
  }
  function stop() {
    action.current?.abort()
    action.current = null
    run(false)
    notify('')
  }
  useEffect(() => () => action.current?.abort(), [])
  useEffect(() => {
    if (emp) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open('')
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [emp])
  useEffect(() => {
    if (emp) return
    let alive = true
    const cached = pool.peek(req)
    if (!cached) show(undefined)
    const read = () =>
      pool.get(req).then(
        (value) => {
          if (!alive) return
          directory.current = { ...value, entries: [] }
          if (page && page * value.size >= value.total) {
            turn(0)
            return
          }
          show({ key, value })
        },
        () => {
          if (alive) show({ key })
        },
      )
    const delay = window.setTimeout(read, cached || !req.q ? 0 : 240)
    return () => {
      alive = false
      clearTimeout(delay)

    }
  }, [key, rev, emp, pool])
  useEffect(() => {
    if (table.current && !emp && data) table.current.scrollTop = scroll.current
  }, [data, emp])
  function resetPage() {
    stop()
    turn(0)
    scroll.current = 0
  }
  function filterUnit(value: string) {
    resetPage()
    if (directory.current) directory.current = { ...directory.current, departments: {}, entries: [] }
    orgFind('')
    search('')
    directory.current = undefined
    adaptScope(value, '')
    setUnit(value)
    setDept('')
  }
  function apply(next: ViewPlan) {
    resetPage()
    remember(plan)
    change(next)
  }
  function refresh() {
    stop()
    pool.reset(true)
    directory.current = undefined
    show(undefined)
    reload((i) => i + 1)
  }
  function sort(sort: Sort) {
    apply({ ...plan, sort, desc: plan.sort === sort ? !plan.desc : false })
  }
  function flip(k: Field) {
    const columns = plan.columns.includes(k) ? plan.columns.filter((f) => f !== k) : [...plan.columns, k]
    if (columns.length) apply({ ...plan, columns, ...(plan.sort === k ? { sort: 'emp', desc: false } : {}) })
  }
  async function generate() {
    if (!selected || !question.trim() || action.current) return
    const c = new AbortController()
    action.current = c
    run(true)
    notify('')
    open('')
    const timer = window.setTimeout(() => c.abort(), 95000)
    try {
      const r = await fetch('api/zx-hr-profile/v1', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        signal: c.signal,
        body: JSON.stringify({
          op: 'roster-plan',
          provider: selected.provider,
          model: selected.model,
          current: plan,
          question: question.trim(),
        }),
      })
      const view = await r.json()
      if (action.current !== c) return
      if (!r.ok || !validatePlan(view)) throw Error('plan')
      action.current = null
      apply(view)
      notify(
        '已生成 · ' +
          (view.columns.length + 1) +
          ' 列' +
          (view.tags.length ? ' · ' + view.tags.length + ' 项人员条件' : ''),
      )
      setPanel(false)
      ask('')
    } catch {
      if (action.current === c) notify('未生成，原名册已保留。请按可选列和人员条件重新描述。')
    } finally {
      window.clearTimeout(timer)
      if (action.current === c) {
        run(false)
        action.current = null
      }
    }
  }
  if (emp) return <>{detail(emp, () => visit(''))}</>
  const meta = data ?? directory.current
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.size ?? 25)))
  const toggle = (m: string) => open(m === menu ? '' : m)
  const head = (k: Sort, title: string) => (
    <th key={k} aria-sort={plan.sort !== k ? 'none' : plan.desc ? 'descending' : 'ascending'}>
      <button onClick={() => sort(k)}>
        {title}
        <span>{plan.sort === k ? (plan.desc ? '↓' : '↑') : '↕'}</span>
      </button>
    </th>
  )
  const titles = ['在册员工', '在岗', '出差', '明年底前待轮岗', '三年内预计退休']
  const symbols = ['people', 'check', 'work', 'restore', 'calendar']
  const departments = Object.entries(meta?.departments ?? {}).sort(([a], [b]) => a.localeCompare(b, 'zh-CN'))
  const orgs = Object.entries(meta?.units ?? {}).sort(
    ([a, x], [b, y]) => Number(b === '集团本部') - Number(a === '集团本部') || y - x,
  )
  const filtered = departments.filter(([name]) => name.includes(orgSearch))
  const selectedScope = dept || short(unit) || '集团整体'
  function pick(i: number) {
    resetPage()
    search('')
    setSegment(i)
    remember(undefined)
    change(
      i === 3
        ? { ...presets['任职与轮岗'] }
        : i === 4
          ? {
              columns: ['dept', 'post', 'grade', 'company_years', 'retirement'],
              sort: 'retirement',
              desc: false,
              tags: [],
            }
          : i === 2
            ? { columns: ['dept', 'post', 'work_status', 'trips', 'hours'], sort: 'trips', desc: true, tags: [] }
            : basics(unit, dept),
    )
  }
  return (
    <section className="hr-container register" onClick={() => open('')}>
      {landing}
      <header>
        {!landing && <button aria-label="返回首页" onClick={back}>
          <I k="back" s={18} />
        </button>}
        <h2>员工花名册</h2>
        <span className="rg-divider" />
        <span>
          {unit ? short(unit) : '集团整体'}
          {dept && '  /  ' + dept}
        </span>
        <span className="rg-spacer" />
        <button aria-label="刷新" onClick={refresh} title="重新读取本地数据文件">
          <I k="restore" s={14} />
          {meta?.date || '刷新'}
        </button>
        <button
          className="rg-go"
          aria-expanded={panel}
          onClick={() => {
            setPanel(!panel)
            notify('')
          }}
        >
          <I k="spark" s={16} />
          智询制表
        </button>
      </header>
      <div className="rg-layout">
        <aside>
          <h3>
            <I k="tree" s={16} />
            组织架构
          </h3>
          <button className="rg-root" aria-pressed={!unit} onClick={() => filterUnit('')}>
            <I k="org" s={16} />
            集团整体<span>{meta?.headcount}</span>
          </button>
          {orgs.map(([name, n]) => (
            <div key={name}>
              <button aria-pressed={unit === name && !dept} title={name} onClick={() => filterUnit(name)}>
                <i>{name === unit ? '⌄' : '›'}</i>
                {short(name)}
                <span>{n}</span>
              </button>
              {name === unit && (
                <section>
                  <input
                    placeholder="查找部门"
                    aria-label="查找部门"
                    value={orgSearch}
                    onChange={(e) => orgFind(e.target.value)}
                  />
                  {filtered.map(([d, v]) => (
                    <button
                      key={d}
                      title={d}
                      aria-pressed={dept === d}
                      onClick={() => {
                        resetPage()
                        search('')
                        adaptScope(unit, d)
                        setDept(d)
                      }}
                    >
                      <strong>{d}</strong>
                      <span>{v}</span>
                    </button>
                  ))}
                  {orgSearch && !filtered.length && <p>没有匹配的部门</p>}
                </section>
              )}
            </div>
          ))}
        </aside>
        <main>
          <div className="rg-metrics">
            {titles.map((title, i) => meta && meta.counts[i]==null && segment!==i ? null : (
              <button
                key={title}
                aria-pressed={segment === i}
                disabled={!!meta && meta.counts[i] == null}
                title={i === 3 ? '统计日之后至下一年末的轮岗计划' : title}
                onClick={() => pick(i)}
              >
                <i>
                  <I k={symbols[i]} s={17} />
                </i>
                <span>{title}</span>
                <b>{meta?.counts[i]?.toLocaleString() ?? (meta ? '未登记' : '—')}</b>
              </button>
            ))}
          </div>
          {panel && (
            <div className="rg-assistant">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void generate()
                }}
              >
                <I k="spark" s={19} />
                <input
                  aria-label="描述花名册"
                  value={question}
                  maxLength={240}
                  disabled={busy}
                  onChange={(e) => {
                    ask(e.target.value)
                    notify('')
                  }}
                  placeholder="描述想看的人员和列，例如按轮岗日期列出部门、岗位和现岗年限"
                />
                <ModelPicker reset={stop} />
                <button
                  type={busy ? 'button' : 'submit'}
                  className="rg-go"
                  disabled={!busy && (!selected || !question.trim())}
                  onClick={
                    busy
                      ? (e) => {
                          e.preventDefault()
                          stop()
                        }
                      : undefined
                  }
                >
                  {busy ? '停止生成' : 'AI 生成名册'}
                </button>
              </form>
              <div className="rg-examples">
                {busy ? (
                  <Loading inline />
                ) : message ? (
                  <span role="status">{message}</span>
                ) : (
                  examples.map((text, i) => (
                    <button key={i} onClick={() => ask(text)}>
                      {['资格与测评交集', '轮岗计划排序', '工时与差旅对照'][i]}
                    </button>
                  ))
                )}
                {!busy && !selected && <span>选择模型后可生成名册</span>}
                <span className="rg-spacer" />
                {prior && (
                  <button
                    onClick={() => {
                      resetPage()
                      change(prior)
                      remember(undefined)
                    }}
                  >
                    撤销调整
                  </button>
                )}
              </div>
            </div>
          )}
          {!panel && message && (
            <div className="rg-examples">
              <span role="status">{message}</span>
              {prior && (
                <button
                  onClick={() => {
                    resetPage()
                    change(prior)
                    remember(undefined)
                  }}
                >
                  撤销调整
                </button>
              )}
            </div>
          )}
          <section className="rg-panel">
            <div className="rg-tools">
              <nav>
                {Object.entries(views).map(([title, p]) => (
                  <button
                    key={title}
                    aria-pressed={title === active}
                    onClick={() => {
                      apply({ ...p, tags: plan.tags })
                    }}
                  >
                    {title === '在册人员' ? '基本信息' : title}
                  </button>
                ))}
                {!active && (
                  <button
                    aria-pressed={true}
                    onClick={(e) => {
                      e.stopPropagation()
                      open('fields')
                    }}
                  >
                    自定义
                  </button>
                )}
              </nav>
              <span className="rg-spacer" />
              <input
                type="text"
                placeholder="姓名或工号"
                aria-label="搜索员工"
                value={q}
                maxLength={40}
                onChange={(e) => {
                  resetPage()
                  search(e.target.value)
                }}
              />
              <button
                aria-expanded={menu === 'tags'}
                onClick={(e) => {
                  e.stopPropagation()
                  toggle('tags')
                }}
              >
                筛选{plan.tags.length ? ' · ' + plan.tags.length : ''} ▾
              </button>
              <button
                aria-expanded={menu === 'fields'}
                onClick={(e) => {
                  e.stopPropagation()
                  toggle('fields')
                }}
              >
                <I k="stack" s={14} />
                显示列
              </button>
              {menu && (
                <div className="rg-pop" onClick={(e) => e.stopPropagation()}>
                  <div>
                    <b>{menu === 'fields' ? '姓名和工号固定显示' : '同时满足以下条件'}</b>
                    <button onClick={() => open('')}>完成</button>
                  </div>
                  {menu === 'fields'
                    ? all.map((k) => (
                        <label key={k}>
                          <input
                            type="checkbox"
                            checked={plan.columns.includes(k)}
                            disabled={plan.columns.length === 1 && plan.columns[0] === k}
                            onChange={() => flip(k)}
                          />
                          {fields[k]}
                        </label>
                      ))
                    : tags.map((t, i) => (
                        <label key={i}>
                          <input
                            type="checkbox"
                            disabled={[5,6,7,9,10,11].includes(i)}
                            checked={plan.tags.includes(i)}
                            onChange={() =>
                              apply({
                                ...plan,
                                tags: plan.tags.includes(i) ? plan.tags.filter((n) => n !== i) : [...plan.tags, i],
                              })
                            }
                          />
                          {t}{[5,6,7,9,10,11].includes(i) ? '（未登记）' : ''}
                        </label>
                      ))}
                </div>
              )}
            </div>
            {plan.tags.length > 0 && (
              <div className="rg-tags">
                {plan.tags.map((i) => (
                  <button key={i} onClick={() => apply({ ...plan, tags: plan.tags.filter((n) => n !== i) })}>
                    {tags[i]} ×
                  </button>
                ))}
                <button onClick={() => apply({ ...plan, tags: [] })}>清除条件</button>
              </div>
            )}
            <div className="rg-table" ref={table}>
              {data && data.entries.length ? (
                <table>
                  <thead>
                    <tr>
                      {head('name', '姓名 / 工号')}
                      {plan.columns.map((k) => head(k, fields[k]))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((row) => (
                      <tr
                        key={row.emp}
                        onClick={() => {
                          stop()
                          scroll.current = table.current?.scrollTop ?? 0
                          visit(row.emp)
                        }}
                      >
                        <td>
                          <button className="rg-person">
                            <Face code={row.emp} name={row.name ?? ''} />
                            <strong>
                              {row.name} <small>{row.emp}</small>
                            </strong>
                          </button>
                        </td>
                        {plan.columns.map((k) => (
                          <td key={k} title={String(row[k] ?? '')}>
                            <span data-status={k === 'work_status' ? row[k] : undefined}>
                              {row[k] == null
                                ? '—'
                                : (k === 'unit' ? short(String(row[k])) : String(row[k])) + (units[k] ?? '')}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="rg-blank" role="status">
                  {!current ? (
                    <Loading />
                  ) : !data ? (
                    <button onClick={refresh}>读取失败，重新读取</button>
                  ) : (
                    '没有符合条件的员工'
                  )}
                </div>
              )}
            </div>
            <footer>
              <b>
                {selectedScope} · {titles[segment]}　{data?.total.toLocaleString() ?? '—'} 人
              </b>
              <span>
                {data?.total
                  ? '第 ' + (page * data.size + 1) + '–' + (page * data.size + data.entries.length) + ' 人'
                  : '员工花名册'}
              </span>
              <span className="rg-spacer" />
              <button
                disabled={!page || !data}
                onClick={() => {
                  scroll.current = 0
                  turn(0)
                }}
              >
                首页
              </button>
              <button
                disabled={!page || !data}
                onClick={() => {
                  scroll.current = 0
                  turn(page - 1)
                }}
              >
                上一页
              </button>
              <span>{data ? page + 1 + ' / ' + pages : '—'}</span>
              <button
                disabled={!data || page + 1 >= pages}
                onClick={() => {
                  scroll.current = 0
                  turn(page + 1)
                }}
              >
                下一页
              </button>
              <button
                disabled={!data || page + 1 >= pages}
                onClick={() => {
                  scroll.current = 0
                  turn(pages - 1)
                }}
              >
                末页
              </button>
            </footer>
          </section>
        </main>
      </div>
    </section>
  )
}
