import { charts, compute, specTitle, validSpec, type Spec, type Exploration } from './explore'
import { clock, type Data } from './analysis'
import type { Member } from './portrait'
import { useRef } from 'react'
import { exportNode } from './logic'
import { I } from './Charts'

function Plot({ r }: { r: Exploration }) {
  const { spec: s, rows, unit, time } = r
  const values = rows.map((d) => d.value)
  const lo = Math.min(...values),
    hi = Math.max(...values)
  const first = Math.min(0, lo),
    range = Math.max(hi, 0) - first || 1
  const fmt = (v: number, raw = false) =>
    s.calc === 'share'
      ? raw
        ? v + ' 人'
        : v + '%'
      : time && (s.calc === 'value' || raw)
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
            <th>{s.calc === 'share' ? '人数' : '原值'}</th>
            {s.calc !== 'value' && (
              <>
                <th>{s.calc === 'share' ? '在册人数' : '比较基准'}</th>
                <th>{s.calc === 'share' ? '占比' : '变化'}</th>
              </>
            )}
            {s.by !== 'field' && <th>{s.by === 'weekday' ? '记录日数' : s.by === 'day' ? '记录人数' : '有效人周'}</th>}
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
              {s.by !== 'field' && <td>{d.n}</td>}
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
  onRead,
  selected,
  onFocus,
}: {
  spec: Spec
  x: Data
  members?: Member[]
  change: (spec: Spec) => void
  remove: () => void
  preview: boolean
  onRead: () => void
  selected: boolean
  onFocus: () => void
}) {
  const article = useRef<HTMLElement>(null)
  let result: Exploration | undefined
  try {
    result = compute(x, spec, members)
  } catch {
    result = undefined
  }
  return (
    <article
      ref={article}
      className="qx-view"
      data-active={selected}
      onPointerDown={onFocus}
      onFocus={onFocus}
      data-source={result?.id}
      data-query={spec.by}
      data-chart={spec.chart}
      data-preview={preview}
    >
      <div className="qx-head">
        <I k="graph" s={18} />
        <strong>{result?.title ?? specTitle(spec)}</strong>
        {result && (
          <button className="hw-read" aria-label={(preview ? '依据' : '解读') + result.title} onClick={onRead}>
            <I k="spark" s={16} />
            {preview ? '依据' : '解读'}
          </button>
        )}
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
        {result && (
          <button
            aria-label="导出分析图"
            title="导出分析图"
            onClick={() => article.current && exportNode(article.current, result.title + '-' + x.date)}
          >
            <I k="save" s={16} />
          </button>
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
          {!preview && (
            <div className="qx-actions">
              <select
                aria-label="计算方式"
                value={spec.calc}
                onChange={(e) => change({ ...spec, calc: e.target.value } as Spec)}
              >
                {Object.entries({
                  value: '原始值',
                  share: '在册占比',
                  delta: '相邻记录差值',
                  meanGap: '与均值之差',
                  medianGap: '与中位数之差',
                })
                  .filter(
                    ([calc]) =>
                      validSpec({ ...spec, calc }) &&
                      (calc === 'value' ||
                        calc === 'share' ||
                        result.total > (calc === 'delta' && spec.chart === 'line' ? 2 : 1)),
                  )
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
              <select
                aria-label="排序方式"
                value={spec.order}
                onChange={(e) => change({ ...spec, order: e.target.value } as Spec)}
              >
                {Object.entries({ natural: '原始顺序', desc: '从高到低', asc: '从低到高' })
                  .filter(([order]) => validSpec({ ...spec, order }))
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
              <select
                aria-label="显示数量"
                value={spec.limit}
                onChange={(e) => change({ ...spec, limit: Number(e.target.value) })}
              >
                {[...new Set([0, 3, 5, 10, spec.limit])]
                  .filter((n) => n === 0 || n === spec.limit || n <= result.total)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n ? '前 ' + n + ' 项' : '全部记录'}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </>
      ) : (
        <p>{spec.by === 'member' && !members ? '等待部门记录' : '当前范围的有效记录不足，请切换分析范围。'}</p>
      )}
    </article>
  )
}
