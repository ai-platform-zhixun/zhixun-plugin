import type { Key } from './studio'
import { intervalOrder } from './display'
import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { Columns, Composition, Coverage, spectrum } from './Visuals'
import { peers, sheet, type Data, type Peer } from './analysis'

const overviewSources: Record<string, Key[]> = {
  年龄分布: ['ages'],
  工作日工时: ['compare'],
  资格与测评: ['coverage', 'reviews'],
  人员状态: ['status'],
  学历结构: ['education'],
}

export const short = (name: string | null) =>
  name
    ?.replace('北京大商所期货与期权研究中心有限公司', '研究中心')
    .replace('大连商品交易所行政服务有限责任公司', '行政服务公司')
    .replace('大连飞创信息技术有限公司', '飞创公司')
    .replace('大连期货大厦物业管理有限公司', '物业管理公司')
    .replace('大连期货大厦商务运营管理有限公司', '商务运营公司')
    .replace('大商所飞泰测试技术有限公司', '飞泰公司') ?? '未登记'

function WeekHeat({ rows, open }: { rows: Peer[]; open: () => void }) {
  const labels = ['周一', '周二', '周三', '周四', '周五']
  const values = rows.flatMap((g) => g.weekdays).filter((v): v is number => v != null && Number.isFinite(v))
  const low = Math.min(...values),
    high = Math.max(...values)
  return (
    <div className="vp-heat" aria-label="日班人均工时（小时）">
      <div className="vp-week">
        <span>小时 / 人</span>
        {labels.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="vp-units">
        {rows.map((group, i) => (
          <button className="vp-week" key={i} onClick={open}>
            <span title={group.label ?? ''}>{short(group.label)}</span>
            {labels.map((day, j) => {
              const v = group.weekdays[j]
              if (v == null || !Number.isFinite(v))
                return (
                  <span key={day} title="无记录">
                    —
                  </span>
                )
              const intensity = high === low ? 0.5 : (v - low) / (high - low)
              const level = Math.round(10 + intensity * 90)
              return (
                <span
                  key={day}
                  title={short(group.label) + ' · ' + day + ' ' + v + ' 小时'}
                  style={{
                    background: 'color-mix(in srgb, var(--vp-blue) ' + level + '%, var(--surface))',
                    color: level >= 69 ? '#fff' : 'var(--ink)',
                  }}
                >
                  {v.toFixed(2)}
                </span>
              )
            })}
          </button>
        ))}
      </div>
      <div className="vp-scale">
        <span>{Number(low.toFixed(2))}</span>
        {[18, 38, 58, 78, 100].map((v) => (
          <i key={v} style={{ background: 'color-mix(in srgb, var(--vp-blue) ' + v + '%, var(--surface))' }} />
        ))}
        <span>{Number(high.toFixed(2))} 小时</span>
      </div>
    </div>
  )
}
function datum(n: unknown, unit = ' 人') {
  return n == null ? '—' : (typeof n === 'number' ? n.toLocaleString('zh-CN') : String(n)) + unit
}
export function GroupBoard({
  x,
  goto,
  board,
  ask,
  supplements,
  orgTree,
}: {
  orgTree?: ReactNode
  supplements?: ReactNode[]
  x: Data
  goto: (t: number) => void
  board: boolean
  ask: (text: string, details: string[], focus?: Key[]) => void
}) {
  const [coverage, setCoverage] = useState(false)
  const units = peers(x).filter((g) => g.count && g.weekdays?.some((v) => v != null && Number.isFinite(v)))
  const matrix = coverage || !units.length
  const switchView = units.length > 0 && (
    <div className="vp-switch">
      <button aria-label="显示工作日工时" aria-pressed={!matrix} onClick={() => setCoverage(false)}>
        工时
      </button>
      <button aria-label="显示资格与测评" aria-pressed={matrix} onClick={() => setCoverage(true)}>
        测评
      </button>
    </div>
  )
  const p = x.org![1]
  const percent = (v: number) => (x.count ? ((v * 100) / x.count).toFixed(1) + '%' : '—')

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
  function panel(t: number, icon: string, name: string, note: string, body: ReactNode, cl = '', extra?: ReactNode) {
    const tab = ['', '组织结构', '人员配置', '组织能力', '工时投入'][t]
    return (
      <section className={'vp-panel ' + cl}>
        <header>
          <button
            onClick={() => goto(t)}
            aria-label={'进入' + (cl === 'vp-small' || name === '学历结构' ? name : tab)}
          >
            <I k={icon} />
            {name}
          </button>
          {extra || <span>{note}</span>}
          {!board && cl !== 'vp-small' && (
            <button
              className="vp-ask"
              title={'解读' + name}
              aria-label={(name === '学历结构' ? name : tab) + '摘要解读'}
              onClick={() => ask(name + ' · 解读', [name, note], overviewSources[name])}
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
    ['本年末累计', p.截至本年末计划轮岗人数, ' 人'],
    ['未来计划', Number.isFinite(planned) ? planned : null, ' 人'],
    ['累计有计划', Number.isFinite(cumulative) ? cumulative : null, ' 人'],
  ]
  const retire = sheet(x, 'retirement')[0]
    .rows.slice()
    .sort((a, b) => intervalOrder(String(a[0])) - intervalOrder(String(b[0])))
    .map(([k, v]): [string, unknown, string] => [String(k), v, ' 人'])
  const heat = matrix
    ? panel(3, 'grid', '资格与测评', '按工号去重', <Coverage x={x} select={() => goto(3)} />, '', switchView)
    : panel(
        4,
        'clock',
        '工作日工时',
        '日班人均工时',
        <WeekHeat rows={units} open={() => goto(4)} />,
        '',
        switchView,
      )
  const changes = (
    <div className="vp-row vp-third">
      {panel(
        2,
        'people',
        '人员异动',
        '本年',
        list(
          [
            ['新入职仍在册', x.hired, ' 人'],
            ['轮岗', x.transfers, ' 人'],
            ['晋升', x.promotions, ' 人'],
          ],
          1,
        ),
        'vp-small',
      )}
      {panel(2, 'clock', '预计退休', '未来三年 · ' + datum(x.retire), list(retire, 4), 'vp-small')}
      {panel(2, 'compare', '轮岗计划', '至 2027 年底', list(rotation, 2), 'vp-small')}
      {panel(
        4,
        'clock',
        '工时与差旅',
        '',
        list(
          [
            ['平均下班', x.end, ''],
            ['年内出差', x.trips, ' 次'],
            ['年内人均休假', x.leave, ' 天'],
          ],
          3,
        ),
        'vp-small',
      )}
    </div>
  )
  if (supplements && orgTree) {
    const [reading, ...sections] = supplements
    const kpi: [string, number | undefined][] = [
      ['在册人数', x.count],
      ...['在岗', '出差', '休假', '未打卡'].map((label): [string, number | undefined] => [
        label,
        x.status[label] ?? 0,
      ]),
    ]
    return (
      <div className="vp-dashboard org-summary">
        <div className="px-kpis org-numbers">
          {kpi.map(([label, value], i) => (
            <button key={label} onClick={() => goto(i === 0 ? 1 : 2)}>
              <span>{label}</span>
              <b>{datum(value, ' 人')}</b>
            </button>
          ))}
        </div>
        {reading}
        {orgTree}
        {sections.slice(0, 3)}
        <section className="org-compare">
          <div className="wk-region-head">
            <h3>人员变化与部门投入</h3>
            <button onClick={() => goto(4)}>
              部门工时比较 <I k="right" s={13} />
            </button>
          </div>
          <div className="org-extra">
            {heat}
            {changes}
          </div>
        </section>
        {sections.slice(3)}
      </div>
    )
  }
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
          x.age == null ? '' : '平均 ' + x.age + ' 岁',
          <Columns rows={ages} select={() => goto(1)} />,
        )}
        {heat}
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
      {changes}
    </div>
  )
}
