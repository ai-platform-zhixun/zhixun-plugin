import { type ReactNode } from 'react'
import { careerSteps, employeeDetails, type Row, type Metric } from './model'
const paths: Record<string, string> = {
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5 5 6',
  tag: 'M3 3h9l9 9-9 9-9-9zM9 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  dots: 'M4 12h1M11.5 12h1M19 12h1',
  save: 'M5 3h12l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM7 3v6h9V3M7 21v-8h10v8',
  add: 'M12 5v14M5 12h14M3 7V4a1 1 0 0 1 1-1h3m10 0h3a1 1 0 0 1 1 1v3m0 10v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3',
  restore: 'M3 11a9 9 0 1 1 2.7 7.4M3 4v7h7',
  stack: 'M3 7h18v13H3zM3 7V4h7l3 3',
  check: 'M4 12l5 5L20 6',
  up: 'm7 14 5-5 5 5',
  x: 'M6 6l12 12M6 18 18 6',
  graph: 'M3 3v17h18M6 15l5-6 4 3 6-8',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  pin: 'M6 3h12v18l-6-4-6 4z',
  columns: 'M3 3h18v18H3zM3 9h18M10 9v12',
  table: 'M3 4h18v16H3zM3 9h18M3 15h18M10 9v11',
  link: 'M10 13a5 5 0 0 0 7.5.6L21 10A5 5 0 0 0 14 3l-2 2M14 11a5 5 0 0 0-7.5-.6L3 14a5 5 0 0 0 7 7l2-2',
  spark: 'M11 2q1 8 9 9-8 1-9 10Q9 12 2 11 10 10 11 2M20 2v5M17.5 4.5h5',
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
const shades = ['var(--blue)', 'var(--jade)', 'var(--hr-series-coral)', '#e59a26', '#45a6c6']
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
  return (
    <Box name={title} icon="people" cls="ring">
      <Distribution items={items} />
    </Box>
  )
}
export function Distribution({ items }: { items: Row[] }) {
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
  )
}
export function Career() {
  return (
    <Box name="任职时间线" icon="work" sub="2 个部门　·　1 次借调　·　1 次晋升" cls="hr-steps">
      <div className="years">
        {careerSteps.map(([t, v], i) => (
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
export function Info() {
  return (
    <Box name="任职与教育" icon="user" cls="hr-info">
      {[['所在部门', '运营支持部'], ['所在团队', '交付组'], ...employeeDetails].map(([k, v]) => (
        <div className="kv" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </Box>
  )
}
