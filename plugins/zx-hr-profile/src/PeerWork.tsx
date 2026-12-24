import { useState } from 'react'
import { peers, type Data } from './analysis'
import { short } from './GroupBoard'
import { Viz } from './BoardViz'
import { splitRows } from './leadership'
import { Pager } from './ClassicBoard'
export function PeerWork({ x, enter }: { x: Data; enter: (p: number[]) => void }) {
  const [metric, set] = useState(0),
    [page, move] = useState(0),
    [picked, select] = useState<number>()
  const titles = ['人均周工时', '年内出差次数', '当日在岗率', '年内人均休假']
  const orgs = peers(x)
    .map((g, i) => ({
      ...g,
      i,
      values: [g.hours, g.trips, g.count ? Number(((100 * g.present) / g.count).toFixed(1)) : null, g.leave],
    }))
    .filter((g) => g.count && g.label)
  const list = orgs.sort((a, b) => (b.values[metric] ?? -1) - (a.values[metric] ?? -1))
  const rows = splitRows(list, page, 7)
  const g = rows[picked ?? 0]
  if (!g) return null
  return (
    <div className="ot-work">
      <div className="ot-tools">
        <strong>{x.path.length ? '部门' : '单位'}投入对比</strong>
        {titles.map((t, i) => (
          <button
            key={t}
            aria-pressed={i === metric}
            onClick={() => {
              set(i)
              move(0)
              select(undefined)
            }}
          >
            {t}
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
      <div className="ot-peer">
        <Viz
          title={titles[metric]}
          labels={rows.map((g) => short(g.label).replace(/（.*$/, ''))}
          values={{ [titles[metric]]: rows.map((g) => g.values[metric]) }}
          active={picked}
          pick={(i) => select(i === picked ? undefined : i)}
        />
        <div>
          <button onClick={() => enter([...x.path, g.i])}>
            {short(g.label)} · {x.path.length ? '查看部门' : '查看各部门'} ›
          </button>
          {titles.map((k, i) => (
            <div key={k}>
              {k}
              <b>
                {g.values[i] ?? '—'} {g.values[i] != null ? ['小时', '次', '%', '天'][i] : ''}
              </b>
            </div>
          ))}
        </div>
      </div>
      <p>
        周工时按 12 月 7 日至 13
        日的有效人周计算。排班时先看任务量和可用人手，年内差旅仅作背景。缺少班次规则与标准工时，暂不判定迟到和饱和率。
      </p>
    </div>
  )
}
