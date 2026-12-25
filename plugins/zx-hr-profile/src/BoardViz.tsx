import { useEffect, useRef } from 'react'
import { init, use } from 'echarts/core'
import { LineChart, BarChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { intervalOrder } from './display'
import { I } from './Charts'
import type { ReactNode } from 'react'
import type { Frequency } from './leadership'
use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, CanvasRenderer])
const colors = ['#119bfa', '#86caff', '#57d8be', '#ae99fa', '#8260ed', '#f0ab45', '#74a1cf']
type Values = (number | null)[]
type Sets = Record<string, Values>
type Props = {
  title: string
  labels: string[]
  values: Sets
  kind?: 'line' | 'bar' | 'ring' | 'stack'
  pick?: (idx: number) => void
  active?: number
}
export function Viz({ title, labels, values, kind = 'bar', pick, active }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const handler = useRef(pick)
  handler.current = pick
  const sig = JSON.stringify([values, labels, kind, active])
  const multi = Object.keys(values).length > 1
  useEffect(() => {
    const el = host.current!
    const chart = init(el, undefined, { renderer: 'canvas' })
    const paint = () => {
      const width = el.clientWidth
      if (!width || !el.clientHeight) return
      const ink = getComputedStyle(el).color
      chart.resize({ silent: true })
      const compact = !!el.closest('.ly-card')
      const dense = compact && labels.length>Math.floor(width/48)
      const horizontal = kind === 'stack'
      const category = {
        type: 'category',
        data: labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#799fc33d' } },
        axisLabel: {
          color: ink,
          hideOverlap: compact,
          interval: dense ? 'auto' : 0,
          fontSize: 11,
          formatter: (v: string) => {
            if (horizontal) return v
            if(compact && /^\d{4}-\d{2}$/.test(v))return dense?v.slice(2).replace('-','/'):v.slice(5)+'月'
            if(compact && v.length>10)return v.slice(0,8)+'…'
            const text = v
              .replace(/^(\d+)岁以下$/, '<$1')
              .replace(/至不足/g, '–')
              .replace(/岁及以上|年以上/, '+')
              .replace(/年|岁/g, '')
              .replace('不足', '<')
            const len = Math.max(2, Math.floor(width / labels.length / 12))
            return /[一-龥]/.test(text) && text.length > len ? text.slice(0, len) + '\n' + text.slice(len) : text
          },
          overflow: 'truncate',
          width: horizontal ? 88 : dense ? 48 : Math.max(24, (width - 18) / labels.length - 3),
        },
      }
      const scale = { type: 'value', show: false, scale: kind === 'line', splitLine: { show: false } }
      const base = {
        animation: false,
        color: colors,
        textStyle: { fontFamily: 'Segoe UI,Microsoft YaHei UI,sans-serif', color: ink },
        tooltip: { renderMode: 'richText', confine: true, trigger: kind === 'ring' ? 'item' : 'axis' },
      }
      chart.setOption(
        kind === 'ring'
          ? {
              ...base,
              series: [
                {
                  type: 'pie',
                  radius: ['62%', '94%'],
                  label: { show: false },
                  labelLine: { show: false },
                  stillShowZeroSum: false,
                  emphasis: { scale: false },
                  data: labels.map((name, i) => ({
                    name,
                    value: Object.values(values)[0][i],
                    itemStyle: { opacity: active == null || active === i ? 1 : 0.34 },
                  })),
                },
              ],
            }
          : {
              ...base,
              grid: {
                left: horizontal ? 94 : 7,
                right: horizontal ? 32 : 6,
                top: horizontal ? 4 : 24,
                bottom: horizontal ? 4 : labels.length > 5 ? 34 : 24,
              },
              xAxis: horizontal ? scale : category,
              yAxis: horizontal ? { ...category, inverse: true } : scale,
              series: Object.entries(values).map(([name, rows], i) => ({
                name,
                type: kind === 'line' ? 'line' : 'bar',
                symbolSize: 6,
                stack: horizontal ? 'staff' : undefined,
                barMaxWidth: multi ? 19 : 41,
                barCategoryGap: '32%',
                label: {
                  show: !dense && (!multi || kind === 'line'),
                  position: kind === 'line' && i === 0 && (!compact || multi) ? 'bottom' : 'top',
                  color: ink,
                  fontSize: 11,
                  fontWeight: 600,
                },
                labelLayout: { hideOverlap: true },
                itemStyle: { borderRadius: horizontal ? 2 : [3, 3, 0, 0] },
                data: rows.map((value, j) => ({
                  value,
                  itemStyle: {
                    opacity: active == null || active === j ? 1 : 0.28,
                    color: multi
                      ? colors[i % colors.length]
                      : ['#63bbff', '#189fff', '#57badc', '#81cbff', '#8f9ceb'][j % 5],
                  },
                })),
              })),
            },
        true,
      )
    }
    const obs = new ResizeObserver(paint)
    obs.observe(el)
    const theme = el.closest('.zx-hr')
    const mode = new MutationObserver(paint)
    if (theme) mode.observe(theme, { attributes: true, attributeFilter: ['data-dark'] })
    chart.on('click', (e) => handler.current?.(e.dataIndex))
    paint()
    return () => {
      mode.disconnect()
      obs.disconnect()
      chart.dispose()
    }
  }, [sig, multi])
  return (
    <div className="bd-chart">
      <div
        className="bd-plot"
        ref={host}
        role="img"
        aria-label={
          title +
          ' ' +
          labels
            .map(
              (l, i) =>
                l +
                ' ' +
                Object.values(values)
                  .map((r) => r[i] ?? '—')
                  .join('/'),
            )
            .join('，')
        }
      />
      {multi && (
        <div className="bd-legend">
          {Object.keys(values).map((v, i) => (
            <span key={v}>
              <i style={{ background: colors[i % colors.length] }} />
              {v}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
export function Block({
  title,
  icon = 'chart',
  right,
  children,
}: {
  title: string
  icon?: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="bd-block">
      <div className="bd-title">
        <I k={icon} s={16} />
        {title}
        <span>{right}</span>
      </div>
      {children}
    </div>
  )
}
export function Band({
  title,
  children,
  cols,
  icon = 'people',
  right,
}: {
  title: string
  cols: string
  children: ReactNode
  icon?: string
  right?: ReactNode
}) {
  return (
    <div className="bd-band">
      <div className="bd-band-heading">
        <I k={icon} s={17} />
        {title}
        <span>{right}</span>
      </div>
      <div className="bd-row" style={{ gridTemplateColumns: cols }}>
        {children}
      </div>
    </div>
  )
}
export function Dist({
  title,
  data,
  pie = false,
  pick,
  total,
  active,
  icon,
}: {
  title: string
  data: Frequency
  pie?: boolean
  pick?: (i: number) => void
  total?: number
  active?: number
  icon?: string
}) {
  const entries = Object.entries(data).filter(([, v]) => typeof v === 'number')
  if (/年龄|年限/.test(title))
    entries.sort(([a], [b]) => intervalOrder(a.replace('至不足', '–')) - intervalOrder(b.replace('至不足', '–')))
  const count = entries.reduce((a, b) => a + b[1], 0)
  const values = Object.fromEntries(entries)
  const graph = (
    <Viz
      {...{ title, pick, active }}
      kind={pie ? 'ring' : 'bar'}
      labels={Object.keys(values)}
      values={{ [title]: Object.values(values) }}
    />
  )
  return (
    <Block title={title} icon={icon ?? (pie ? 'people' : 'chart')}>
      {!count ? (
        <div className="bd-empty">暂无登记</div>
      ) : pie ? (
        <div className="bd-ring">
          <div className="bd-donut">
            {graph}
            <b>{count.toLocaleString()}</b>
          </div>
          <div className="bd-items">
            {entries.map(([k, v], i) => (
              <button key={k} disabled={!pick} aria-pressed={active === i} onClick={() => pick?.(i)} title={k}>
                <i style={{ background: colors[i % colors.length] }} />
                <span>{k}</span>
                <b>{v}</b>
                <em>{((100 * v) / (total || count)).toFixed(1)}%</em>
              </button>
            ))}
          </div>
        </div>
      ) : (
        graph
      )}
    </Block>
  )
}
