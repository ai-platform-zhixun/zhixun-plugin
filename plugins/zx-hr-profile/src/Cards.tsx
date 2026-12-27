import { I } from './Charts'
import { day, time, Stats } from './SourceCharts'
import { descending, displayRows, fields, labels, percent, type Id, type Op, type Plan } from './canvas'
import type { Snapshot } from './source'
export type View = { mode: Op; sorted?: boolean }
export type Select = (plan: Plan, q?: string) => void
const color = ['var(--blue)', 'var(--jade)', 'var(--hr-series-coral)', '#e89d30', '#45a6c6', '#6d96ad', '#829152', '#5082bb']
export function Controls({ id, mode, drive }: { id: Id; mode: Op; drive: Select }) {
  const { title, modes } = fields[id]
  return (
    <div className="wk-controls">
      {modes.length > 1 && (
        <div className="wk-switch">
          {modes.map((op) => (
            <button
              key={op}
              title={labels[op]}
              aria-label={title + ' ' + labels[op]}
              aria-pressed={op === mode}
              onClick={() => drive({ id, op })}
            >
              {op === 'ring' ? (
                <i className="wk-circle" />
              ) : (
                <I
                  k={
                    op === 'metrics'
                      ? 'overview'
                      : op === 'heat'
                        ? 'grid'
                        : op === 'line'
                          ? 'graph'
                          : op === 'bar'
                            ? 'chart'
                            : 'table'
                  }
                  s={17}
                />
              )}
            </button>
          ))}
        </div>
      )}
      <button className="hw-read" aria-label={title + ' AI 解读'} onClick={() => drive({ id, op: 'read' })}>
        <I k="spark" s={17} />
        AI 解读
      </button>
    </div>
  )
}
export function Values({ x, id, view }: { x: Snapshot; id: Id; view: View }) {
  const { mode, sorted } = view
  const { modes, unit } = fields[id]
  const rows = displayRows(x, id)
  const palette = rows.map((r) => r[0])
  const fill = (i: number) => color[palette.indexOf(rows[i][0]) % color.length]
  const max = Math.max(1, ...rows.map((r) => r[1] ?? 0))
  const parts = modes.includes('ring')
  if (sorted) rows.sort(descending)
  const total = rows.reduce((a, r) => a + (r[1] ?? 0), 0)
  if (!rows.length) return <p className="wk-pad">暂无有效记录</p>
  if (mode === 'metrics')
    return (
      <Stats
        items={[
          ['任务登记', x.tasks, '条'],
          ['关联研究文稿', x.reports, '份'],
        ]}
      />
    )
  if (mode === 'table')
    return (
      <div className="wk-scroll">
        <table>
          <thead>
            <tr>
              <th>类别</th>
              <th>{unit === '人' ? '人数' : '数量'}</th>
              {parts && <th>占比</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, n]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{n ?? '—'}</td>
                {parts && <td>{n == null ? '—' : percent(n, x.count)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  const ring = mode === 'ring' && total > 0 && total === x.count
  let end = 0
  const stops = rows
    .map(([, n], i) => {
      const start = end
      end += (100 * (n ?? 0)) / (total || 1)
      return fill(i) + ' ' + start + '% ' + end + '%'
    })
    .join(',')
  return (
    <div className="wk-pad wk-values">
      {ring && (
        <div className="wk-donut" style={{ background: 'conic-gradient(' + stops + ')' }}>
          <b>{total} 人</b>
        </div>
      )}
      <div className="wk-list">
        {rows.map(([k, n], i) => (
          <div className="wk-item" key={i}>
            <span>
              <i style={{ background: fill(i) }} />
              {k}
            </span>
            {!ring && (
              <div className="wk-track">
                <div style={{ background: fill(i), width: (100 * (n ?? 0)) / max + '%' }} />
              </div>
            )}
            <strong>{n == null ? '—' : n + ' ' + unit}</strong>
            {parts && <span>{n == null ? '—' : percent(n, x.count)}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
export function SeriesTable({ x, id }: { x: Snapshot; id: 'start' | 'end' | 'hours' }) {
  return (
    <div className="wk-scroll">
      <table>
        <thead>
          <tr>
            <th>日期</th>
            <th>{fields[id].title}</th>
            <th>{id === 'hours' ? '有记录人数' : '有效打卡次数'}</th>
          </tr>
        </thead>
        <tbody>
          {x.days.map((d) => (
            <tr key={d.date}>
              <td>{day(d)}</td>
              <td>{id === 'hours' ? d.hours + ' 小时' : time(d[id])}</td>
              <td>{id === 'hours' ? d.n : id === 'start' ? d.ins : d.outs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
