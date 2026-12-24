import React, { type ReactNode } from 'react'
import {
  employeeDetails,
  weekly,
  weeks,
  days,
  person as mine,
  delivery,
  operations as ops,
  average,
  type Row,
  type Metric,
} from './model'
const paths: Record<string, string> = {
  degree: 'm2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7',
  report: 'M18 9V4H4v16h8M8 8h6m-6 4h4m-4 4h2M18 11q1 5 5 5-4 1-5 6-1-5-5-6 4 0 5-5Z',
  trend: 'M3 18l6-7 4 4 8-10M14 5h7v7',
  compare: 'M12 3v18M3 6h6v12H3zM15 10h6v8h-6z',
  closePane: 'M2 4h20v16H2zM8 4v16m7-11-3 3 3 3m-3-3h7',
  newChat: 'M14 17h-3l-5 4v-4H3V4h17v8m-2 2v8m-4-4h8',
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  tree: 'M9 3h6v6H9zM2 15h6v6H2zM16 15h6v6h-6zM12 9v3m-7 3v-3h14v3',
  medal: 'M7 3l5 8 5-8m-15 0 6 10m14-10-6 10M18 16a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  sparkle: 'M10 5Q12 12 19 14Q12 15 10 22Q8 15 2 14Q8 12 10 5ZM19 1v7m-3.5-3.5h7',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 3',
  send: 'M12 20V4m-7 7 7-7 7 7',
  back: 'm11 5-7 7 7 7M4 12h16',
  people: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-1c0-7 14-7 14 0v1M17 5q6 3 0 7m1 3q4 1 4 5',
  org: 'M3 21h18M5 20V5l9-2v17m0-12 5 2v10M8 8h2m-2 4h2m-2 4h2',
  chart: 'M3 3v17h18M8 16v-5m5 5V5m5 11V8',
  heat: 'M3 18a10 10 0 1 1 18 0M12 14l5-6m-4 7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  layers: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  arrow: 'm7 10 5 5 5-5',
  right: 'm9 6 6 6-6 6',
  calendar: 'M3 6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18M8 3v4m8-4v4',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21c0-9 16-9 16 0',
  work: 'M4 7h16a2 2 0 0 1 2 2v10H2V9a2 2 0 0 1 2-2ZM8 7V4h8v3M3 12q9 4 18 0M12 12v3',
}
export function I({ k, s = 20 }: { k: string; s?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={s}
      height={s}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      fill="none"
    >
      <path d={paths[k]} />
    </svg>
  )
}
export function Box({
  name,
  icon,
  sub,
  children,
  cls = '',
}: {
  name: string
  icon: string
  sub?: ReactNode
  children: ReactNode
  cls?: string
}) {
  return (
    <section data-visual={name} className={'hr-card ' + cls}>
      <h3>
        <I k={icon} />
        {name}
        <span className="hr-sub">{sub}</span>
      </h3>
      {children}
    </section>
  )
}
const shades = ['var(--blue)', 'var(--jade)', '#8e70e8', '#e59a26', '#e15590']
export function Tiles({ items }: { items: Metric[] }) {
  return (
    <div className="hr-tiles">
      {items.map(([title, value, extra]) => (
        <div className="hr-tile" key={title}>
          <span>{title}</span>
          <b>{value}</b>
          <small data-up={extra.startsWith('↑')}>{extra}</small>
        </div>
      ))}
    </div>
  )
}
export function Bars({
  title,
  items,
  sub,
  icon = 'layers',
}: {
  title: string
  items: Row[]
  sub?: string
  icon?: string
}) {
  const max = Math.max(...items.map((i) => i[1]), 1)
  return (
    <Box name={title} icon={icon} sub={sub} cls="bars">
      {items.map(([k, n, c]) => (
        <div className="bar" key={k}>
          <i style={{ background: shades[c] }} />
          {k}
          <b>{n} 人</b>
          <span style={{ width: (100 * n) / max + '%', background: shades[c] }} />
        </div>
      ))}
    </Box>
  )
}
export function Ring({ items, title }: { items: Row[]; title: string }) {
  const total = items.reduce((a, i) => a + i[1], 0)
  let from = 0
  const gradient = items
    .map(([, v, c]) => {
      const start = from
      from += (v * 100) / total
      return shades[c] + ' ' + start + '% ' + from + '%'
    })
    .join(',')
  return (
    <Box name={title} icon="people" cls="ring">
      <div className="ringrow">
        <div className="wheel" style={{ background: 'conic-gradient(' + gradient + ')' }}>
          <b>{total} 人</b>
        </div>
        <div className="values">
          {items.map(([k, v, c]) => (
            <div key={k}>
              <i style={{ background: shades[c] }} />
              {k}
              <span>{v} 人</span>
              <b>{((v / total) * 100).toFixed(1)}%</b>
            </div>
          ))}
        </div>
      </div>
    </Box>
  )
}
export function Plot({ emp, count, children }: { emp: boolean; count: number; children: ReactNode }) {
  const a = (emp ? mine : delivery).slice(-count),
    b = (emp ? weekly : ops).slice(-count),
    hi = emp ? 44 : 48,
    lo = 36,
    wide = 566,
    H = 217,
    peak = a.indexOf(Math.max(...a))
  const x = (i: number) => 38 + ((wide - 74) * i) / (count - 1),
    y = (n: number) => 12 + ((H - 48) * (hi - n)) / (hi - lo),
    pts = (v: number[]) => v.map((n, i) => x(i) + ',' + y(n)).join(' ')
  return (
    <Box
      icon="chart"
      name={emp ? '每周工时（小时）' : '每周人均工时（小时）'}
      sub={
        <span className="linekey">
          <i />
          {emp ? '林澈' : '交付组'}
          <i />
          {emp ? '部门均值' : '运行组'}
        </span>
      }
      cls="plot"
    >
      <div className="trend" data-visual="trend">
        <svg width="100%" viewBox={'0 0 ' + wide + ' ' + H}>
          <defs>
            <linearGradient id="hr-plot-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--blue)" stopOpacity=".23" />
              <stop offset="1" stopColor="var(--blue)" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => {
            const n = lo + (i * (hi - lo)) / 4
            return (
              <g key={i}>
                <path
                  d={'M36 ' + y(n) + ' H' + (wide - 19)}
                  stroke="var(--grid)"
                  strokeDasharray={i ? '4 4' : ''}
                />
                <text x="0" y={y(n) + 5}>
                  {n}
                </text>
              </g>
            )
          })}
          <path
            d={'M' + x(0) + ' ' + y(lo) + ' L' + pts(a) + ' L' + x(count - 1) + ' ' + y(lo) + ' Z'}
            fill="url(#hr-plot-gradient)"
          />
          {count === 8 && (
            <path
              d={'M' + x(3.5) + ' 12V' + y(lo)}
              stroke="var(--secondary)"
              strokeDasharray="4 5"
              opacity=".6"
            />
          )}
          {[b, a].map((v, k) => (
            <g key={k} stroke={k ? 'var(--blue)' : 'var(--jade)'}>
              <polyline
                points={pts(v)}
                fill="none"
                strokeLinejoin="round"
                strokeWidth="3"
                strokeDasharray={k ? '' : '7 4'}
              />
              {v.map((n, i) => (
                <circle
                  key={i}
                  cx={x(i)}
                  cy={y(n)}
                  r={k && i === peak ? 5 : 3.3}
                  fill="var(--surface)"
                  strokeWidth="2.5"
                >
                  <title>{weeks.slice(-count)[i] + ' · ' + n + ' 小时'}</title>
                </circle>
              ))}
            </g>
          ))}
          {weeks.slice(-count).map((wk, i) => (
            <text x={x(i)} key={i} y={H - 7} textAnchor="middle">
              {wk}
            </text>
          ))}
          <g className="call">
            <text x={x(peak) - 9} y={y(a[peak]) - 10} textAnchor="end">
              {a[peak]}
            </text>
            <text x={x(count - 1)} y={y(a[count - 1]) + (emp ? 23 : -13)} textAnchor="middle">
              {a[count - 1]}
            </text>
            <text
              x={x(count - 1)}
              y={y(b[count - 1]) + (emp ? -13 : 26)}
              textAnchor="middle"
              style={{ fill: 'var(--jadeText)' }}
            >
              {b[count - 1]}
            </text>
          </g>
        </svg>
      </div>
      <div className="caption">
        {count === 8 && <span>前四周</span>}
        <span>近四周</span>
      </div>
      {children}
    </Box>
  )
}
export function Cal({ count }: { count: number }) {
  return (
    <Box name="工作日人均工时" icon="calendar" sub="小时 / 人" cls="matrix">
      <div
        className="mat"
        style={{ gridTemplateColumns: '36px repeat(' + count + ',1fr)' }}
        data-visual="daily"
      >
        <div />
        {weeks.slice(-count).map((w) => (
          <span key={w}>{w}</span>
        ))}
        {['一', '二', '三', '四', '五'].map((d, i) => (
          <React.Fragment key={d}>
            <span>周{d}</span>
            {days.slice(-count).map((v, j) => (
              <b key={j} className={'n' + v[i]}>
                {v[i]}
              </b>
            ))}
          </React.Fragment>
        ))}
      </div>
      <div className="matkey">
        7 小时
        {[7, 8, 9, 10, 11].map((n) => (
          <i key={n} className={'n' + n} />
        ))}
        11 小时
      </div>
    </Box>
  )
}
function Spark({ a, sec }: { a: number[]; sec: boolean }) {
  const pts = a.map((v, i) => [5 + (i * 294) / (a.length - 1), 32 - 3.4 * (v - 39)].join(',')).join(' ')
  return (
    <svg viewBox="0 0 304 40" width="100%" height="40" preserveAspectRatio="none">
      <path d="M5 28.6H299" stroke="var(--grid)" strokeDasharray="4 4" />
      <polyline
        points={pts}
        fill="none"
        stroke={sec ? 'var(--jade)' : 'var(--blue)'}
        strokeWidth="2.35"
        strokeLinejoin="round"
      />
      {a.map((v, i) => (
        <circle
          key={i}
          cx={5 + (i * 294) / (a.length - 1)}
          cy={32 - 3.4 * (v - 39)}
          r="3.1"
          fill={sec ? 'var(--jade)' : 'var(--blue)'}
        />
      ))}
    </svg>
  )
}
export function Contrast({ count, emp = false }: { count: number; emp?: boolean }) {
  return (
    <Box
      name={emp ? '本人和部门周工时对比' : '组间工时对比'}
      icon="people"
      sub="前四周 → 近四周"
      cls="contrast"
    >
      {(emp ? ['林澈', '部门均值'] : ['交付组', '运行组']).map((g, i) => (
        <div className="compare" key={g}>
          <b>
            <i style={{ background: i ? 'var(--jade)' : 'var(--blue)' }} />
            {g}
          </b>
          <span>{emp ? (i ? '22 人' : '本人') : (i ? 12 : 10) + ' 人'}</span>
          <Spark a={(emp ? (i ? weekly : mine) : i ? ops : delivery).slice(-count)} sec={Boolean(i)} />
          <span>40 小时</span>→<strong>{emp ? (i ? 42 : 41) : i ? '40' : '44.4'} 小时</strong>
          <em>{emp ? (i ? '+5.0%' : '+2.5%') : i ? '持平' : '+11.0%'}</em>
        </div>
      ))}
    </Box>
  )
}
export function Career() {
  return (
    <Box name="关键历练" icon="work" sub="2 个部门　·　1 次借调　·　1 次晋升" cls="hr-steps">
      <div className="years">
        {[
          ['2021.09', '入职业务部'],
          ['2024.03', '借调运营支持部'],
          ['2024.09', '正式转入交付组'],
          ['2025.06', '晋升专业四级'],
        ].map(([t, v], i) => (
          <div key={t}>
            <em>{t}</em>
            <i style={{ background: shades[[0, 2, 1, 3][i]] }} />
            {v}
          </div>
        ))}
      </div>
    </Box>
  )
}
export function Evidence() {
  return (
    <Box name="能力素质" icon="layers" sub="相关材料" cls="proof">
      <div className="proofRows">
        {[
          ['需求分析', '交易流程需求清单', '6 份'],
          ['接口联调', '结算接口联调记录', '4 份'],
          ['上线验收', '对账升级验收报告', '2 份'],
        ].map(([k, r, n], i) => (
          <div key={k}>
            <i style={{ background: ['var(--blue)', 'var(--jade)', '#9777ef'][i] }} />
            <b>{k}</b>
            <span>{r}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
    </Box>
  )
}
export function Outcomes() {
  return (
    <Box icon="work" name="成就信息" cls="outcomes">
      <div className="deliverables">
        <div>
          <h3>2026 年牵头项目</h3>
          {[
            ['结算改造', '接口联调', '3 月上线'],
            ['对账升级', '验收核对', '6 月上线'],
          ].map(([a, b, c], i) => (
            <div key={a}>
              <i style={{ background: i ? 'var(--jade)' : 'var(--blue)' }} />
              <b>{a}</b>
              <span>{b}</span>
              <em>{c}</em>
            </div>
          ))}
        </div>
        <div>
          <h3>近三年获奖</h3>
          {[
            ['个人奖', '服务保障奖', '2024、2025 年'],
            ['团队奖', '优秀项目奖', '2026 年'],
          ].map(([a, b, c], i) => (
            <div key={a}>
              <i style={{ background: i ? '#e5a345' : '#906bf4' }} />
              <b>{a}</b>
              <span>{b}</span>
              <em>{c}</em>
            </div>
          ))}
        </div>
      </div>
    </Box>
  )
}
export function Info() {
  return (
    <Box name="基本信息" icon="user" cls="hr-info">
      {[['所在部门', '运营支持部'], ['所在团队', '交付组'], ...employeeDetails].map(([k, v]) => (
        <div className="kv" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </Box>
  )
}
export function Summary({
  title,
  detail,
  delta,
  milestones,
}: {
  title: string
  detail: string
  delta?: number[]
  milestones?: boolean
}) {
  const highlight = title.match(/增加 [\d.]+ 小时|负责联调与验收|[\d.]+ 小时|仅 1 人|\d+ 个项目|\d+ 人/)?.[0]
  const at = highlight ? title.indexOf(highlight) : -1
  const before = delta ? average(delta.slice(0, 4)) : 0
  const after = delta ? average(delta.slice(-4)) : 0
  return (
    <section className="hr-summary">
      <div>
        <div className="hr-aicolor">
          <I k="sparkle" />
          AI 分析
        </div>
        <h2>
          {highlight ? (
            <>
              {title.slice(0, at)}
              <strong>{highlight}</strong>
              {title.slice(at + highlight.length)}
            </>
          ) : (
            title
          )}
        </h2>
        <p>{detail}</p>
      </div>
      {delta && (
        <div className="hr-delta">
          <div>
            前四周
            <b>
              {before} <span>小时</span>
            </b>
          </div>
          <svg className="hr-rise" width="58" height="42" viewBox="0 0 58 42" fill="none" aria-hidden="true">
            <path
              d={
                after > before
                  ? 'M4 36 53 7M34 7h19v19'
                  : after === before
                    ? 'M4 21H53M41 9l12 12-12 12'
                    : 'M4 6l49 29M34 35h19V16'
              }
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div>
            近四周
            <b>
              {after} <span>小时</span>
            </b>
          </div>
        </div>
      )}
      {milestones && (
        <div className="hr-milestones">
          <div>
            <time dateTime="2026-03">2026 年 3 月</time>
            <b>结算改造</b>接口联调
          </div>
          <div>
            <time dateTime="2026-06">2026 年 6 月</time>
            <b>对账升级</b>验收核对
          </div>
        </div>
      )}
    </section>
  )
}
