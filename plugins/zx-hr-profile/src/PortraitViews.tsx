import { fieldRows, type Metric } from './dimensions'
import { Trend } from './Trend'
import { useState, useEffect, type ReactNode } from 'react'
import { I } from './Charts'
import { request } from './Scope'
import { who } from './logic'
import { type Data, fmt } from './analysis'
import { workload, type Member, type WorkView } from './portrait'

type Enter = (path: number[]) => void
type Visit = (code: string) => void
const number = (v: unknown) => (v == null ? '—' : String(v))
const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + '%' : '—')
const time = (n: number | null) => (n == null ? '—' : Number(n.toFixed(3)) + ' 小时')
const short = (name: string | null) =>
  name
    ?.replace('北京大商所期货与期权研究中心有限公司', '研究中心')
    .replace('大连商品交易所行政服务有限责任公司', '行政服务公司')
    .replace('大连飞创信息技术有限公司', '飞创公司')
    .replace('大商所飞泰测试技术有限公司', '飞泰公司') ?? '未登记'
const colors = ['var(--blue)', 'var(--jade)', '#9481ea', '#e79a30', '#38aecc']
export function useRoster(x: Data, enabled: boolean) {
  const [list, set] = useState<Member[]>(),
    [error, fail] = useState(false),
    [counter, again] = useState(0)
  const key = JSON.stringify({ path: x.path, tags: x.tags, roster: true })
  const unit = x.units?.[x.path[0]]?.label,
    dept = x.depts?.[x.path[1]]?.label
  useEffect(() => {
    if (!enabled) return
    const cancel = new AbortController()
    fail(false)
    request(JSON.parse(key), cancel.signal)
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
        set(rows.map((r) => ({ ...r, hours: r.hours == null ? null : Number(r.hours.toFixed(2)) })))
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
    list,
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
function Units({ x, enter }: { x: Data; enter: Enter }) {
  const dept = x.path.length === 2
  const items = dept
    ? Object.entries(x.org![0].岗位人数前十 as Record<string, number>).map(([label, count]) => ({ label, count }))
    : x.path.length
      ? x.depts
      : x.units
  const max = Math.max(1, ...items.map((o) => o.count))
  return (
    <div className="px-bars">
      {items
        .map((r, i) => ({ r, i }))
        .sort((a, b) => b.r.count - a.r.count)
        .slice(0, 5)
        .map(({ r, i }, j) => (
          <button
            key={i}
            disabled={dept || !r.label || !r.count}
            title={r.label ?? ''}
            onClick={() => enter([...x.path, i])}
          >
            <span>{short(r.label)}</span>
            <i>
              <em style={{ width: (100 * r.count) / max + '%', background: colors[j] }} />
            </i>
            <b>{r.count} 人</b>
          </button>
        ))}
    </div>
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
function Breakdowns({ x, goto }: { x: Data; goto: (t: number) => void }) {
  const items: [Metric, string, number, string][] = [
    ['schooling', '学历构成', 1, 'layers'],
    ['postYears', '现岗年限', 1, 'clock'],
    ['retirement', '预计退休', 2, 'people'],
    ['certificates', '资格类别', 3, 'spark'],
  ]
  return (
    <div className="iq-breakdowns">
      {items.map(([metric, title, tab, icon]) => {
        const values = fieldRows(x, metric)
        if (!values.length) return null
        if (metric !== 'postYears') values.sort((a, b) => b.raw - a.raw)
        const max = Math.max(1, ...values.map((v) => v.raw))
        return (
          <section key={metric}>
            <button type="button" className="iq-title" aria-label={'查看' + title} onClick={() => goto(tab)}>
              <I k={icon} />
              {title}
              <I k="right" s={14} />
            </button>
            <div className="iq-list">
              {values.map(({ label, raw }, j) => (
                <div key={label} title={label + ' · ' + raw + ' 人'}>
                  <span>
                    <i style={{ background: colors[j % colors.length] }} />
                    {label}
                  </span>
                  <b>{raw} 人</b>
                  <em style={{ width: (raw * 100) / max + '%', background: colors[j % colors.length] }} />
                </div>
              ))}
            </div>
          </section>
        )
      })}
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
  explain: (q: string, s: string[]) => void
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
  const p = x.org![1],
    a = x.org![2]
  const structure =
    x.path.length === 2
      ? '本部门在册 ' + x.count + ' 人，按登记岗位展示。'
      : (x.path.length ? x.depts : x.units).filter((v) => v.count > 0 && v.label).length +
        (x.path.length ? ' 个部门' : ' 个一级单位') +
        '有在册人员。'
  return (
    <>
      <section className="px-kpis">
        {['在册', '在岗', '出差', '休假', '未打卡', '抽调'].map((k, i) => (
          <button key={k} onClick={() => goto(2)}>
            <span>
              <i style={{ background: colors[i % 5] }} />
              {k}
              {i === 5 ? ' · 单列' : ''}
            </span>
            <strong>{number(i === 0 ? x.count : i === 5 ? p.当前抽调人数 : (x.status[k] ?? 0))}</strong>
          </button>
        ))}
      </section>
      <div className="px-dash">
        {card(
          1,
          'tree',
          '组织结构',
          structure,
          '平均年龄 ' + number(x.age) + ' 岁，硕士及以上 ' + x.masters + ' 人。进入组织结构可展开下级或查找部门成员。',
          <Units x={x} enter={enter} />,
        )}
        {card(
          2,
          'people',
          '人员配置',
          '未来至次年末有 ' + number(p.快照次日至次年末计划轮岗人数) + ' 人计划轮岗。',
          '截至次年末累计计划轮岗 ' +
            number(p.截至次年末计划轮岗人数) +
            ' 人，包含既往计划。未来三年预计退休 ' +
            number(x.retire) +
            ' 人。',
          <Measures
            items={[
              ['年内入职在册', x.hired],
              ['年内轮岗', x.transfers],
              ['年内晋升', x.promotions],
              ['三年内预计退休', x.retire],
            ]}
          />,
        )}
        {card(
          3,
          'layers',
          '组织能力',
          '资格登记与 360 测评同时覆盖 ' + number(a.资格与360交集) + ' 人。',
          '登记资格 ' + x.certificates + ' 条，任务登记 ' + x.tasks + ' 条。独立履职能力需结合任务角色核实。',
          <div className="px-rings">
            {[
              ['资格登记', x.qualified],
              ['360 测评', x.reviews],
            ].map(([k, n], i) => (
              <div key={k}>
                <div
                  style={{
                    background: 'conic-gradient(' + colors[i] + ' ' + pct(Number(n), x.count) + ', var(--grid) 0)',
                  }}
                >
                  <b>{pct(Number(n), x.count)}</b>
                </div>
                <span>
                  {k}
                  <strong>{n} 人</strong>
                </span>
              </div>
            ))}
          </div>,
        )}
        {card(
          4,
          'clock',
          '工时投入',
          '完整周人均 ' + number(x.hours) + ' 小时，平均下班 ' + number(x.end) + '。',
          '12 月 7 日至 13 日共 ' + x.weeks + ' 个有效人周。进入部门可查看人员差异和日班记录。',
          <Timeline x={x} />,
        )}
      </div>
      <Breakdowns x={x} goto={goto} />
    </>
  )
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
      <div className="px-monogram">{who(x).slice(0, 1)}</div>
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
  const [result, put] = useState<Data>(),
    [failed, fail] = useState(false),
    [retry, again] = useState(0)
  const [search, filter] = useState('')
  useEffect(() => {
    if (unit != null || branch < 0) return
    const c = new AbortController()
    fail(false)
    request({ path: [branch], tags: x.tags }, c.signal)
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
  const members = roster.list?.filter((r) => match(r.name + ' ' + r.post))
  return (
    <section className="px-tree">
      <div className="px-heading">
        <h3>
          <I k={dept == null ? 'tree' : 'people'} />
          {dept == null ? '组织架构' : '部门成员'}
        </h3>
        <input
          aria-label="搜索当前分支"
          placeholder={dept == null ? '搜索下属部门' : '搜索姓名或岗位'}
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      {dept != null ? (
        <div className="px-people">
          {!members
            ? roster.placeholder
            : members.length
              ? members.map((m) => (
                  <button key={m.code} data-member="" onClick={() => employee(m.code)}>
                    <b>{m.name[0]}</b>
                    <div>
                      <strong>{m.name}</strong>
                      <span>{m.post ?? '岗位未登记'}</span>
                    </div>
                    <I k="right" s={15} />
                  </button>
                ))
              : '未找到匹配成员'}
        </div>
      ) : (
        <div className="px-branches" data-unit={unit != null}>
          <button className="px-root" onClick={() => enter([])}>
            <I k="org" s={26} />
            大连商品交易所集团{unit == null && <strong>{x.count} 人</strong>}
          </button>
          <div className="px-units">
            {x.units
              .map((u, i) => ({ u, i }))
              .filter(({ i }) => unit == null || i === unit)
              .sort((a, b) => Number(b.u.label === '集团本部') - Number(a.u.label === '集团本部'))
              .map(({ u, i }) => (
                <div key={i} data-branch={branch === i}>
                  <button
                    title={u.label ?? ''}
                    disabled={!u.label || (unit == null && !u.count)}
                    onClick={() => enter([i])}
                  >
                    {short(u.label)}
                    <b>{unit != null ? x.count : u.count} 人</b>
                  </button>
                  {unit == null && (
                    <button
                      aria-label={'展开' + short(u.label)}
                      disabled={!u.label || !u.count}
                      aria-expanded={branch === i}
                      onClick={() => {
                        filter('')
                        expand(branch === i ? -1 : i)
                      }}
                    >
                      <I k={branch === i ? 'arrow' : 'right'} />
                    </button>
                  )}
                </div>
              ))}
          </div>
          <div className="px-leaves">
            {branch < 0 ? (
              '展开一级单位查看下属部门'
            ) : failed ? (
              <button onClick={() => again((i) => i + 1)}>重新读取部门</button>
            ) : !depts ? (
              '正在读取部门…'
            ) : !depts.length ? (
              '未找到匹配部门'
            ) : (
              depts.map((d) => (
                <button key={d.i} data-dept={d.i} disabled={!d.label} onClick={() => enter([branch, d.i])}>
                  {d.label ?? '未登记'}
                  <b>{d.count} 人</b>
                </button>
              ))
            )}
          </div>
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
          最低 <b>{time(w.valid.at(-1)?.hours ?? null)}</b>
        </span>
        <span>
          最高 <b>{time(w.valid[0]?.hours ?? null)}</b>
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
