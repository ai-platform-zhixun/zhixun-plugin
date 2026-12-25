import { Loading } from './Loading'
import { Face } from './Face'
import { Pager } from './ClassicBoard'
import { layers, splitRows } from './leadership'
import type { Key } from './studio'
import { GroupBoard, short } from './GroupBoard'
import { Trend } from './Trend'
import { useState, useEffect, type ReactNode } from 'react'
import { I } from './Charts'
import { useSnapshots } from './Scope'
import { who } from './logic'
import { type Data, fmt } from './analysis'
import { workload, type Member, type WorkView } from './portrait'

type Enter = (path: number[]) => void
type Visit = (code: string) => void
const number = (v: unknown) => (v == null ? '—' : String(v))
const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + '%' : '—')
const time = (n: number | null) => (n == null ? '—' : Number(n.toFixed(3)) + ' 小时')
const colors = ['var(--blue)', 'var(--jade)', '#9481ea', '#e79a30', '#38aecc']
export function useRoster(x: Data, enabled: boolean) {
  const pool = useSnapshots()
  const [loaded, set] = useState<{ key: string; list: Member[] }>(),
    [error, fail] = useState(false),
    [counter, again] = useState(0)
  const key = JSON.stringify({ path: x.path, tags: x.tags, roster: true })
  const unit = x.units?.[x.path[0]]?.label,
    dept = x.depts?.[x.path[1]]?.label
  useEffect(() => {
    if (!enabled) return
    const cancel = new AbortController()
    fail(false)
    pool
      .get(JSON.parse(key))
      .then((y) => {
        if (cancel.signal.aborted) return
        const rows: Member[] = y.roster
        if (
          y.unit !== unit ||
          y.dept !== dept ||
          JSON.stringify({ path: y.path, tags: y.tags, roster: true }) !== key ||
          rows.length !== x.count ||
          new Set(rows.map((r) => r.code)).size !== rows.length ||
          rows.some((r) => !r.code || r.daily.length !== 5) ||
          rows.filter((r) => r.hours != null).length !== x.weeks
        )
          throw Error('scope')
        set({ key, list: rows.map((r) => ({ ...r, hours: r.hours == null ? null : Number(r.hours.toFixed(2)) })) })
      })
      .catch(() => {
        if (!cancel.signal.aborted) {
          set(undefined)
          fail(true)
        }
      })
    return () => cancel.abort()
  }, [key, unit, dept, x.count, x.weeks, counter, enabled])
  return {
    list: enabled && loaded?.key === key ? loaded.list : undefined,
    placeholder: error ? (
      <button onClick={() => again((v) => v + 1)}>名册读取失败，重新连接</button>
    ) : (
      <span>正在核对部门记录…</span>
    ),
  }
}

export function Timeline({ x }: { x: Data }) {
  return (
    <Trend
      title="日班人均工时"
      points={x.days.map((d) => ({ label: d.date.slice(5), value: d.hours }))}
      format={(v) => v.toFixed(2) + ' 小时'}
    />
  )
}
function Measures({ items }: { items: [string, unknown][] }) {
  return (
    <div className="px-measures">
      {items.map(([k, v]) => (
        <div key={k}>
          <strong>{number(v)}</strong>
          <span>{k}</span>
        </div>
      ))}
    </div>
  )
}
export function Dash({
  x,
  enter,
  goto,
  explain,
  board,
}: {
  x: Data
  enter: Enter
  goto: (t: number) => void
  explain: (q: string, s: string[], focus?: Key[]) => void
  board: boolean
}) {
  const [open, toggle] = useState('')
  const card = (t: number, icon: string, title: string, note: string, detail: string, body: ReactNode) => (
    <section className="px-tile">
      <div className="px-heading">
        <button aria-label={'进入' + title} onClick={() => goto(t)}>
          <I k={icon} />
          {title}
          <I k="right" s={15} />
        </button>
        {!board && (
          <button
            className="px-ai"
            aria-label={title + '摘要解读'}
            aria-expanded={open === title}
            onClick={() => {
              toggle(open === title ? '' : title)
              if (open !== title) explain('解读' + title, [note, detail])
            }}
          >
            <I k="spark" s={16} />
            AI 解读
          </button>
        )}
      </div>
      {!board && <p>{note}</p>}
      {!board && open === title && <div className="px-detail">{detail}</div>}
      <div className="px-visual">{body}</div>
    </section>
  )
  if (x.person) {
    const { 基本信息: b, 关键历练: h, 能力素质: c, 成就信息: r, 工作投入: w } = x.person
    const roles = (h.任职段 as Record<string, string>[])
      .slice()
      .sort((a, b) => String(b.开始).localeCompare(String(a.开始)))
      .slice(0, 3)
    const certs = c.资格 as Record<string, string>[]
    return (
      <div className="px-dash">
        {card(
          4,
          'medal',
          '成就信息',
          '本年关联签报 ' + number(r.本年关联签报份数) + ' 份，研究文稿 ' + number(r.本年关联研究文稿份数) + ' 份。',
          '材料按关联记录统计，具体贡献需核对署名和任务分工。',
          <Measures
            items={[
              ['累计签报', r.关联签报份数],
              ['研究文稿', r.关联研究文稿份数],
              ['任务登记', (r.任务登记 as unknown[]).length],
            ]}
          />,
        )}
        {card(
          3,
          'layers',
          '能力素质',
          '已登记 ' + number(c.资格登记条数) + ' 条专业资格。',
          '资格登记不代表当前有效，需结合岗位要求、测评和实际经历核查。',
          <div className="px-milestones">
            {certs.slice(0, 3).map((v, i) => (
              <div key={i}>
                <span>{v.颁发日期 ?? '日期未登记'}</span>
                {v.资格名称}
              </div>
            ))}
            {!certs.length && <span>暂无资格登记，可查看历史测评记录。</span>}
          </div>,
        )}
        {card(
          2,
          'stack',
          '关键历练',
          '历任 ' + number(h.内部主任职不同岗位名称数) + ' 个主职岗位，轮岗 ' + number(h.轮岗事件数) + ' 次。',
          '现岗位任职 ' + number(b.现岗整月) + ' 个月。任职经历按开始时间倒序排列。',
          <div className="px-milestones">
            {roles.map((r, i) => (
              <div key={i}>
                <span>{r.开始}</span>
                {r.岗位}
              </div>
            ))}
            {!roles.length && '暂无任职记录'}
          </div>,
        )}
        {card(
          5,
          'clock',
          '工作投入',
          '完整周 ' + number(w.完整周合计小时) + ' 小时，平均下班 ' + number(w.平均下班时间) + '。',
          '年内出差 ' +
            number(w.年内已完成出差次数) +
            ' 次，休假 ' +
            number(w.休假天数) +
            ' 天。图中仅含有效日班记录。',
          <Timeline x={x} />,
        )}
      </div>
    )
  }
  return <GroupBoard x={x} goto={goto} board={board} ask={explain} />
}
export function Identity({
  x,
  goto,
  origin,
  back,
}: {
  x: Data
  goto: (n: number) => void
  origin?: string
  back: () => void
}) {
  const b = x.person!.基本信息
  const duration = (k: string) => {
    const v = b[k]
    return typeof v === 'number'
      ? (v >= 12 ? Math.floor(v / 12) + ' 年 ' : '') + (v % 12 || !v ? (v % 12) + ' 个月' : '')
      : '—'
  }
  return (
    <section className="px-id">
      <Face name={who(x)} photo={typeof b.照片 === 'string' ? b.照片 : undefined} />
      <h2>{who(x)}</h2>
      <p>{number(b.登记岗位)}</p>
      <button aria-label="查看完整基本信息" onClick={() => goto(1)}>
        基本信息 <I k="right" s={15} />
      </button>
      <dl>
        {[
          ['工号', b.工号],
          ['单位', b.单位],
          ['部门', b.部门],
          ['职级', b.职级],
          ['学历', b.最高学历],
          ['专业', b.专业],
          ['司龄', duration('司龄整月')],
          ['现岗', duration('现岗整月')],
        ].map(([k, v]) => (
          <div key={String(k)}>
            <dt>{String(k)}</dt>
            <dd>{k === '部门' && origin === v ? <button onClick={back}>{origin}</button> : number(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
export function Tree({
  x,
  enter,
  employee,
  roster,
}: {
  x: Data
  enter: Enter
  employee: Visit
  roster: ReturnType<typeof useRoster>
}) {
  const unit = x.path[0],
    dept = x.path[1]
  const [branch, expand] = useState(unit ?? x.units.findIndex((g) => g.label === '集团本部' && g.count > 0))
  const pool = useSnapshots()
  const [result, put] = useState<Data | undefined>(() => pool.peek({ path: [branch], tags: x.tags })),
    [failed, fail] = useState(false),
    [retry, again] = useState(0)
  const [search, filter] = useState('')
  useEffect(() => {
    if (unit != null || branch < 0) return
    const c = new AbortController()
    fail(false)
    pool
      .get({ path: [branch], tags: x.tags })
      .then((y) => {
        if (c.signal.aborted) return
        if (
          y.path.length !== 1 ||
          y.path[0] !== branch ||
          JSON.stringify(y.tags) !== JSON.stringify(x.tags) ||
          y.units[branch].label !== x.units[branch].label
        )
          throw Error('scope')
        put(y)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [branch, unit, retry, x])
  const child = unit != null ? x : result?.path[0] === branch ? result : undefined
  const match = (v: string) => v.toLowerCase().includes(search.trim().toLowerCase())
  const depts = child?.depts.map((v, i) => ({ ...v, i })).filter((v) => match(v.label ?? '未登记') && v.count > 0)
  const [page, setPage] = useState(0)
  const [chosen, choose] = useState<number>()
  const visible = splitRows(depts ?? [], page, 4)
  const selected = dept ?? visible.find((d) => d.i === chosen)?.i ?? visible.find((d) => d.label)?.i
  const selectedDept = selected == null ? null : child?.depts[selected]
  const current =
    child && selectedDept && selected != null
      ? { ...child, path: [branch, selected], count: selectedDept.count, weeks: selectedDept.weeks }
      : undefined
  const branchRoster = useRoster(current ?? x, dept == null && !!current && !!selectedDept?.label)
  const activeRoster = dept != null ? roster : branchRoster
  const members = activeRoster.list?.filter((r) => dept == null || match(r.name + ' ' + r.post))
  const tiers = layers(members ?? [])
  const units = x.units
    .map((u, i) => ({ ...u, i }))
    .filter((u) => (unit == null ? u.count > 0 : u.i === unit))
    .sort((a, b) => Number(b.label === '集团本部') - Number(a.label === '集团本部'))
  const pathLabel = short(x.units[branch]?.label)
  const branchLine = (position: number, n: number) => {
    if (n <= 1 || position < 0) return null
    const offset = ((position + 0.5) / n - 0.5) * 100
    return (
      <span
        className="ot-wire"
        style={{
          left: Math.min(50, 50 + offset) + '%',
          width: Math.abs(offset) + '%',
          borderLeft: offset < 0 ? '1px solid var(--l)' : 'none',
          borderRight: offset > 0 ? '1px solid var(--l)' : 'none',
        }}
      />
    )
  }
  const people = (list: Member[], title: string) => (
    <div className="ot-tier" key={title}>
      <div className="ot-title">
        {title} · {list.length}
      </div>
      <div className="ot-row">
        {list.map((m) => (
          <button data-member="" key={m.code} onClick={() => employee(m.code)}>
            <Face name={m.name} photo={m.photo} />
            <div>
              <b>{m.name}</b>
              <span title={m.post ?? ''}>{m.post ?? '岗位未登记'}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
  return (
    <section className="px-tree ot">
      <div className="px-heading">
        <h3>
          <I k="tree" s={18} />
          组织架构
        </h3>
        <span>按登记岗位分层</span>
        <input
          aria-label="搜索当前分支"
          value={search}
          onChange={(e) => {
            filter(e.target.value)
            setPage(0)
            choose(undefined)
          }}
          placeholder={dept == null ? '查找下属部门' : '姓名或岗位'}
        />
      </div>
      <div className="ot-root">
        <button onClick={() => enter([])}>
          <I k="org" s={18} />
          大连商品交易所集团{unit == null && ' · ' + x.count + ' 人'}
        </button>
      </div>
      <div className="ot-level">
        {units.map((u) => (
          <div key={u.i} data-on={branch === u.i}>
            <button disabled={!u.label} title={u.label ?? ''} onClick={() => enter([u.i])}>
              {short(u.label)}
              <span>{unit == null ? u.count + ' 人' : ''}</span>
            </button>
            {unit == null && (
              <button
                aria-label={'展开' + short(u.label)}
                aria-expanded={branch === u.i}
                disabled={!u.label}
                onClick={() => {
                  filter('')
                  expand(u.i)
                  choose(undefined)
                  setPage(0)
                }}
              >
                <I k={u.i === branch ? 'arrow' : 'right'} s={15} />
              </button>
            )}
          </div>
        ))}
        {branchLine(
          units.findIndex((u) => u.i === branch),
          units.length,
        )}
      </div>
      <div className="ot-tier">
        <div className="ot-title">{pathLabel} · 分管领导未登记</div>
        {dept == null && <Pager {...{ page, set: setPage, size: 4, n: depts?.length ?? 0 }} />}
        {failed ? (
          <button onClick={() => again((n) => n + 1)}>重新读取部门</button>
        ) : !depts ? (
          <Loading />
        ) : !visible.length && dept == null ? (
          '未找到匹配部门'
        ) : (
          <div className="ot-level">
            {(dept == null ? visible : [{ ...x.depts[dept], i: dept, count: x.count }]).map((d) => (
              <div data-on={selected === d.i} key={d.i}>
                <button data-dept={d.i} disabled={!d.label} onClick={() => enter([branch, d.i])}>
                  {d.label ?? '未登记'}
                  <span>{d.count} 人</span>
                </button>
                {dept == null && (
                  <button
                    aria-label={'查看' + d.label + '成员'}
                    disabled={!d.label}
                    aria-expanded={selected === d.i}
                    onClick={() => choose(d.i)}
                  >
                    <I k={selected === d.i ? 'arrow' : 'right'} s={15} />
                  </button>
                )}
              </div>
            ))}
            {dept == null &&
              branchLine(
                visible.findIndex((d) => d.i === selected),
                visible.length,
              )}
          </div>
        )}
      </div>
      {selectedDept && (
        <div className="ot-team" aria-label={selectedDept.label + '岗位层级'}>
          {!members ? (
            activeRoster.placeholder
          ) : members.length ? (
            <>
              {tiers[0].length > 0 && people(tiers[0], selectedDept.label + ' · 正职')}
              {tiers[1].length > 0 && people(tiers[1], '副职')}
              {tiers[2].length > 0 &&
                people(tiers[2], (tiers[0].length || tiers[1].length ? '' : selectedDept.label + ' · ') + '部门成员')}
            </>
          ) : (
            '未找到匹配成员'
          )}
        </div>
      )}
    </section>
  )
}
export function Effort({
  roster,
  view,
  change,
  employee,
}: {
  roster: ReturnType<typeof useRoster>
  view: WorkView
  change: (v: WorkView) => void
  employee: Visit
}) {
  const { list, placeholder } = roster
  if (!list) return <section className="px-load">{placeholder}</section>
  const w = workload(list),
    heat = view === 'heat',
    rows = view === 'high' ? w.high : view === 'low' ? w.low : w.sorted
  const max = Math.max(1, w.valid[0]?.hours ?? 0)
  return (
    <section className="px-load">
      <div className="px-heading">
        <h3>
          <I k="chart" />
          人员工时分布
        </h3>
        <span>12 月 7 日 – 13 日　中位数 {time(w.median)}</span>
        <div>
          {(['all', 'high', 'low', 'heat'] as const).map((v, i) => (
            <button key={v} aria-pressed={v === view} onClick={() => change(v)}>
              {['全部', '高于中位数', '低于中位数', '日班热力图'][i]}
            </button>
          ))}
        </div>
      </div>
      <div className="dx-load">
        <span>
          有效记录{' '}
          <b>
            {w.valid.length} / {list.length} 人
          </b>
        </span>
        <span>
          人均 <b>{time(w.mean)}</b>
        </span>
        <span>
          最低{' '}
          {w.valid.length > 0 && <button onClick={() => employee(w.valid.at(-1)!.code)}>{w.valid.at(-1)!.name}</button>}{' '}
          <b>{time(w.valid.at(-1)?.hours ?? null)}</b>
        </span>
        <span>
          最高 {w.valid.length > 0 && <button onClick={() => employee(w.valid[0].code)}>{w.valid[0].name}</button>}{' '}
          <b>{time(w.valid[0]?.hours ?? null)}</b>
        </span>
        <details>
          <summary>饱和度依据</summary>
          仅有一个完整周的登记工时。需核对同周排班、休假、出差和任务量，才能判断饱和度。缺失记录不计入均值和分组。
        </details>
      </div>
      <div className="px-distribution" data-heat={heat}>
        <div>
          <span>员工</span>
          <span>登记岗位</span>
          {heat ? (
            ['一', '二', '三', '四', '五'].map((t) => <span key={t}>周{t}</span>)
          ) : (
            <span>完整周工时　·　虚线为部门当前人群中位数</span>
          )}
          <span>小时</span>
        </div>
        {rows.map((m) => (
          <button key={m.code} data-hours-member="" onClick={() => employee(m.code)}>
            <strong>{m.name}</strong>
            <span title={m.post ?? ''}>{m.post ?? '—'}</span>
            {heat ? (
              m.daily.map((v, i) => (
                <b
                  key={i}
                  style={
                    v == null
                      ? {}
                      : {
                          background: 'var(--c' + Math.max(0, Math.min(6, Math.floor(v) - 5)) + ')',
                          color: v >= 9 ? 'var(--hot)' : 'var(--ink)',
                        }
                  }
                >
                  {v ?? '—'}
                </b>
              ))
            ) : (
              <i>
                {m.hours != null && (
                  <em
                    style={{
                      width: (m.hours / max) * 100 + '%',
                      background: m.hours > w.median! ? 'var(--blue)' : 'var(--jade)',
                    }}
                  />
                )}
                {w.median != null && <u style={{ left: (100 * w.median) / max + '%' }} />}
              </i>
            )}
            <b>{m.hours ?? '—'}</b>
          </button>
        ))}
        {!rows.length && <p>此范围没有符合条件的人员。</p>}
      </div>
    </section>
  )
}
