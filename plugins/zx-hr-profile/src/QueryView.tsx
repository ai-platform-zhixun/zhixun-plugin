import { charts, compute, validSpec, type Spec, type Exploration } from './explore'
import { clock, type Data } from './analysis'
import type { Member } from './portrait'
import { I } from './Charts'

function Plot({ r }: { r: Exploration }) {
  const { spec: s, rows, unit, time } = r
  const values = rows.map((d) => d.value)
  const lo = Math.min(...values),
    hi = Math.max(...values)
  const first = Math.min(0, lo),
    range = Math.max(hi, 0) - first || 1
  const fmt = (v: number, raw = false) =>
    time && (s.calc === 'value' || raw)
      ? clock(Math.round(v))
      : (s.calc !== 'value' && !raw && v > 0 ? '+' : '') + v + ' ' + unit
  const hint = (d: (typeof rows)[number]) =>
    [d.label, fmt(d.raw, true), d.base != null ? (d.previous ?? '基准') + ' ' + fmt(d.base, true) : '', fmt(d.value)]
      .filter(Boolean)
      .join(' · ')
  const detail = (
    <div className="qx-scroll">
      <table>
        <thead>
          <tr>
            <th>项目</th>
            <th>原值</th>
            {s.calc !== 'value' && (
              <>
                <th>比较基准</th>
                <th>变化</th>
              </>
            )}
            <th>{s.by === 'weekday' ? '记录日数' : s.by === 'day' ? '记录人数' : '有效人周'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={i}>
              <td>{d.label}</td>
              <td>{fmt(d.raw, true)}</td>
              {d.base !== null && (
                <>
                  <td>
                    {d.previous} {fmt(d.base, true)}
                  </td>
                  <td>{fmt(d.value)}</td>
                </>
              )}
              <td>{d.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  const pts = values.map((v, i) => [
    12 + (596 * i) / Math.max(1, values.length - 1),
    118 - 100 * (hi === lo ? 0.5 : (v - lo) / (hi - lo)),
  ])
  const top = rows[values.indexOf(hi)]
  return (
    <>
      {s.chart === 'table' ? (
        detail
      ) : s.chart === 'line' ? (
        <div className="qx-line">
          <div>
            <b>{fmt(hi)}</b>
            <span>最高 · {top.label}</span>
          </div>
          <svg viewBox="0 0 620 132" role="img" aria-label={r.title}>
            {[18, 68, 118].map((y) => (
              <path key={y} d={'M12 ' + y + 'H608'} stroke="var(--grid)" strokeDasharray="4 4" />
            ))}
            {hi > 0 && lo < 0 && (
              <path d={'M12 ' + (118 + (100 * lo) / (hi - lo)) + 'H608'} stroke="var(--secondary)" />
            )}
            <polyline
              points={pts.map((v) => v.join(',')).join(' ')}
              fill="none"
              stroke="var(--blue)"
              strokeWidth="2.5"
            />
            {pts.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r={4.5} fill="var(--blue)" stroke="var(--surface)" strokeWidth="2">
                <title>{hint(rows[i])}</title>
              </circle>
            ))}
          </svg>
          <div>
            <span>{rows[0].label}</span>
            <span>最低 {fmt(lo)}</span>
            <span>{rows.at(-1)!.label}</span>
          </div>
        </div>
      ) : s.chart === 'heat' ? (
        <div className="qx-heat">
          {rows.map((d, i) => (
            <div
              key={i}
              title={hint(d)}
              style={{
                background:
                  'color-mix(in srgb,' +
                  (d.value < 0 ? 'var(--jadeText)' : 'var(--blue)') +
                  ' ' +
                  (7 + (28 * Math.abs(d.value)) / Math.max(0.01, Math.abs(lo), Math.abs(hi))) +
                  '%,var(--surface))',
              }}
            >
              {d.label}
              <b>{fmt(d.value)}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="qx-scroll">
          {rows.map((d, i) => (
            <div key={i} className="qx-row" title={hint(d)}>
              <span>{d.label}</span>
              <div>
                <i
                  style={{
                    left: (100 * (Math.min(d.value, 0) - first)) / range + '%',
                    width: (Math.abs(d.value) * 100) / range + '%',
                    background: d.value < 0 ? 'var(--jadeText)' : 'var(--blue)',
                  }}
                />
              </div>
              <b>{fmt(d.value)}</b>
            </div>
          ))}
        </div>
      )}
      {s.chart !== 'table' && (
        <details>
          <summary>数据明细</summary>
          {detail}
        </details>
      )}
    </>
  )
}
export function QueryView({
  spec,
  x,
  members,
  change,
  remove,
  preview,
}: {
  spec: Spec
  x: Data
  members?: Member[]
  change: (spec: Spec) => void
  remove: () => void
  preview: boolean
}) {
  let result: Exploration | undefined
  try {
    result = compute(x, spec, members)
  } catch {
    result = undefined
  }
  return (
    <article className="qx-view" data-query={spec.by} data-chart={spec.chart} data-preview={preview}>
      <div className="qx-head">
        <I k="graph" s={18} />
        <strong>{result?.title ?? '工时分析'}</strong>
        {result && (
          <select
            aria-label="分析图形"
            value={spec.chart}
            onChange={(e) => change({ ...spec, chart: e.target.value as Spec['chart'] })}
          >
            {Object.entries(charts)
              .filter(([chart]) => validSpec({ ...spec, chart }) && (chart !== 'line' || result.rows.length > 1))
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        )}
        <button aria-label="移除此分析" onClick={remove}>
          <I k="x" s={17} />
        </button>
      </div>
      {result ? (
        <>
          <div className="qx-note">
            {result.note}　·　{spec.order === 'natural' ? '原始顺序' : spec.order === 'asc' ? '从低到高' : '从高到低'}
            　·　显示 {result.rows.length} 项
          </div>
          <Plot r={result} />
        </>
      ) : (
        <p>{spec.by === 'member' && !members ? '等待部门记录' : '当前范围的有效记录不足，请切换分析范围。'}</p>
      )}
    </article>
  )
}
