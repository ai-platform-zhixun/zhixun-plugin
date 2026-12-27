import { PeerWork } from './PeerWork'
import { Columns, Composition, Coverage, WorkBand } from './Visuals'
import { useState } from 'react'
import { Trend, day, time } from './SourceCharts'
import type { Point } from './source'
import { catalog, styles, type Key, type Mode, type Plan } from './studio'
import { mode, modes, currentGrid, sheet, peers, fmt, type Data, type Grid } from './analysis'
import { I } from './Charts'
const colors = ['var(--blue)', 'var(--jade)', 'var(--hr-series-coral)', '#dc9331', '#45a6c6', '#7397b0', '#829152', '#5f82bd']
const text = (a: Grid['rows'][number]) => a.filter((v) => v != null).join(' · ')
function Comparison({ x, m }: { x: Data; m: Mode }) {
  const groups = peers(x).filter((g) => g.count)
  const nums = groups.flatMap((g) => g.weekdays).filter((n): n is number => n != null)
  const lo = Math.min(...nums),
    hi = Math.max(...nums)
  const max = Math.max(1, ...groups.map((g) => g.box?.[4] ?? 0))
  return (
    <div className="wk-scroll wk-matrix">
      <table>
        <thead>
          <tr>
            <th>组织</th>
            {m === 'heat' ? (
              ['周一', '周二', '周三', '周四', '周五'].map((s) => <th key={s}>{s}</th>)
            ) : (
              <>
                <th>完整周工时分布（小时）</th>
                <th>中位数</th>
                <th>人周</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {groups.map((g, i) => (
            <tr key={i}>
              <td>{g.label ?? '未登记'}</td>
              {m === 'heat' ? (
                g.weekdays.map((n, j) => (
                  <td key={j}>
                    <b
                      style={
                        n == null
                          ? {}
                          : { background: 'rgba(53,123,230,' + (0.09 + (0.42 * (n - lo)) / (hi - lo || 1)) + ')' }
                      }
                    >
                      {fmt(n)}
                    </b>
                  </td>
                ))
              ) : (
                <>
                  <td>
                    {g.box && g.weeks >= 4 ? (
                      <div
                        className="wk-box"
                        title={'最小、下四分位、中位、上四分位、最大 ' + g.box.map((n) => n.toFixed(2)).join(' / ')}
                      >
                        <div
                          style={{
                            left: (g.box[0] / max) * 100 + '%',
                            width: ((g.box[4] - g.box[0]) / max) * 100 + '%',
                          }}
                        />
                        <b
                          style={{
                            left: (g.box[1] / max) * 100 + '%',
                            width: ((g.box[3] - g.box[1]) / max) * 100 + '%',
                          }}
                        />
                        <i style={{ left: (g.box[2] / max) * 100 + '%' }} />
                      </div>
                    ) : (
                      '样本不足'
                    )}
                  </td>
                  <td>{g.box && g.weeks >= 4 ? g.box[2].toFixed(2) : '—'}</td>
                  <td>{g.weeks}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Visual({
  g,
  m,
  id,
  x,
  select,
  drill,
  peerMetric,
  changeMetric,
}: {
  g: Grid
  m: Mode
  id: Key
  x: Data
  select: (s: string) => void
  peerMetric: number
  changeMetric: (i: number) => void
  drill: (index: number) => void
}) {
  const [picked, pick] = useState<Point>()
  const { rows, cols, unit } = g
  if (!rows.length) return <p className="wk-pad">暂无有效记录</p>
  if (id === 'compare' && m === 'bar')
    return <PeerWork x={x} drill={drill} metric={peerMetric} set={changeMetric} />
  if (m === 'column')
    return (
      <Columns rows={rows.map(([k, v]) => [String(k), Number(v)])} select={(i) => select(text(rows[i]) + unit)} />
    )
  if (m === 'matrix')
    return (
      <Coverage
        x={x}
        select={(i) => select((i < 2 ? '有' : '无') + '资格登记，' + (i % 2 ? '无' : '有') + '测评')}
      />
    )
  if (m === 'band') return <WorkBand x={x} />
  if (id === 'compare' && (m === 'heat' || m === 'box')) return <Comparison x={x} m={m} />
  if (m === 'line' || m === 'heat')
    return (
      <>
        <Trend
          days={x.days}
          field={
            id === 'end' || id === 'start'
              ? id
              : g.name === '上班时间'
                ? 'start'
                : g.name === '下班时间'
                  ? 'end'
                  : 'hours'
          }
          heat={m === 'heat'}
          selected={picked}
          select={(d) => {
            pick(d)
            select(day(d) + ' · ' + d.hours + ' 小时，上班 ' + time(d.start) + '，下班 ' + time(d.end))
          }}
        />
        {picked && (
          <div className="wk-pad">
            {day(picked)}　{picked.n} 人　{picked.hours} 小时　上班 {time(picked.start)}　下班 {time(picked.end)}
          </div>
        )}
      </>
    )
  if (m === 'table')
    return (
      <div className="wk-scroll">
        <table>
          <thead>
            <tr>
              {cols.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j}>
                    {j === 0 ? (
                      <button
                        onClick={() =>
                          id === 'compare' ? drill(peers(x).findIndex((g) => g.label === v)) : select(text(row))
                        }
                      >
                        {fmt(v)}
                      </button>
                    ) : (
                      fmt(v)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  if (m === 'list' || m === 'timeline')
    return (
      <div className={'wk-pad wk-records ' + m}>
        {rows.map((r, i) => (
          <button key={i} onClick={() => select(text(r))}>
            <strong>{id === 'school' ? fmt(r[4]) + ' — ' + fmt(r[5]) : fmt(r[0])}</strong>
            <span>
              {id === 'school'
                ? r.slice(0, 4).filter(Boolean).join(' · ')
                : r
                    .slice(1)
                    .map((v, j) => (v == null ? '' : cols[j + 1] + ' ' + v))
                    .filter(Boolean)
                    .join('　')}
            </span>
          </button>
        ))}
      </div>
    )
  if (m === 'metrics')
    return (
      <div className="wk-measures">
        {rows.map((r, i) => (
          <button key={i} onClick={() => select(text(r))}>
            <span>{r[0]}</span>
            <strong>{fmt(r[1], unit)}</strong>
          </button>
        ))}
      </div>
    )
  const total = rows.reduce((s, r) => s + Number(r[1] ?? 0), 0)
  const max = Math.max(1, ...rows.map((r) => Number(r[1])))
  const ring = m === 'ring' && total === x.count && total > 0
  if (ring)
    return (
      <Composition
        rows={rows.map(([k, n]) => [String(k), Number(n)])}
        total={total}
        status={id === 'status'}
        select={(i) => select(text(rows[i]) + unit)}
      />
    )
  return (
    <div className="wk-pad wk-values">
      <div className="wk-list">
        {rows.map((r, i) => (
          <button className="wk-item" key={i} onClick={() => select(text(r) + unit)}>
            <span>
              <i style={{ background: colors[i % 8] }} />
              {r[0]}
            </span>
            {!ring && (
              <div className="wk-track">
                <div style={{ background: colors[i % 8], width: (100 * Number(r[1])) / max + '%' }} />
              </div>
            )}
            <strong>{fmt(r[1], unit)}</strong>
            {catalog[id].modes.includes('ring') && total === x.count && (
              <span>{((Number(r[1]) * 100) / total).toFixed(1)}%</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
export function CardHeader({
  id,
  title,
  m,
  options,
  board = false,
  linked,
  onLink,
  modify,
  manage,
  onMode,
  onSelect,
  onTitle,
  local = false,
}: {
  id?: Key
  title: string
  m: Mode
  options: readonly Mode[]
  board?: boolean
  linked: boolean
  onLink: () => void
  modify: (text: string) => void
  manage?: () => void
  onMode: (m: Mode) => void
  onSelect: () => void
  onTitle?: () => void
  local?: boolean
}) {
  const [editing, open] = useState(false)
  const [instruction, change] = useState('')
  return (
    <>
      <header>
        <button onClick={() => onTitle ? onTitle() : onSelect()} disabled={board || (!onTitle && local)}>
          <I
            k={id === 'education' ? 'degree' : m === 'line' ? 'graph' : id === 'compare' ? 'compare' : 'chart'}
            s={18}
          />
          <h3>{title}</h3>
          {onTitle && <I k="right" s={13} />}
        </button>
        {!board && (
          <div className="wk-controls">
            <div className="wk-switch">
              {options.map((op) => (
                <button
                  key={op}
                  title={styles[op]}
                  aria-label={title + ' ' + styles[op]}
                  aria-pressed={op === m}
                  onClick={() => onMode(op)}
                >
                  {op === 'ring' ? (
                    <i className="wk-circle" />
                  ) : (
                    <I
                      k={
                        (
                          {
                            table: 'table',
                            bar: 'compare',
                            column: 'chart',
                            matrix: 'grid',
                            band: 'clock',
                            line: 'graph',
                            heat: 'grid',
                            box: 'compare',
                            list: 'layers',
                            metrics: 'overview',
                            timeline: 'clock',
                          } as const
                        )[op]
                      }
                      s={17}
                    />
                  )}
                </button>
              ))}
            </div>
            {local ? (
              !title.endsWith(' · 示例') && <small>仅本地核对</small>
            ) : (
              <>
                <button
                  title="加入联动分析"
                  aria-pressed={linked}
                  aria-label={title + ' 加入联动分析'}
                  onClick={onLink}
                >
                  <I k={linked ? 'check' : 'link'} s={15} />
                </button>
                <button
                  className="hw-read"
                  aria-expanded={editing}
                  aria-label={title + ' AI 修改'}
                  onClick={() => open(!editing)}
                >
                  <I k="spark" s={15} />
                  AI 修改
                </button>
              </>
            )}
            {manage && (
              <button onClick={manage} aria-label={title + ' 操作'}>
                <I k="dots" s={17} />
              </button>
            )}
          </div>
        )}
        {!board&&!local&&<button className="vp-ask" title={'解读'+title} aria-label={title+' 智询解读'} onClick={()=>onSelect()}><I k="spark" s={17}/></button>}
      </header>
      {!board && editing && (
        <form
          className="ot-edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (!instruction.trim()) return
            modify(instruction.trim())
            open(false)
          }}
        >
          <input
            autoFocus
            maxLength={140}
            value={instruction}
            aria-label={title + ' 调整要求'}
            placeholder={'希望怎样展示' + title + '？'}
            onChange={(e) => change(e.target.value)}
          />
          <button type="submit" disabled={!instruction.trim()}>
            调整
          </button>
          <button
            type="button"
            onClick={() => {
              open(false)
              onSelect()
            }}
          >
            分析此图
          </button>
        </form>
      )}
    </>
  )
}
export function Tile({
  x,
  id,
  p,
  board,
  active,
  reply,
  onMode,
  onPart,
  onSelect,
  manage,
  linked,
  onLink,
  modify,
  drill,
  peerMetric,
  changeMetric,
}: {
  x: Data
  id: Key
  p: Plan
  board: boolean
  active: boolean
  reply?: string[]
  onMode: (m: Mode) => void
  onPart: (n: number) => void
  onSelect: (value?: string) => void
  linked: boolean
  onLink: () => void
  modify: (value: string) => void
  manage: () => void
  peerMetric: number
  changeMetric: (i: number) => void
  drill: (i: number) => void
}) {
  const def = catalog[id],
    title = id === 'compare' && mode(p, id) === 'bar' ? '同级组织投入' : def.title,
    m = mode(p, id),
    part = p.part[id] ?? 0
  const options = modes(id, part),
    data = sheet(x, id),
    g = currentGrid(x, id, p)
  const wide =
    ['heat', 'line', 'box', 'timeline'].includes(m) || id === 'compare' || (m === 'table' && g.cols.length >= 4)
  return (
    <section
      className={(id === 'compare' ? 'wk-cross ' : wide ? 'hw-chart ' : '') + 'vp-panel wk-tile'}
      data-wide={wide}
      data-current={active}
      data-part={part}
      data-mode={m}
      data-card={id}
    >
      <CardHeader {...{ id, title, m, options, board, linked, onLink, modify, manage, onMode, onSelect }} />
      {data.length > 1 && (
        <div className="wk-parts">
          {data.map((v, i) => (
            <button key={v.name} aria-pressed={part === i} onClick={() => onPart(i)}>
              {v.name}
            </button>
          ))}
        </div>
      )}
      {reply && (
        <div className={'wk-insight ' + (id === 'hours' ? 'hw-compare' : '')}>
          <strong>{reply[0]}</strong>
          <p>{reply[1]}</p>
        </div>
      )}
      {id === 'compare' && (
        <p className="wk-scope">
          {m === 'heat'
            ? '日班人均工时 · 按星期汇总（小时）'
            : m === 'box'
              ? '12 月 7 日至 13 日 · 至少 4 个有效人周'
              : '12 月 7 日至 13 日 · 作息按记录日，出差休假按年内'}
        </p>
      )}
      <Visual
        key={m + part}
        g={g}
        m={m}
        x={x}
        id={id}
        select={(value) => {
          if (!board) onSelect(value)
        }}
        drill={drill}
        peerMetric={peerMetric}
        changeMetric={changeMetric}
      />
    </section>
  )
}
