import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { short } from './GroupBoard'
import { sheet, peers, type Data } from './analysis'
import { pages, splitRows, type Frequency } from './leadership'
import { Block, Dist, Viz, Band } from './BoardViz'
import { EmployeeBoard } from './EmployeeBoard'
import type { Member } from './portrait'
import { who } from './logic'
type Props = {
  x: Data
  enter: (path: number[]) => void
  employee: (code: string) => void
  members?: Member[]
  placeholder: ReactNode
  goto: (tab: number) => void
  page: number
  setPage: (page: number) => void
}
type Value = string | number | null | undefined
export type Numbers = [string, Value, string?, string?][]
const cols = (n: number) => 'repeat(' + n + ',minmax(0,1fr))'
export function NumbersRow({ rows, large = false }: { rows: Numbers; large?: boolean }) {
  return (
    <div className={'bd-metrics' + (large ? ' bd-large' : '')}>
      {rows.map(([k, v, u, sub]) => (
        <div key={k}>
          <span>{k}</span>
          <strong>
            {v ?? '—'}
            {v != null && u && <small>{u}</small>}
          </strong>
          {sub && <em>{sub}</em>}
        </div>
      ))}
    </div>
  )
}
export function Pager({ page, set, size, n }: { page: number; set: (i: number) => void; size: number; n: number }) {
  const max = Math.ceil(n / size)
  return max <= 1 ? null : (
    <div className="bd-pager">
      <button aria-label="上一页" disabled={!page} onClick={() => set(page - 1)}>
        ‹
      </button>
      {page + 1} / {max}
      <button aria-label="下一页" disabled={page >= max - 1} onClick={() => set(page + 1)}>
        ›
      </button>
    </div>
  )
}
function Annual({ x, field, enter }: { x: Data; field: 'size' | 'hires'; enter: Props['enter'] }) {
  const list = x.board?.annual ?? []
  const names = x.units.map((g) => short(g.label))
  const years = [...new Set(list.map((a) => a.year))].sort()
  const values = Object.fromEntries(
    years.map((y) => [y, x.units.map((g) => list.find((a) => a.year === y && a.label === g.label)?.[field] ?? null)]),
  )
  const title = field === 'size' ? '近五年人员规模变化' : '近五年新增人数变化'
  return (
    <Block title={title} icon="trend" right={list.some((a) => a.quality === 'PARTIAL') ? '部分记录 · 人' : '人'}>
      {list.length ? (
        <Viz title={title} values={values} labels={names} pick={(i) => enter([i])} />
      ) : (
        <div className="bd-empty">所选人群无历年快照</div>
      )}
    </Block>
  )
}
function Clock({ time }: { time: string | null }) {
  const [h, m] = (time ?? '00:00').split(':').map(Number)
  return (
    <div className="bd-clock">
      {time && (
        <svg viewBox="0 0 108 108">
          <circle cx="54" cy="54" r="50" fill="none" stroke="currentColor" opacity=".14" strokeWidth="5" />
          {Array.from({ length: 60 }, (_, i) => (
            <path
              key={i}
              d={'M54 8v' + (i % 5 ? 2 : 6)}
              transform={'rotate(' + i * 6 + ' 54 54)'}
              stroke="currentColor"
              strokeWidth={i % 5 ? 1 : 2}
              opacity={i % 5 ? 0.35 : 1}
            />
          ))}
          <path
            d="M54 54V31"
            stroke="var(--bc-ink)"
            strokeLinecap="round"
            strokeWidth="5"
            transform={'rotate(' + (h * 30 + m / 2) + ' 54 54)'}
          />
          <path
            d="M54 54V17"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="3"
            transform={'rotate(' + m * 6 + ' 54 54)'}
          />
          <circle cx="54" cy="54" r="4" fill="currentColor" />
        </svg>
      )}
      <strong>{time ?? '—'}</strong>
    </div>
  )
}
const top = (d: Frequency, n = 4) => {
  const all = Object.entries(d).sort((a, b) => b[1] - a[1])
  if (all.length <= n) return d
  const first = Object.fromEntries(all.slice(0, n - 1))
  first['其余合计'] = all.slice(n - 1).reduce((s, [, v]) => s + v, 0)
  return first
}
function Compare({ x, enter, view }: { x: Data; enter: Props['enter']; view: number }) {
  const all = peers(x)
    .map((g, i) => ({ ...g, i, b: x.board?.groups?.[g.label ?? ''] }))
    .filter((g) => g.b && g.count)
  const [page, set] = useState(0)
  const size = view === 2 ? 6 : 8
  const visible = splitRows(all, page, size)
  const pager = <Pager {...{ page, set, size, n: all.length }} />
  const names = visible.map((g) => short(g.label).replace(/（.*$/, ''))
  const pick = (i: number) => {
    if (visible[i]?.label) enter([x.path[0], visible[i].i])
  }
  const ranks = (key: 'grades' | 'majors', i: number) => (
    <div className="bd-ranks">
      {Object.entries(top(visible[i].b![key], 3)).map(([key, n], j) => (
        <span key={key} title={key} style={{ borderColor: ['#118efe', '#62cdaa', 'var(--hr-series-coral)'][j] }}>
          {key} <b>{n}</b>
        </span>
      ))}
    </div>
  )
  const get = (labels: string[], values: (g: (typeof visible)[number], l: string, i: number) => number | null) =>
    Object.fromEntries(labels.map((l, i) => [l, visible.map((g) => values(g, l, i))]))
  if (!visible.length)
    return (
      <Block title="部门对比">
        <div className="bd-empty">暂无部门分组</div>
      </Block>
    )
  if (view === 2)
    return (
      <Block title="各部门人才结构对比" icon="tree" right={pager}>
        <table>
          <thead>
            <tr>
              {['部门 / 人数', '主要专业', '职级构成', '年末累计计划轮岗', '次年末累计计划轮岗'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((g, i) => (
              <tr key={g.i}>
                <td>
                  <button onClick={() => pick(i)}>
                    {names[i]} · {g.count}
                  </button>
                </td>
                <td>{ranks('majors', i)}</td>
                <td>{ranks('grades', i)}</td>
                <td>{g.b!.current}</td>
                <td>{g.b!.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
    )
  if (view === 1)
    return (
      <div className="bd-row bd-cmp" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Block title="各部门年龄范围" right={'总体均龄 ' + (x.age ?? '—') + ' 岁'}>
          <Viz
            title="年龄范围"
            labels={names}
            kind="line"
            values={get(['最小年龄', '平均年龄', '最大年龄'], (g, _, i) => g.b!.ages[i])}
            pick={pick}
          />
        </Block>
        <Block title="各部门现部门工作年限" right={pager}>
          <Viz
            title="工作年限"
            labels={names}
            values={get(Object.keys(visible[0].b!.service), (g, l) => g.b!.service[l])}
            pick={pick}
          />
        </Block>
      </div>
    )
  return (
    <Block title="部门人数分布" icon="people" right={pager}>
      <Viz
        title="部门人数分布"
        labels={names}
        kind="stack"
        values={get(['在岗', '出差', '休假', '未打卡'], (g, l) => g.b!.status[l] ?? 0)}
        pick={pick}
      />
    </Block>
  )
}
function KeyWork({ x }: { x: Data }) {
  return (
    <div className="bd-strip">
      <b>
        <I k="work" s={17} />
        部门重点工作
      </b>
      {x.board?.tasks?.length ? (
        x.board.tasks.map(({ title, n }, i) => (
          <span key={title} title={title + ' · ' + n + ' 人登记'}>
            <b>{i + 1}</b>
            {title}
          </span>
        ))
      ) : (
        <span>本年未登记任务</span>
      )}
    </div>
  )
}
function Development({ x }: { x: Data }) {
  const p = x.org![1] as Record<string, Value>
  return (
    <NumbersRow
      rows={[
        ['本年累计计划轮岗', p.截至本年末计划轮岗人数, '人'],
        ['次年末累计计划轮岗', p.截至次年末计划轮岗人数, '人'],
        ['未来三年预计退休', x.retire, '人'],
        ['本年新入职', x.hired, '人'],
        ['年内已轮岗', x.transfers, '人'],
        ['年内已晋升', x.promotions, '人'],
      ]}
    />
  )
}
export function Grades({ members, employee, placeholder }: Pick<Props, 'members' | 'employee' | 'placeholder'>) {
  const [page, set] = useState(0)
  const years = ['2025', '2024', '2023']
  const size = 5
  return (
    <Block title="近三年绩效考核" icon="calendar" right={<Pager {...{ page, set, size, n: members?.length ?? 0 }} />}>
      {members ? (
        <table>
          <thead>
            <tr>
              {['登记岗位', '姓名', ...years].map((y) => (
                <th key={y}>{y}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {splitRows(members, page, size).map((r) => (
              <tr key={r.code}>
                <td>{r.post ?? '—'}</td>
                <td>
                  <button data-employee="" onClick={() => employee(r.code)}>
                    {r.name}
                  </button>
                </td>
                {years.map((y) => (
                  <td key={y}>{r.grades?.[y] ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        placeholder
      )}
    </Block>
  )
}
export function ClassicBoard(props: Props) {
  const { x, enter, page, setPage, goto } = props
  if (x.person) return <EmployeeBoard x={x} goto={goto} />
  const root = !x.path.length,
    dept = x.path.length === 2
  const title = root ? '集团画像' : dept ? '部门画像' : who(x) === '集团本部' ? '交易所本部画像' : '单位画像'
  const list = pages(x.path, false)
  const s = x.org![0],
    p = x.org![1] as Record<string, Value>
  const headquarters = x.units.findIndex((g) => g.label === '集团本部')
  const dist = (key: string, title: string, pie = true) => (
    <Dist title={title} data={(s[key] ?? {}) as Frequency} pie={pie} />
  )
  const ages = <Dist title="年龄段分布" data={x.ages} />
  const degree = <Dist title="学历分布" icon="degree" data={x.education} pie />
  const service = { ...(s.司龄 as Frequency) }
  const majors = Object.fromEntries(
    sheet(x, 'majors')[0]
      .rows.slice(0, 4)
      .map(([name, v]) => [String(name), Number(v)]),
  )
  const rest = x.count - Object.values(majors).reduce((a, b) => a + b, 0)
  if (rest > 0) majors['其余及未登记'] = rest
  const stats: Numbers = [
    ['总人数', x.count, '人'],
    ['在岗人数', x.status.在岗 ?? 0, '人'],
    ['出差人数', x.status.出差 ?? 0, '人'],
    ['抽调人数', p.当前抽调人数, '人'],
    ['休假人数', x.status.休假 ?? 0, '人'],
  ]
  const scale = (
    <div className="bd-strip bd-count">
      <b>
        <I k="people" s={23} />
        人员动态
      </b>
      <NumbersRow
        large
        rows={stats.map(([label, v, u], i) => [
          label,
          v,
          u,
          i && typeof v === 'number' ? ((100 * v) / x.count).toFixed(1) + '%' : undefined,
        ])}
      />
    </div>
  )
  const time = (
    <NumbersRow
      large
      rows={[
        ['人均周工时', x.hours, '小时'],
        ['平均下班', x.end],
        ['年内出差', x.trips, '次'],
        ['人均休假', x.leave, '天'],
      ]}
    />
  )
  const mix = dist('性别', '男女分布')
  const party = dist('党群分类', '党群结构')
  const rank = dist('职级分类', '职级分布', false)
  const business = dist('业务序列内职级', '业务序列', false)
  const edu = <Dist title="专业分布" icon="degree" data={majors} pie />
  const tenure = <Dist title="集团工作年限分布" data={service} />
  const hq = () => enter([headquarters])
  const top3 = peers(x)
    .map((g, i) => ({ ...g, i }))
    .filter((g) => g.count && g.dailyEnd)
    .sort((a, b) => b.dailyEnd!.localeCompare(a.dailyEnd!))
    .slice(0, 3)
  return (
    <div className="bd" data-screen={dept ? 'department' : root ? 'group' : 'unit' + page}>
      <div className="bd-head">
        <I k="org" s={22} />
        <strong>{title}</strong>
        <b>{root ? '大连商品交易所集团' : dept ? short(x.units[x.path[0]].label) + ' · ' + who(x) : list[page]}</b>
        <div className="bd-options">
          <details className="bd-help">
            <summary>数据范围</summary>
            <div>
              截至 {x.date}，当前范围在册 {x.count} 人。
              {root ? '五年规模及新增来自各单位年报，部分年度记录不完整。' : ''}
              {dept ? '重点工作按本年登记任务的参与人数排序。绩效按登记年度列示，空缺用横线表示。' : ''}
              现有档案未提供海外背景标识、职能板块、党支部名录和晋升资格判据。轮岗计划按日期累计，已轮岗按生效记录统计。
            </div>
          </details>
          <button aria-pressed={root} onClick={() => enter([])}>
            集团整体
          </button>
          {headquarters >= 0 && (
            <button aria-pressed={!dept && x.path[0] === headquarters} onClick={hq}>
              交易所本部
            </button>
          )}
          {dept && <button onClick={() => enter([x.path[0]])}>上级单位</button>}
          <button onClick={() => goto(1)}>
            <I k="tree" s={15} />
            {dept ? '花名册' : '组织架构'}
          </button>
        </div>
      </div>
      {list.length > 1 && (
        <div className="bd-tabs">
          {list.map((t, i) => (
            <button key={t} aria-pressed={page === i} onClick={() => setPage(i)}>
              <I k={['people', 'calendar', 'degree'][i]} s={17} />
              {t}
            </button>
          ))}
        </div>
      )}
      {root ? (
        <>
          {scale}
          <div className="bd-branches">
            {x.units.map((g, i) => (
              <button key={i} disabled={!g.label || !g.count} onClick={() => enter([i])}>
                <I k="org" s={16} />
                {short(g.label)} <b>{g.count}</b>
                <I k="right" s={14} />
              </button>
            ))}
          </div>
          <Band title="组织结构与人员变化" icon="tree" cols="1fr 1.25fr 1.25fr">
            <Dist
              title="组织结构"
              data={Object.fromEntries(x.units.map((g) => [short(g.label), g.count]))}
              pie
              pick={(i) => enter([i])}
            />
            <Annual x={x} field="size" enter={enter} />
            <Annual x={x} field="hires" enter={enter} />
          </Band>
          <Band title="人员结构" cols={cols(5)}>
            {party}
            {mix}
            {ages}
            {tenure}
            <Dist title="出生地区" data={x.board?.origin ?? {}} pie />
          </Band>
          <div className="bd-row" style={{ gridTemplateColumns: '1.2fr 1fr' }}>
            <Band title="学历与专业结构" icon="degree" cols={cols(2)}>
              {degree}
              {edu}
            </Band>
            <Band title="工作投入" icon="clock" cols="1fr">
              <div className="bd-block">{time}</div>
            </Band>
          </div>
        </>
      ) : dept ? (
        <>
          <KeyWork x={x} />
          {scale}
          <Development x={x} />
          <div className="bd-row" style={{ gridTemplateColumns: '2.3fr 1fr .86fr' }}>
            <Band title="人员结构" cols="1fr">
              <div className="bd-stack">
                <div className="bd-row" style={{ gridTemplateColumns: cols(3) }}>
                  {mix}
                  {degree}
                  {party}
                </div>
                <div className="bd-row" style={{ gridTemplateColumns: cols(2) }}>
                  {ages}
                  {rank}
                </div>
              </div>
            </Band>
            <Band title="任职年限" icon="work" cols="1fr">
              <div className="bd-stack">
                <Dist title="本部门工作年限" data={x.board?.service ?? {}} />
                {tenure}
              </div>
            </Band>
            <Band title="工作投入" icon="clock" cols="1fr">
              <Block title="平均下班时间" icon="clock">
                <Clock time={x.end} />
                <NumbersRow
                  rows={[
                    ['人均周工时', x.hours],
                    ['打卡记录', x.punches],
                  ]}
                />
              </Block>
            </Band>
          </div>
          <Grades {...props} />
        </>
      ) : page === 0 ? (
        <>
          {scale}
          <NumbersRow
            rows={[
              ['本年新入职', x.hired, '人'],
              ['本年已轮岗', x.transfers, '人'],
              ['本年已晋升', x.promotions, '人'],
              ['本年提拔中层', p.年内提拔中层有证人数, '人'],
              ['本年转任', p.年内转任人数, '人'],
            ]}
          />
          <div className="bd-row" style={{ gridTemplateColumns: cols(5) }}>
            <Dist title="主要岗位" data={top(s.岗位人数前十 as Frequency, 5)} />
            {party}
            {mix}
            {dist('民族分类', '民族分布')}
            <Dist title="出生地" data={x.board?.origin ?? {}} pie />
          </div>
          <div className="bd-row bd-cmp" style={{ gridTemplateColumns: '1fr 1.17fr 1fr' }}>
            <Compare x={x} enter={enter} view={page} />
            {rank}
            {business}
          </div>
          <div className="bd-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
            <Block title="工作投入" icon="clock">
              {time}
            </Block>
            <Block title="平均下班时间 TOP 3 部门" icon="clock">
              {top3.map((g) => (
                <button className="bd-time" key={g.i} onClick={() => enter([x.path[0], g.i])}>
                  {g.label}
                  <b>{g.dailyEnd}</b>
                </button>
              ))}
            </Block>
          </div>
        </>
      ) : page === 1 ? (
        <>
          <Band title="年龄分析" cols={cols(3)}>
            <Dist title="年龄段分布" data={x.board?.age ?? {}} />
            {dist('中层六档年龄（按总监及副总监）', '中层年龄分布', false)}
            {tenure}
          </Band>
          <NumbersRow
            rows={[
              ['本年剩余预计退休', x.board?.retiring, '人'],
              ['未来三年预计退休', x.retire, '人'],
              ['本年转任', p.年内转任人数, '人'],
              ['平均年龄', x.age, '岁'],
            ]}
          />
          <Compare view={page} enter={enter} x={x} />
        </>
      ) : (
        <>
          <div className="bd-row" style={{ gridTemplateColumns: cols(5) }}>
            {degree}
            {edu}
            {rank}
            {business}
            <Dist title="学位分布" data={top(s.学位登记 as Frequency, 6)} pie />
          </div>
          <Compare view={page} enter={enter} x={x} />
          <Band title="人才发展计划" cols="1fr" icon="trend">
            <Development x={x} />
          </Band>
        </>
      )}
    </div>
  )
}
