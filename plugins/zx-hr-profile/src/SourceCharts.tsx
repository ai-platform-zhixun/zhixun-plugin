import { useEffect, useId, useRef, useState } from 'react'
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
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [spacing, setSpacing] = useState(26)
  const hasValues = days.some((d) => d[field] != null)
  useEffect(() => {
    const box = host.current
    if (!box) return
    // Recompute the grid, not the SVG scale. Text and click targets stay at their native size.
    setSpacing(box.closest('.tp-board') ? 19 : 26)
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(312, Math.floor(entry.contentRect.width))))
    observer.observe(box)
    return () => observer.disconnect()
  }, [heat, hasValues])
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
    field === 'hours' ? Math.max(0.01, Math.ceil((top - low) * 25) / 100) : Math.max(1, Math.ceil((top - low) / 4))
  const left = spacing === 19 ? 61 : 46
  const x = (i: number) => left + (i * (width - left - 24)) / Math.max(1, days.length - 1)
  const stepX = Math.ceil((days.length * 40) / (width - left - 24))
  const firstHigh = days.findIndex((d) => d[field] === high)
  const firstLow = days.findIndex((d) => d[field] === low)
  const bottom = 23 + spacing * 4
  const height = bottom + 31
  const y = (n: number) => 23 + ((top - n) * spacing) / step
  const color = field === 'end' ? 'var(--jade)' : 'var(--blue)'
  return (
    <div ref={host} className="hw-plot" data-visual={field}>
      <svg
        width="100%"
        viewBox={'0 0 ' + width + ' ' + height}
        height={height}
        preserveAspectRatio="none"
        style={{ display: 'block', height }}
      >
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="41"
              x2={width - 12}
              y1={23 + i * spacing}
              y2={23 + i * spacing}
              stroke="var(--grid)"
              strokeDasharray="5 4"
            />
            <text textAnchor="end" x={36} y={27 + i * spacing}>
              {format(top - step * i)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const n = d[field],
            prev = days[i - 1]?.[field]
          if (n === null) return null
          const show = selected
            ? selected === d
            : i === firstHigh ||
              (i === firstLow && Math.abs(firstHigh - firstLow) >= stepX) ||
              (i === days.length - 1 && days.length - 1 - Math.max(firstLow, firstHigh) >= stepX)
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
                    points={[x(i - 1) + ',' + bottom, x(i - 1) + ',' + y(prev), x(i) + ',' + y(n), x(i) + ',' + bottom].join(' ')}
                    fill={'url(#' + id + ')'}
                  />
                  <line x1={x(i - 1)} y1={y(prev)} x2={x(i)} y2={y(n)} stroke={color} strokeWidth={3} />
                </>
              )}
              <circle cx={x(i)} cy={y(n)} r={show ? 4 : 3} stroke={color} strokeWidth={2} fill="var(--surface)" />
              {show && (
                <text x={x(i)} y={y(n) - 10} fontWeight="650" style={{ fill: color }} textAnchor="middle">
                  {format(n)}
                </text>
              )}
              {(days.length - 1 - i) % stepX === 0 && (
                <text textAnchor="middle" x={x(i)} y={bottom + 22}>
                  {day(d)}
                </text>
              )}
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
