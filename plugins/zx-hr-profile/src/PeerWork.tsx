import { useState } from 'react'
import { peers, type Data } from './analysis'
import { short } from './GroupBoard'
import { Viz } from './BoardViz'
import { splitRows } from './leadership'
import { Pager } from './ClassicBoard'
import { measures, titles, units } from './management'

export function PeerWork({
  x,
  drill,
  metric,
  set,
}: {
  x: Data
  drill: (i: number) => void
  metric: number
  set: (i: number) => void
}) {
  const [page, move] = useState(0)
  const [picked, select] = useState<number>()
  const orgs = peers(x)
    .map((g, i) => ({ ...g, i, values: measures(g) }))
    .filter((g) => g.count && g.label)
  const available = titles.map((_, i) => i).filter((i) => orgs.some((g) => g.values[i] != null))
  const field = metric
  const list = orgs.sort((a, b) =>
    field === 2
      ? (a.values[field] ?? Infinity) - (b.values[field] ?? Infinity)
      : (b.values[field] ?? -1) - (a.values[field] ?? -1),
  )
  const rows = splitRows(list, page, 7)
  const g = rows[picked ?? 0]
  if (!g || !available.includes(field))
    return (
      <p>
        当前范围没有可比较的{titles[field]}记录。
        {available.length > 0 && <button onClick={() => set(available[0])}>查看{titles[available[0]]}</button>}
      </p>
    )
  const subject = x.path.length ? '部门' : '单位'
  const display = (v: number | null, i: number) => (v == null ? '—' : v + ' ' + units[i])
  const comparable = list.filter((r) => r.values[field] != null)
  const gap =
    comparable.length < 2
      ? null
      : Number(Math.abs(comparable[0].values[field]! - comparable.at(-1)!.values[field]!).toFixed(2))
  return (
    <div className="mg-comparison">
      <div className="ot-tools">
        <strong>{subject}对比</strong>
        {available.map((i) => (
          <button
            key={i}
            aria-pressed={i === field}
            onClick={() => {
              set(i)
              move(0)
              select(undefined)
            }}
          >
            {titles[i]}
          </button>
        ))}
        <Pager
          page={page}
          size={7}
          n={list.length}
          set={(i) => {
            select(undefined)
            move(i)
          }}
        />
      </div>
      <div className="mg-columns">
        <div className="mg-chart">
          <div>
            <b>{titles[field]}</b> · {units[field]}
            <span>
              {gap == null
                ? '可比样本不足'
                : gap === 0
                  ? '各' + subject + '相同'
                  : '最高与最低相差 ' + gap + ([2, 5].includes(field) ? ' 个百分点' : ' ' + units[field])}
            </span>
          </div>
          <Viz
            title={titles[field]}
            labels={rows.map((r) => short(r.label).replace(/（.*$/, ''))}
            values={{ [titles[field]]: rows.map((r) => r.values[field]) }}
            active={picked}
            pick={(i) => select(i === picked ? undefined : i)}
          />
        </div>
        <div className="mg-table">
          <table>
            <thead>
              <tr>
                <th>{subject}</th>
                <th>周人均</th>
                <th>在岗率</th>
                <th>年内出差</th>
                <th>人均休假</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.i} data-current={r.i === g.i} onClick={() => select(i)}>
                  <td>
                    <button title={r.label ?? ''} onClick={() => drill(r.i)}>
                      {short(r.label)} ›
                    </button>
                  </td>
                  {[0, 2, 1, 3].map((k) => (
                    <td key={k}>{display(r.values[k], k)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mg-picked">
        <button onClick={() => drill(g.i)}>
          {short(g.label)} · 查看{subject} ›
        </button>
        <span>
          {g.weeks} 有效人周 / 在册 {g.count} 人
        </span>
        <span>
          日班 {g.start ?? '—'} 至 {g.dailyEnd ?? '—'}
        </span>
        <span>年内人均出差 {display(g.values[4], 4)}</span>
      </div>
      {(g.values[5] == null || g.values[6] == null) && (
        <details>
          <summary>饱和度与迟到口径</summary>
          {g.values[5] == null && '缺少同周可用工时，实际工时只用于比较投入，不能判定饱和度。'}
          {g.values[6] == null && '缺少排班和迟到认定记录，不能用平均上班时间推算迟到人数。'}
        </details>
      )}
    </div>
  )
}
