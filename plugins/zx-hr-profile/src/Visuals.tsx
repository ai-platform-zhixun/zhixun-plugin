import { useEffect, useRef } from 'react'
import { init, use } from 'echarts/core'
import { BarChart, PieChart } from 'echarts/charts'
import { GridComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { coverageMatrix } from './display'
import type { Data } from './analysis'

// Same ECharts modules and renderer as the visual workbench, bundled independently.
use([CanvasRenderer, PieChart, BarChart, GridComponent])
export const spectrum = ['#5598ff', '#14b99e', '#eda324', '#879bb6', '#254e89', '#e96d47', '#35adcb']
export type Series = [string, number][]
const format = (n: number) => n.toLocaleString('zh-CN', { maximumFractionDigits: 3 })
function Plot({
  rows,
  ring = false,
  colors = spectrum,
  select,
}: {
  rows: Series
  ring?: boolean
  colors?: string[]
  select?: (i: number) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const onPick = useRef(select)
  onPick.current = select
  const signature = JSON.stringify([rows, colors])
  useEffect(() => {
    const box = root.current
    if (!box) return
    const instance = init(box, undefined, { renderer: 'canvas' })
    const paint = () => {
      if (!box.clientWidth || !box.clientHeight) return
      const ink = getComputedStyle(box).color
      const data = rows.map(([name, value], i) => ({ name, value, itemStyle: { color: colors[i % colors.length] } }))
      instance.resize({ silent: true })
      instance.setOption(
        {
          animation: false,
          textStyle: { fontFamily: 'Segoe UI, Microsoft YaHei UI, sans-serif', color: ink },
          ...(ring
            ? {
                series: [
                  {
                    type: 'pie',
                    center: ['50%', '50%'],
                    radius: box.closest('.tp-board') ? [32, 41] : ['76%', '97%'],
                    label: { show: false },
                    labelLine: { show: false },
                    stillShowZeroSum: false,
                    emphasis: { scale: false },
                    data,
                  },
                ],
              }
            : {
                grid: { left: 8, top: 23, right: 8, bottom: 3, containLabel: true },
                xAxis: {
                  type: 'category',
                  data: rows.map((r) => r[0]),
                  axisLine: { show: false },
                  axisTick: { show: false },
                  axisLabel: {
                    color: ink,
                    interval: 0,
                    fontSize: 12,
                    width: Math.max(32, (box.clientWidth - 60) / rows.length),
                    overflow: 'break',
                    lineHeight: 15,
                    margin: 8,
                  },
                },
                yAxis: {
                  type: 'value',
                  splitNumber: 4,
                  minInterval: 1,
                  axisLabel: { color: ink, fontSize: 11 },
                  splitLine: { lineStyle: { color: ink, opacity: 0.13, type: 'dashed' } },
                },
                series: [
                  {
                    type: 'bar',
                    barWidth: '52%',
                    barMaxWidth: 40,
                    itemStyle: { borderRadius: [4, 4, 0, 0] },
                    label: { show: true, position: 'top', fontSize: 12, fontWeight: 600, color: ink },
                    data,
                  },
                ],
              }),
        },
        true,
      )
    }
    instance.on('click', (e) => onPick.current?.(e.dataIndex))
    instance.on('mouseover', (e) => {
      box.title = e.name + ' · ' + format(Number(e.value))
    })
    const observer = new ResizeObserver(paint)
    observer.observe(box)
    const theme = box.closest('.zx-hr')
    const watch = new MutationObserver(paint)
    if (theme) watch.observe(theme, { attributes: true, attributeFilter: ['data-dark'] })
    paint()
    return () => {
      watch.disconnect()
      observer.disconnect()
      instance.dispose()
    }
  }, [signature, ring])
  return (
    <div
      role="img"
      aria-label={rows.map(([k, n]) => k + ' ' + n).join('，')}
      className={ring ? 'vp-pie' : 'vp-columns'}
      ref={root}
    />
  )
}
export function Columns({ rows, select }: { rows: Series; select?: (i: number) => void }) {
  return rows.length ? <Plot rows={rows} colors={['#5598ff']} select={select} /> : <p>暂无记录</p>
}
export function Composition({
  rows,
  total,
  select,
  status = false,
}: {
  rows: Series
  total: number
  select?: (i: number) => void
  status?: boolean
}) {
  const palette = status ? ['#3276d6', '#e05289', '#eda326', '#12b899', '#8292ac'] : spectrum
  const complete = total > 0 && rows.reduce((sum, r) => sum + r[1], 0) === total
  return (
    <div className="vp-composition">
      {complete && (
        <div className="vp-disc">
          <Plot ring rows={rows} colors={palette} select={select} />
          <div>
            <b>{format(total)}</b>在册人数
          </div>
        </div>
      )}
      <div className="vp-key">
        {rows.map(([label, n], i) => (
          <button key={label} type="button" disabled={!select} onClick={() => select?.(i)}>
            <i style={{ background: palette[i % palette.length] }} />
            <span>{label}</span>
            <small>{format(n)} 人</small>
            {complete && <b>{((100 * n) / total).toFixed(1)}%</b>}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Coverage({ x, select }: { x: Data; select?: (i: number) => void }) {
  const cells = coverageMatrix(x.count, x.qualified, x.reviews, x.org?.[2]?.资格与360交集)
  return (
    <div className="vp-coverage">
      {cells ? (
        <div className="vp-matrix">
          <span />
          <b>有 360 测评</b>
          <b>无 360 测评</b>
          {[0, 1].map((i) => (
            <div key={i}>
              <span>{i ? '无' : '有'}资格登记</span>
              {cells.slice(i * 2, i * 2 + 2).map((n, j) => (
                <button
                  type="button"
                  key={j}
                  aria-label={(i ? '无' : '有') + '资格登记，' + (j ? '无' : '有') + '测评，' + n + '人'}
                  disabled={!select}
                  onClick={() => select?.(i * 2 + j)}
                  style={{
                    background:
                      'color-mix(in srgb, var(--vp-blue) ' +
                      (12 + (80 * n) / Math.max(1, ...cells)) +
                      '%,var(--surface))',
                    color: n / Math.max(1, ...cells) > 0.52 ? 'white' : 'var(--ink)',
                  }}
                >
                  {format(n)} <small>人</small>
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <p>暂无可比的交叉记录</p>
      )}
      <footer>
        <span>资格登记 {format(x.qualified)} 人</span>
        <span>360 测评 {x.reviews == null ? '未登记' : format(x.reviews) + ' 人'}</span>
      </footer>
    </div>
  )
}
export function WorkBand({ x }: { x: Data }) {
  const valid = x.days.filter((d) => d.start != null && d.end != null && d.end >= d.start)
  if (!valid.length) return <p>暂无成对的上下班记录</p>
  const lo = Math.floor(Math.min(...valid.map((d) => d.start!)) / 60) * 60
  const hi = Math.ceil(Math.max(...valid.map((d) => d.end!)) / 60) * 60
  const range = hi - lo || 60
  const clock = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
  return (
    <div className="vp-band">
      {valid.map((d) => (
        <div key={d.date}>
          <span>{d.date.slice(5)}</span>
          <b>{clock(d.start!)}</b>
          <div>
            <i
              style={{ left: (100 * (d.start! - lo)) / range + '%', width: (100 * (d.end! - d.start!)) / range + '%' }}
            />
          </div>
          <b>{clock(d.end!)}</b>
        </div>
      ))}
    </div>
  )
}
