import { useId } from 'react'
import { I } from './Charts'
import { clock } from './attendance'
import type { Point } from './source'
export const day = (d: Point) => '12/' + Number(d.date.slice(-2))
export const time = (n: number | null) => (n === null ? '—' : clock(n))
export function Trend({
  days,
  field,
  select,
  selected,
  heat,
}: {
  days: Point[]
  field: 'hours' | 'start' | 'end'
  select: (p: Point) => void
  selected?: Point
  heat: boolean
}) {
  const id = 'wk' + useId().replaceAll(':', '')
  const series = days.flatMap((d) => {
    const n = d[field]
    return n === null ? [] : [{ d, n }]
  })
  if (!series.length) return <p className="wk-pad">当前范围没有有效记录</p>
  const high = Math.max(...series.map((p) => p.n)),
    low = Math.min(...series.map((p) => p.n))
  const format = (v: number) => (field === 'hours' ? v.toFixed(2) : clock(v))
  if (heat)
    return (
      <div className="hw-heat" data-visual="weekday">
        <div className="hw-cells">
          <span />
          {Array.from('一二三四五六', (n) => (
            <span key={n}>周{n}</span>
          ))}
          {[7, 14].map((n) => (
            <div className="hw-week" key={n}>
              <span>
                12/{n} – 12/{n + 5}
              </span>
              {Array.from({ length: 6 }, (_, i) => {
                const d = days.find((v) => Number(v.date.slice(-2)) === n + i)
                return d ? (
                  <button
                    key={i}
                    data-level={Math.round(((d.hours - low) / (high - low || 1)) * 6)}
                    onClick={() => select(d)}
                    aria-pressed={selected === d}
                    title={d.date + ' · ' + d.n + ' 人'}
                  >
                    {format(d.hours)}
                  </button>
                ) : (
                  <b key={i}>—</b>
                )
              })}
            </div>
          ))}
        </div>
        <div className="hw-key">
          — 无记录<span>{low}</span>
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <i key={n} data-level={n} />
          ))}
          {high} 小时
        </div>
      </div>
    )
  const top = field === 'hours' ? Math.ceil(high * 20) / 20 : high + 1
  const step =
    field === 'hours'
      ? Math.max(0.01, Math.ceil((top - low) * 25) / 100)
      : Math.max(1, Math.ceil((top - low) / 4))
  const x = (i: number) => 70 + (i * 770) / Math.max(1, days.length - 1)
  const y = (n: number) => 30 + ((top - n) * 36) / step
  const color = field === 'end' ? 'var(--jade)' : 'var(--blue)'
  return (
    <div className="hw-plot" data-visual={field}>
      <svg width="100%" viewBox="0 0 880 211" style={{ minWidth: 560, display: 'block' }}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="70"
              x2="840"
              y1={30 + i * 36}
              y2={30 + i * 36}
              stroke="var(--grid)"
              strokeDasharray="5 4"
            />
            <text textAnchor="end" x={58} y={35 + i * 36}>
              {format(top - step * i)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const n = d[field],
            prev = days[i - 1]?.[field]
          if (n === null) return null
          const show = selected ? selected === d : n === high || n === low || i === days.length - 1
          return (
            <g
              key={d.date}
              role="button"
              tabIndex={0}
              onClick={() => select(d)}
              aria-label={day(d) + ' ' + format(n)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') select(d)
              }}
            >
              <title>
                {day(d)} · {format(n)} · {d.n} 人
              </title>
              {prev != null && (
                <>
                  <polygon
                    points={[
                      x(i - 1) + ',174',
                      x(i - 1) + ',' + y(prev),
                      x(i) + ',' + y(n),
                      x(i) + ',174',
                    ].join(' ')}
                    fill={'url(#' + id + ')'}
                  />
                  <line x1={x(i - 1)} y1={y(prev)} x2={x(i)} y2={y(n)} stroke={color} strokeWidth={3} />
                </>
              )}
              <circle
                cx={x(i)}
                cy={y(n)}
                r={show ? 5 : 3.5}
                stroke={color}
                strokeWidth={2.5}
                fill="var(--surface)"
              />
              {show && (
                <text x={x(i)} y={y(n) - 12} fontWeight="650" style={{ fill: color }} textAnchor="middle">
                  {format(n)}
                </text>
              )}
              <text textAnchor="middle" x={x(i)} y={199}>
                {day(d)}
              </text>
              <rect x={x(i) - 13} y={y(n) - 13} width="26" height="26" fill="transparent" />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
type Metric = [string, number | string | null, string]
export function Stats({ items }: { items: Metric[] }) {
  return (
    <div className="hw-stats">
      {items.map(([label, value, note]) => (
        <section key={label}>
          <span>{label}</span>
          <b>{value ?? '—'}</b>
          <span>{note}</span>
        </section>
      ))}
    </div>
  )
}
export function Rows({
  title,
  values,
  unit = ' 人',
}: {
  title: string
  values: Record<string, number | null>
  unit?: string
}) {
  const max = Math.max(1, ...Object.values(values).map((v) => v ?? 0))
  return (
    <section>
      <header>
        <I k="graph" />
        <h3>{title}</h3>
      </header>
      <div className="wk-pad">
        {Object.entries(values).map(([k, v], i) => (
          <div className="wk-row" key={k}>
            <span>{k}</span>
            <div>
              <i
                style={{
                  width: ((v ?? 0) * 100) / max + '%',
                  background: i % 2 ? 'var(--jade)' : 'var(--blue)',
                }}
              />
            </div>
            <b>{v == null ? '—' : v + unit}</b>
          </div>
        ))}
      </div>
    </section>
  )
}
