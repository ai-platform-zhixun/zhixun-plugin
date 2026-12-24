import { intervalOrder } from './display'
import type { ReactNode } from 'react'
import { I } from './Charts'
import { Columns, Composition, Coverage, spectrum } from './Visuals'
import { sheet, type Data } from './analysis'

function datum(n: unknown, unit = ' 人') {
  return n == null ? '—' : (typeof n === 'number' ? n.toLocaleString('zh-CN') : String(n)) + unit
}
export function GroupBoard({
  x,
  goto,
  board,
  ask,
}: {
  x: Data
  goto: (t: number) => void
  board: boolean
  ask: (text: string, details: string[]) => void
}) {
  const p = x.org![1]
  const percent = (v: number) => (x.count ? ((v * 100) / x.count).toFixed(1) + '%' : '—')
  const valid = x.ages['未登记']
  const items: [string, unknown, string, number][] = [
    ['在册人数', x.count, '按工号去重', 1],
    ...['在岗', '出差', '休假'].map((key): [string, number, string, number] => [
      key + '人数',
      x.status[key] ?? 0,
      '占比 ' + percent(x.status[key] ?? 0),
      2,
    ]),
    ['人均周工时', datum(x.hours, ' 小时'), '12 月 7 日至 13 日', 4],
    ['有效人周', x.weeks, '完整周记录', 4],
  ]
  function panel(t: number, icon: string, name: string, note: string, body: ReactNode, cl = '') {
    const tab = ['', '组织结构', '人员配置', '组织能力', '工时投入'][t]
    return (
      <section className={'vp-panel ' + cl}>
        <header>
          <button onClick={() => goto(t)} aria-label={'进入' + (cl === 'vp-small' || name === '学历结构' ? name : tab)}>
            <I k={icon} />
            {name}
          </button>
          <span>{note}</span>
          {!board && cl !== 'vp-small' && (
            <button
              className="vp-ask"
              title={'解读' + name}
              aria-label={(name === '学历结构' ? name : tab) + '摘要解读'}
              onClick={() => ask('解读' + tab + '中的' + name, [name, note])}
            >
              <I k="spark" />
            </button>
          )}
        </header>
        {body}
      </section>
    )
  }
  const planned = Number(p.快照次日至次年末计划轮岗人数),
    cumulative = Number(p.截至次年末计划轮岗人数)
  function list(items: [string, unknown, string][], column: number) {
    const max = Math.max(1, ...items.map(([, v]) => Number(v) || 0))
    return (
      <div className="vp-list">
        {items.map(([label, n, unit], i) => {
          const color = spectrum[(column + i) % spectrum.length]
          return (
            <div key={label}>
              <i style={{ background: color }} />
              <span>{label}</span>
              <strong>{datum(n, unit)}</strong>
              {column !== 3 && <em style={{ background: color, width: (100 * (Number(n) || 0)) / max + '%' }} />}
            </div>
          )
        })}
      </div>
    )
  }
  const ages = Object.entries(x.ages).sort(([a], [b]) => intervalOrder(a) - intervalOrder(b))
  const rotation: [string, unknown, string][] = [
    ['截至本年末累计', p.截至本年末计划轮岗人数, ' 人'],
    ['未来计划', Number.isFinite(planned) ? planned : null, ' 人'],
    ['累计有计划', Number.isFinite(cumulative) ? cumulative : null, ' 人'],
  ]
  const retire = sheet(x, 'retirement')[0]
    .rows.slice()
    .sort((a, b) => intervalOrder(String(a[0])) - intervalOrder(String(b[0])))
    .map(([k, v]): [string, unknown, string] => [String(k), v, ' 人'])
  return (
    <div className="vp-dashboard">
      <div className="vp-row vp-first">
        <div className="vp-kpis px-kpis">
          {items.map(([key, val, note, tab]) => (
            <button key={key} onClick={() => goto(tab)}>
              <span>{key}</span>
              <b>{datum(val, '')}</b>
              <small>{note}</small>
            </button>
          ))}
        </div>
        {panel(
          1,
          'chart',
          '年龄分布',
          x.age == null ? '' : '平均 ' + x.age + ' 岁' + (valid ? ' · 有记录 ' + datum(x.count - valid) : ''),
          <Columns rows={ages} select={() => goto(1)} />,
        )}
        {panel(3, 'grid', '资格与测评', '按工号去重', <Coverage x={x} select={() => goto(3)} />)}
      </div>
      <div className="vp-row vp-second">
        {panel(
          2,
          'people',
          '人员状态',
          '抽调 ' + datum(p.当前抽调人数) + ' 另列',
          <Composition rows={Object.entries(x.status)} status total={x.count} select={() => goto(2)} />,
        )}
        {panel(
          1,
          'degree',
          '学历结构',
          '在册 ' + datum(x.count),
          <Composition rows={Object.entries(x.education)} total={x.count} select={() => goto(1)} />,
        )}
      </div>
      <div className="vp-row vp-third">
        {panel(
          2,
          'people',
          '人员异动',
          '本年',
          list(
            [
              ['新入职且仍在册', x.hired, ' 人'],
              ['轮岗', x.transfers, ' 人'],
              ['晋升', x.promotions, ' 人'],
            ],
            1,
          ),
          'vp-small',
        )}
        {panel(2, 'clock', '预计退休', '未来三年 · ' + datum(x.retire), list(retire, 4), 'vp-small')}
        {panel(2, 'compare', '轮岗计划', '截至 2027 年底', list(rotation, 2), 'vp-small')}
        {panel(
          4,
          'clock',
          '工时与差旅',
          '',
          list(
            [
              ['平均下班', x.end, ''],
              ['年内已完成出差', x.trips, ' 次'],
              ['年内人均休假', x.leave, ' 天'],
            ],
            3,
          ),
          'vp-small',
        )}
      </div>
    </div>
  )
}
