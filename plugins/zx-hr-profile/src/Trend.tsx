import { useState } from 'react'
type Point = { label: string; value: number }

export function Trend({ points, title, format }: { points: Point[]; title: string; format: (n: number) => string }) {
  const [cursor, pick] = useState<number>()
  if (points.length < 2) return <span>暂无可比记录</span>
  const numbers = points.map((d) => d.value)
  const high = Math.max(...numbers),
    low = Math.min(...numbers)
  const x = (index: number) => 12 + (index * 490) / (points.length - 1)
  const y = (v: number) => (high === low ? 59 : 106 - ((v - low) * 94) / (high - low))
  const i = Math.min(cursor ?? points.length - 1, points.length - 1)
  const baseline = low < 0 && high > 0 ? y(0) : 106
  const focus = points[i]
  const line = points.map((d, j) => x(j) + ',' + y(d.value)).join(' ')
  const difference = focus.value - (points[i - 1]?.value ?? focus.value)
  return (
    <div className="iq-trend">
      <div className="iq-caption">
        <span>{focus.label}</span>
        <strong>{format(focus.value)}</strong>
        {i > 0 && <span>{difference === 0 ? '与前项持平' : difference > 0 ? '较前项上升' : '较前项下降'}</span>}
      </div>
      <div className="iq-series">
        <div>
          <span>{format(high)}</span>
          {high !== low && <span>{format(low)}</span>}
        </div>
        <svg
          viewBox="0 0 514 118"
          preserveAspectRatio="none"
          role="slider"
          tabIndex={0}
          aria-label={title}
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={i + 1}
          aria-valuetext={focus.label + ' ' + format(focus.value)}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            pick(
              Math.max(
                0,
                Math.min(
                  points.length - 1,
                  Math.round(((((e.clientX - b.left) * 514) / b.width - 12) / 490) * (points.length - 1)),
                ),
              ),
            )
          }}
          onPointerLeave={() => pick(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault()
              pick(Math.max(0, Math.min(points.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1))))
            }
          }}
        >
          {[12, 59, 106].map((t) => (
            <path key={t} d={'M12 ' + t + 'H502'} stroke="var(--grid)" strokeDasharray="3 4" />
          ))}
          {low < 0 && high > 0 && <path d={'M12 ' + y(0) + 'H502'} stroke="var(--secondary)" />}
          <polygon points={'12,' + baseline + ' ' + line + ' 502,' + baseline} fill="var(--blue)" opacity=".07" />
          <polyline
            points={line}
            stroke="var(--blue)"
            strokeWidth={2}
            strokeLinejoin="round"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <path d={'M' + x(i) + ' 6V110'} stroke="var(--secondary)" strokeDasharray="3 3" />
          {points.map((d, j) => (
            <circle
              key={j}
              cx={x(j)}
              cy={y(d.value)}
              r={0.1}
              vectorEffect="non-scaling-stroke"
              stroke="var(--blue)"
              fill="var(--blue)"
              strokeWidth={j === i ? 9 : 5}
            >
              <title>{d.label + ' ' + format(d.value)}</title>
            </circle>
          ))}
        </svg>
      </div>
      <div className="iq-axis">
        <span>{points[0].label}</span>
        {points.length > 4 && <span>{points[Math.floor(points.length / 2)].label}</span>}
        <span>{points.at(-1)!.label}</span>
      </div>
    </div>
  )
}
