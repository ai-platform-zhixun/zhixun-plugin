import { useId, useEffect, useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'
import { clock } from './attendance'
import {
  days,
  report,
  dateLabel,
  heatRows,
  toMin,
  compareDay,
  diff,
  type Day,
  type Action,
  type Layout,
} from './hours'

const { mean, peak, earliest, latest, groups, covered, deptWeek, count, gap, headGap } = report
type SelectDay = (day: Day) => void
type Run = (action: Action, question?: string) => void
export type Menu = 'chart' | 'add' | 'org' | 'range' | 'topics' | 'scope' | 'end' | 'start' | null
type Props = {
  layout: Layout
  run: Run
  pick: SelectDay
  picked: Day | null
  menu: Menu
  popup: (m: Menu) => void
}
function Title({ label, icon, children }: { label: string; icon: string; children?: ReactNode }) {
  return (
    <header>
      <I k={icon} />
      <h3>{label}</h3>
      {children}
    </header>
  )
}
function Read({ on, run, label }: { on: boolean; run: () => void; label: string }) {
  return (
    <button aria-label={label + ' AI 解读'} aria-expanded={on} onClick={run} className="hw-read">
      <I k="sparkle" s={18} />
      {on ? '收起' : 'AI 解读'}
      <I k={on ? 'up' : 'arrow'} s={16} />
    </button>
  )
}
function ChartNote({ value }: { value: string }) {
  return <span className="hw-average">{value}</span>
}

function Intro({ layout: v }: { layout: Layout }) {
  let headline = dateLabel(peak) + '人均工时最高，达到 ' + peak.hours + ' 小时'
  let text =
    '当天平均 ' +
    clock(peak.start) +
    ' 上班，' +
    clock(peak.end) +
    ' 下班，比这段时间的平均下班时间晚了 ' +
    report.lateBy +
    ' 分钟。'
  let stat = '约多 ' + report.peakMinutes + ' 分钟',
    label = dateLabel(peak) + '与日均相比'
  if (v.end || v.start) {
    headline = v.end
      ? dateLabel(latest) + '工时最长，平均下班也最晚'
      : dateLabel(earliest) + '平均上班最早，为 ' + clock(earliest.start)
    text = v.end
      ? '从 ' +
        dateLabel(latest) +
        '到 18 日，平均下班时间从 ' +
        clock(latest.end) +
        ' 提前到 ' +
        clock(report.friday.end) +
        '，连续三天提前。'
      : '平均上班时间为 ' + mean.start + '。可点选曲线核对每天的有效打卡记录。'
    stat = '提前 ' + (v.end ? report.endSpan : toMin(mean.start) - earliest.start) + ' 分钟'
    label = v.end ? '12 月 18 日较 15 日' : '最早一天与平均时间相比'
  }
  if (v.detail === 'weekly') {
    headline = '交付组人均周工时比运行组多 ' + gap + ' 小时'
    text = '12 月 7 日至 13 日，共 ' + covered + ' 人的记录覆盖完整一周。'
    stat = deptWeek.toFixed(1) + ' 小时'
    label = '部门人均周工时'
  }
  return (
    <>
      <section className="hw-ai">
        <div>
          <strong>
            <I k="sparkle" />{' '}
            {v.detail === 'weekly' ? 'AI 工时对比' : v.end || v.start ? 'AI 作息分析' : 'AI 总述'}
          </strong>
          <h2>{headline}</h2>
          <p>{text}</p>
        </div>
        <div className="hw-delta">
          <b>{stat}</b>
          <span>{label}</span>
        </div>
      </section>
      <div className="hw-stats">
        {[
          ['人均日工时', mean.hours + ' 小时', days.length + ' 天 · ' + mean.n + ' 条有效记录'],
          ['平均上班时间', mean.start, '最早 ' + clock(earliest.start) + ' · ' + dateLabel(earliest)],
          ['平均下班时间', mean.end, '最晚 ' + clock(latest.end) + ' · ' + dateLabel(latest)],
          ['人均周工时', deptWeek.toFixed(1) + ' 小时', '12 月 7 日至 13 日 · ' + covered + ' 人'],
        ].map(([name, value, sub]) => (
          <section key={name}>
            <span>{name}</span>
            <b>{value}</b>
            <span>{sub}</span>
          </section>
        ))}
      </div>
    </>
  )
}

function widthOf(el: HTMLElement) {
  return Math.max(340, el.clientWidth)
}
function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(814)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    resize(widthOf(el))
    const observer = new ResizeObserver(() => resize(widthOf(el)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}
function dayTitle(d: Day) {
  return (
    d.date +
    ' · ' +
    d.n +
    ' 条记录 · ' +
    clock(d.start) +
    ' – ' +
    clock(d.end) +
    ' · ' +
    d.hours.toFixed(2) +
    ' 小时'
  )
}
function Plot({
  field,
  layout,
  pick,
  picked,
}: Pick<Props, 'layout' | 'pick' | 'picked'> & { field: 'hours' | 'start' | 'end' }) {
  const { ref, width: w } = useChartWidth()
  const id = 'hours-' + useId().replaceAll(':', '')
  const time = field !== 'hours',
    end = field === 'end',
    h = time ? 155 : 205
  const color = end ? 'var(--jade)' : 'var(--blue)',
    ink = end ? 'var(--jadeText)' : 'var(--blueText)'
  const low = !time ? 7.6 : end ? 1065 : 510,
    step = !time ? 0.3 : end ? 15 : 5
  const values = days.map((d) => d[field])
  const left = w < 520 ? 52 : time ? 78 : 62,
    bt = h - 35
  const x = (i: number) => left + (i * (w - left - 36)) / (values.length - 1)
  const y = (v: number) => bt - ((v - low) * (bt - 16)) / (4 * step)
  const fmt = (v: number) => (time ? clock(v) : v.toFixed(2))
  const pts = values.map((v, i) => x(i) + ',' + y(v)).join(' ')
  const focus = layout.detail === 'peak' || layout.detail === 'wed'
  const pair = compareDay(layout.detail === 'wed' ? 3 : 2)
  const baseline = y(field === 'hours' ? Number(mean.hours) : toMin(mean[field]))
  return (
    <div ref={ref} className="hw-plot" data-visual={field}>
      <svg
        width="100%"
        height={h}
        viewBox={'0 0 ' + w + ' ' + h}
        aria-label={field === 'hours' ? '人均工时曲线' : end ? '下班时间曲线' : '上班时间曲线'}
      >
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".24" />
            <stop offset="100%" stopColor={color} stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => {
          const v = low + step * i
          return (
            <g key={i}>
              <line
                x1={left}
                x2={x(10)}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--grid)"
                strokeDasharray={i ? '4 5' : undefined}
              />
              <text textAnchor="end" x={left - 12} y={y(v) + 5}>
                {time ? fmt(v) : v.toFixed(1)}
              </text>
            </g>
          )
        })}
        <polygon points={left + ',' + bt + ' ' + pts + ' ' + x(10) + ',' + bt} fill={'url(#' + id + ')'} />
        <line
          x1={left}
          x2={x(10)}
          y1={baseline}
          y2={baseline}
          stroke="var(--secondary)"
          opacity=".65"
          strokeDasharray="5 5"
        />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
        {days.map((d, i) => {
          const v = values[i],
            cx = x(i),
            cy = y(v)
          const selected = picked
            ? picked.date === d.date
            : focus
              ? d === pair.a || d === pair.b
              : d === (end ? latest : time ? earliest : peak)
          const marked =
            selected ||
            (!focus &&
              !picked &&
              w > 570 &&
              (time ? d === report.firstOut || i === 10 : i === 2 || i === 4 || i === 10))
          const showDay = w >= 630 || i % (w < 440 ? 3 : 2) === 0 || i === 10
          return (
            <g
              key={d.date}
              role="button"
              tabIndex={0}
              aria-label={dayTitle(d)}
              onClick={() => pick(d)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  pick(d)
                }
              }}
            >
              <title>{dayTitle(d)}</title>
              {selected && (
                <>
                  {(time || focus || picked) && (
                    <line x1={cx} x2={cx} y1={cy} y2={bt} stroke={color} strokeDasharray="4 4" />
                  )}
                  <circle cx={cx} cy={cy} r={10} fill={color} opacity=".23" />
                </>
              )}
              <circle
                cx={cx}
                cy={cy}
                r={selected ? 5.8 : 3.8}
                stroke={color}
                fill="var(--surface)"
                strokeWidth={selected ? 3 : 2.5}
              />
              {marked && (
                <text x={cx} y={cy - 13} fontWeight="650" style={{ fill: ink, fontSize: selected ? 17 : 15 }}>
                  {fmt(v)}
                </text>
              )}
              {showDay && (
                <>
                  {selected && focus && w > 700 && (
                    <rect x={cx - 30} y={bt + 7} width="60" height="26" rx={5} fill="var(--tint)" />
                  )}
                  <text x={cx} y={bt + 25} style={{ fill: selected ? ink : undefined }}>
                    {d.date}
                  </text>
                </>
              )}
              <rect x={cx - 13} y={cy - 12} width="26" height="24" fill="transparent" />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
function Heat({ pick, picked }: Pick<Props, 'pick' | 'picked'>) {
  const min = Math.min(...days.map((d) => d.hours)),
    max = peak.hours
  return (
    <div className="hw-heat" data-visual="weekday">
      <div className="hw-cells">
        <span />
        {Array.from('一二三四五六', (n) => (
          <span key={n}>周{n}</span>
        ))}
        {heatRows.map((row, i) => (
          <div key={i} className="hw-week">
            <span>{i ? '12/14 – 12/19' : '12/7 – 12/12'}</span>
            {row.map((d, j) =>
              d ? (
                <button
                  key={d.date}
                  data-level={Math.round(((d.hours - min) / (max - min)) * 6)}
                  aria-label={dayTitle(d)}
                  title={dayTitle(d)}
                  onClick={() => pick(d)}
                  aria-pressed={d.date === (picked ?? peak).date}
                >
                  {d.hours.toFixed(2)}
                </button>
              ) : (
                <b key={j} title="当天无记录">
                  —
                </b>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="hw-key">
        — 当天无记录<span>{min}</span>
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <i key={n} data-level={n} />
        ))}
        {max} 小时
      </div>
    </div>
  )
}
function Weekly({ large = false, run, layout }: Pick<Props, 'run' | 'layout'> & { large?: boolean }) {
  const active = layout.detail === 'weekly'
  return (
    <section data-visual="groups" className="hw-groups">
      <Title icon="compare" label="两组人均周工时">
        {large ? (
          <span>12 月 7 日至 13 日</span>
        ) : (
          <Read label="两组人均周工时" on={active} run={() => run(active ? 'summary' : 'weekly')} />
        )}
      </Title>
      {!large && <p>12 月 7 日至 13 日</p>}
      {groups.map((g) => (
        <div key={g.name} className="hw-team">
          <div>
            <i />
            {g.name}
            <span>{g.valid} 人</span>
            <b>{g.hours} 小时</b>
          </div>
          <div className="hw-meter">
            <div style={{ width: (g.hours / 45) * 100 + '%' }} />
          </div>
        </div>
      ))}
      {!large && (
        <footer>
          交付组人均多<b>{gap} 小时</b>
        </footer>
      )}
    </section>
  )
}
function DailyCards({ pick }: { pick: SelectDay }) {
  return (
    <div className="hw-pair">
      <section data-visual="counts">
        <Title icon="chart" label="每日有效记录">
          <span>共 {mean.n} 条</span>
        </Title>
        <div className="hw-bars">
          {days.map((d) => (
            <button key={d.date} onClick={() => pick(d)} title={dayTitle(d)}>
              {d.n}
              <i data-peak={d === peak} style={{ height: d.n * 4.05 }} />
              <span>{d.date}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="hw-trips">
        <Title icon="work" label="出差与休假">
          <span>本年累计</span>
        </Title>
        {['已完成出差', '已批准休假', '其中年休假'].map((t, i) => (
          <p key={t}>
            <i />
            {t}
            <b>{['68 次', '182 人天', '119 人天'][i]}</b>
          </p>
        ))}
      </section>
    </div>
  )
}
function Comparison({ wed }: { wed: boolean }) {
  const { a, b, startDelta, endDelta, minutes } = compareDay(wed ? 3 : 2)
  const day = wed ? '周三' : '周二'
  const rows = [
    ['平均上班', clock(a.start), clock(b.start), diff(startDelta, true)],
    ['平均下班', clock(a.end), clock(b.end), diff(endDelta, true)],
    ['人均工时', a.hours + ' 小时', b.hours + ' 小时', diff(minutes)],
  ]
  return (
    <div className="hw-pair">
      <section className="hw-compare">
        <Title icon="sparkle" label="AI 解读">
          <span>两个{day}的对比</span>
        </Title>
        <h2>
          同样是{day}，{b.date.slice(3)} 日的人均工时比 {a.date.slice(3)} 日{diff(minutes)}
        </h2>
        <div>
          {rows.map(([title, , value, delta]) => (
            <div key={title}>
              <span>{title}</span>
              <b>{value}</b>
              {delta}
            </div>
          ))}
        </div>
        <p>
          {a.n === b.n ? '两天各有 ' + a.n : '两天分别有 ' + a.n + ' 和 ' + b.n}{' '}
          条有效记录。建议对照两天的排班和任务安排，核查工时变化的原因。
        </p>
      </section>
      <section>
        <Title icon="table" label={'两个' + day + '的打卡记录'} />
        <table>
          <thead>
            <tr>
              <th>指标</th>
              <th>{dateLabel(a)}</th>
              <th>{dateLabel(b)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([t, x, y]) => (
              <tr key={t}>
                <td>{t}</td>
                <td>{x}</td>
                <td className="hw-mark">{y}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
function Cross(p: Props) {
  return (
    <>
      <section className="hw-ai hw-cross">
        <div>
          <strong>
            <I k="sparkle" /> AI 交叉分析
            <span>
              <I k="people" />
              人员配置
              <I k="link" />
              <I k="clock" />
              工时投入
            </span>
          </strong>
          <h2>
            交付组比运行组少 {headGap} 人，人均周工时多 {gap} 小时
          </h2>
          <p>
            12 月 7 日至 13 日，两组各有 {groups[0].valid}{' '}
            人计入工时统计。仅凭一周记录，还不能判断交付组是否缺人。
          </p>
        </div>
      </section>
      <div className="hw-pair hw-double">
        <section data-visual="staff">
          <Title icon="people" label="两组在册人数">
            <span>截至 12 月 19 日</span>
          </Title>
          <div className="hw-ring-row">
            <div
              className="hw-ring"
              style={{
                background:
                  'conic-gradient(var(--blue) ' + (groups[0].staff / count) * 100 + '%, var(--jade) 0)',
              }}
            >
              <div>
                <b>{count} 人</b>在册人数
              </div>
            </div>
            <div>
              {groups.map((g) => (
                <p key={g.name}>
                  <i />
                  {g.name}
                  <span>{g.staff} 人</span>
                  <b>{((100 * g.staff) / count).toFixed(1)}%</b>
                </p>
              ))}
            </div>
          </div>
        </section>
        <Weekly {...p} large />
      </div>
      <section className="hw-details">
        <Title icon="table" label="团队工时明细">
          <button className="hw-read" onClick={() => p.run('scope')}>
            <I k="layers" />
            统计口径
            <I k="right" s={16} />
          </button>
        </Title>
        <div className="hw-overflow">
          <table>
            <thead>
              <tr>
                {['团队', '在册人数（12 月 19 日）', '计入周工时人数', '人均周工时', '较部门均值'].map(
                  (n) => (
                    <th key={n}>{n}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.name}>
                  <td>{g.name}</td>
                  <td>{g.staff} 人</td>
                  <td>{g.valid} 人</td>
                  <td>
                    <b>{g.hours} 小时</b>
                  </td>
                  <td style={{ color: g.hours > deptWeek ? 'var(--blueText)' : 'var(--jadeText)' }}>
                    {g.hours > deptWeek ? '+' : ''}
                    {(g.hours - deptWeek).toFixed(1)} 小时
                  </td>
                </tr>
              ))}
              <tr>
                <td>运营支持部</td>
                <td>{count} 人</td>
                <td>{covered} 人</td>
                <td>{deptWeek.toFixed(1)} 小时</td>
                <td>—</td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer>
          <strong>
            <I k="sparkle" />
            AI 建议
          </strong>
          <p>先核对两组当周的排班和缺卡情况，再结合任务量评估是否需要支援。</p>
          <button onClick={() => p.run('save')}>
            <I k="save" s={18} />
            保存为专题
          </button>
        </footer>
      </section>
    </>
  )
}
function Chart({ p, field }: { p: Props; field: 'hours' | 'start' | 'end' }) {
  const { menu, popup, layout: v, run } = p
  const primary = field === 'hours',
    heat = primary && v.chart === 'heat',
    end = field === 'end'
  const label = primary
    ? '每日人均工时' + (heat ? '热力图' : '')
    : '每日平均' + (end ? '下' : '上') + '班时间'
  const expanded = primary ? v.detail === 'peak' || v.detail === 'wed' : v.detail === 'endRead'
  const key = primary ? 'chart' : field
  return (
    <section className="hw-chart" data-extra={!primary}>
      <Title label={label} icon={heat ? 'grid' : 'graph'}>
        {heat ? (
          <span>小时 / 人</span>
        ) : (
          <ChartNote value={primary ? '日均 ' + mean.hours + ' 小时' : '平均 ' + mean[field]} />
        )}
        {field !== 'start' && (
          <Read
            on={expanded}
            label={label}
            run={() => run(expanded ? 'summary' : primary ? 'peak' : 'endRead')}
          />
        )}
        <div className="hw-anchor" data-popup="">
          <button aria-label={label + '更多操作'} aria-expanded={menu === key} onClick={() => popup(key)}>
            <I k="dots" />
          </button>
          {menu === key && (
            <div className="hw-popup">
              {primary ? (
                <button onClick={() => run(heat ? 'line' : 'heat')}>
                  {heat ? '切回折线图' : '按星期展示热力图'}
                </button>
              ) : (
                <button onClick={() => run(end ? 'removeEnd' : 'removeStart')}>移除此图</button>
              )}
              <button onClick={() => run('log')}>查看每日工时明细</button>
            </div>
          )}
        </div>
      </Title>
      {heat ? <Heat {...p} /> : <Plot {...p} field={field} />}
    </section>
  )
}
export function HoursCharts(p: Props) {
  const { layout: v, run, pick, picked } = p
  if (v.cross) return <Cross {...p} />
  return (
    <>
      <Intro layout={v} />
      <div className="hw-pair">
        <Chart field="hours" p={p} />
        <Weekly {...p} />
      </div>
      {picked && (
        <section className="hw-day">
          <b>{dateLabel(picked)}</b>
          <span>{picked.n} 条有效记录</span>
          <span>平均上班 {clock(picked.start)}</span>
          <span>平均下班 {clock(picked.end)}</span>
          <span>人均 {picked.hours} 小时</span>
          <button onClick={() => pick(picked)} aria-label="关闭当日记录">
            <I k="x" />
          </button>
        </section>
      )}
      {(v.detail === 'peak' || v.detail === 'wed') && <Comparison wed={v.detail === 'wed'} />}
      {v.detail === 'weekly' && (
        <section className="hw-day">
          <b>AI 解读</b>按完整周计算，交付组与运行组的人均周工时相差 {gap} 小时。
          <button className="hw-read" onClick={() => run('cross')}>
            结合人员配置查看
            <I k="right" />
          </button>
        </section>
      )}
      {v.start && <Chart field="start" p={p} />}
      {v.end && <Chart field="end" p={p} />}
      {v.detail === 'endRead' && (
        <section className="hw-day">
          <b>AI 解读</b>最晚的 {dateLabel(latest)} 与最早的 {dateLabel(report.firstOut)} 相差{' '}
          {latest.end - report.firstOut.end} 分钟。
        </section>
      )}
      <DailyCards pick={pick} />
      <details className="hr-log">
        <summary>
          逐日考勤明细<span>2026 年 12 月</span>
        </summary>
        <div className="hw-overflow">
          <table>
            <thead>
              <tr>
                {['日期', '有效记录', '平均上班', '平均下班', '人均在岗时长'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  <td>{d.n}</td>
                  <td>{clock(d.start)}</td>
                  <td>{clock(d.end)}</td>
                  <td>{d.hours.toFixed(2)} 小时</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>仅统计应出勤日的有效非夜班记录，缺卡不补零。周工时只计算记录完整的人周。</p>
      </details>
    </>
  )
}
