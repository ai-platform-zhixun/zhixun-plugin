import { useRef, useState, useEffect } from 'react'
import brand from './brand.png'
import { I } from './Charts'
import { useSnapshot, type Point, type Snapshot } from './source'
import { Stats, Trend, Rows, day, time } from './SourceCharts'
import { change, initial, intent, readTopics, storeTopic, type Layout, type Action } from './hours'
import { Controls as CardControls, Values, SeriesTable, type View } from './Cards'
import {
  fields,
  labels,
  ids,
  legal,
  blocked,
  parse,
  modelPlan,
  localAlias,
  safeWords,
  answerFor,
  displayRows,
  type Plan,
  type Id,
} from './canvas'
const tabs = ['概览', '组织结构', '人员配置', '组织能力', '工时投入', '全部信息']
const buttons = [
  ['AI 总结', 'report', 'peak'],
  ['AI 作息分析', 'clock', 'both'],
  ['AI 工时对比', 'compare', 'weekly'],
  ['AI 交叉分析', 'tree', 'cross'],
  ['切换图表', 'graph', 'chart'],
  ['添加分析', 'add', 'add'],
  ['保存专题', 'save', 'save'],
] as const
const nameOf = (x: Snapshot) => x.depts[x.path[1]]?.label ?? x.units[x.path[0]]?.label ?? '集团整体'
const label = (v: Layout) =>
  v.cross
    ? '人数与工时对比' + (v.cards?.compare === 'bar' ? ' · 条形图' : '') + (v.cards?.sorted ? ' · 降序' : '')
    : [
        v.cards?.hours ? '工时明细' : v.chart === 'heat' ? '工时热力图' : '工时趋势',
        v.start && (v.cards?.start ? '上班明细' : '上班'),
        v.end && (v.cards?.end ? '下班明细' : '下班'),
        v.detail === 'peak' && '峰值',
        v.detail === 'weekly' && '同级对比',
      ]
        .filter(Boolean)
        .join(' · ')
const val = (n: number | string | null, unit = '') => (n == null ? '—' : n + unit)
function access(x: Snapshot) {
  const key = 'zx-hr-profile:weknora:' + x.version + ':' + x.path.join('-')
  return {
    getItem: () => localStorage.getItem(key),
    setItem: (_: string, value: string) => localStorage.setItem(key, value),
  }
}
export function Organization({ back }: { back: () => void }) {
  const [path, go] = useState<number[]>([])
  const [tab, view] = useState(0)
  const [board, setBoard] = useState(false)
  const { data, failed, reload } = useSnapshot(path)
  const [rail, setRail] = useState(() => window.innerWidth >= 1040)
  if (!data)
    return (
      <section data-hours="" className="hr-container">
        <div className="ribbon-tabs">
          <button aria-label="返回首页" onClick={back}>
            <I k="back" />
          </button>
          组织画像
        </div>
        <div className="wk-wait" role="status">
          {failed ? (
            <>
              <b>暂时无法读取 WeKnora 人力数据</b>
              <span>请检查本机智能人力服务和只读连接器</span>
              <button onClick={reload}>重新连接</button>
              {path.length > 0 && <button onClick={() => go([])}>返回集团</button>}
            </>
          ) : (
            <b>正在读取 WeKnora 组织画像</b>
          )}
        </div>
      </section>
    )
  return (
    <Canvas key={path.join(':')} {...{ x: data, tab, view, go, board, setBoard, rail, setRail, back, reload }} />
  )
}
type Controls = {
  x: Snapshot
  tab: number
  view: (t: number) => void
  go: (p: number[]) => void
  board: boolean
  setBoard: (n: boolean) => void
  rail: boolean
  setRail: (n: boolean) => void
  back: () => void
  reload: () => void
}
function Canvas({ x, tab, view, go, board, setBoard, rail, setRail, back, reload }: Controls) {
  const [v, set] = useState(initial)
  const [menu, popup] = useState('')
  const [picked, pick] = useState<Point>()
  const [draft, edit] = useState('')
  const [question, say] = useState('')
  const [msg, notify] = useState('')
  const [topics, save] = useState(() => {
    try {
      return readTopics(access(x))
    } catch {
      return []
    }
  })
  const [log, expand] = useState(false)
  const main = useRef<HTMLElement>(null)
  const a = x.path[0],
    b = x.path[1],
    current = nameOf(x),
    days = x.days
  const groups = a === undefined ? x.units : x.depts
  const peak = days.reduce<Point | undefined>((p, d) => (!p || d.hours > p.hours ? d : p), undefined)
  const n = days.reduce((s, d) => s + d.n, 0)
  const avg = n ? days.reduce((s, d) => s + d.hours * d.n, 0) / n : null
  const high = groups.filter((g) => g.hours !== null).sort((l, r) => r.hours! - l.hours!)[0]
  const gap = x.hours !== null && high ? Math.abs(high.hours! - x.hours).toFixed(2) : null
  const crossText = high
    ? (high.label ?? '未登记') +
      '人均周工时 ' +
      high.hours +
      ' 小时' +
      (gap !== null ? '，与当前范围相差 ' + gap + ' 小时' : '')
    : '没有可比较的完整周'
  const dailyText = peak
    ? day(peak) + ' 人均日班工时最高，达到 ' + peak.hours.toFixed(2) + ' 小时'
    : '本期没有日班工时记录'
  const scopeText =
    '12 月 7 日至 13 日为唯一完整周，按 ' +
    x.weeks +
    ' 个有效人周统计。下班时间按 ' +
    x.punches +
    ' 次有效打卡加权。'
  const summaries = [
    [
      current + '在册 ' + x.count + ' 人，当前在岗 ' + (x.status['在岗'] ?? 0) + ' 人',
      '有资格登记 ' + x.qualified + ' 人，平均周工时 ' + val(x.hours, ' 小时') + '。',
    ],
    [
      current + '在册 ' + x.count + ' 人',
      '硕士及以上 ' +
        x.masters +
        ' 人，占 ' +
        ((x.masters * 100) / x.count).toFixed(1) +
        '%。平均年龄 ' +
        val(x.age, ' 岁') +
        '。',
    ],
    [
      '本年新入职且当前在册 ' + x.hired + ' 人，已轮岗 ' + x.transfers + ' 人',
      '未来三年预计退休 ' + val(x.retire, ' 人') + '。未打卡不等于缺勤。',
    ],
    [
      '有资格登记 ' + x.qualified + ' 人，360 测评覆盖 ' + x.reviews + ' 人',
      '共 ' + x.certificates + ' 条资格登记。记录数量与实际持证人数分开统计。',
    ],
    [
      v.cross || v.detail === 'weekly' ? crossText : dailyText,
      v.cross || v.detail === 'weekly'
        ? scopeText
        : peak
          ? '当日有 ' +
            peak.n +
            ' 人记录，平均上班 ' +
            time(peak.start) +
            '，平均下班 ' +
            time(peak.end) +
            '。' +
            (avg !== null ? '比日班均值高约 ' + Math.round((peak.hours - avg) * 60) + ' 分钟。' : '')
          : scopeText,
    ],
  ]
  const focus = tab === 5 ? 0 : tab
  const info = summaries[focus]
  const ready = tab === 4
  const actions: [string, Action][] = v.cross
    ? [
        ['保存这次对比为专题', 'save'],
        ['查看工时统计口径', 'scope'],
        ['回到每日工时', 'reset'],
      ]
    : v.end
      ? [
          ['结合人员配置比较工时', 'cross'],
          ['再看上班时间趋势', 'start'],
          ['查看每日明细', 'log'],
        ]
      : v.chart === 'heat'
        ? [
            ['再加一张下班时间趋势图', 'end'],
            ['结合人员配置比较工时', 'cross'],
            ['切回折线图', 'line'],
          ]
        : v.detail === 'peak'
          ? [
              ['把每日工时换成热力图', 'heat'],
              ['哪天下班最早？', 'earliest'],
              ['查看每日明细', 'log'],
            ]
          : [
              ['哪一天的工时最长？', 'peak'],
              ['上下班时间有什么变化？', 'both'],
              ['结合人员配置比较工时', 'cross'],
              ['把每日工时按星期排列', 'heat'],
            ]
  const [views, updateViews] = useState<Partial<Record<Id, View>>>({})
  const [active, selectCard] = useState<Id>()
  const [busy, waiting] = useState(false)
  const [model, byModel] = useState(false)
  const request = useRef<AbortController>()
  useEffect(() => () => request.current?.abort(), [])
  const target =
    active ?? (tab === 4 && v.cross ? 'compare' : undefined) ?? ids.find((id) => fields[id].tab === tab)
  const getView = (id: Id): View => {
    const base = { mode: fields[id].modes[0] }
    if (board) return base
    if (id === 'hours') return { mode: v.cards?.hours ?? v.chart }
    if (id === 'start' || id === 'end') return { mode: v.cards?.[id] ?? 'line' }
    if (id === 'compare') return { mode: v.cards?.compare ?? 'table', sorted: v.cards?.sorted }
    return views[id] ?? base
  }
  const [subject, remember] = useState('')
  const answer = active && question && !busy ? answerFor(x, active, subject || question) : undefined
  const feedback = (id: Id) =>
    !board &&
    active === id &&
    answer && (
      <div className="wk-insight">
        <strong>{answer[0]}</strong>
        <p>{answer[1]}</p>
      </div>
    )
  const title = busy ? '正在理解画布请求…' : (answer?.[0] ?? (question && msg ? msg : info[0]))
  const controls = (id: Id) => !board && tab !== 0 && <CardControls {...{ id, drive, mode: getView(id).mode }} />
  const cards = (i: number) => ids.filter((id) => fields[id].tab === i)
  const questions: string[][] = [
    [
      '组织概况如何？',
      '硕士及以上有多少人？',
      '目前有多少人在岗？',
      '多少人登记了专业资格？',
      '上下班时间有什么变化？',
    ],
    ['硕士及以上有多少人？', '学历结构换成环形图', '哪个年龄段人数最多？', '年龄结构按人数排序'],
    ['目前有多少人在岗？', '人员状态换成环形图', '本年有多少人轮岗？', '查看人员变动明细'],
    ['多少人登记了专业资格？', '360 测评覆盖多少人？', '查看任务和研究文稿'],
  ]
  function drive(
    { id, op }: Plan,
    q = op === 'read' ? '解读' + fields[id].title : fields[id].title + ' · ' + labels[op],
    ai = false,
  ) {
    request.current?.abort()
    waiting(false)
    const f = fields[id]
    if (!legal(id, op) || (op === 'ring' && displayRows(x, id).reduce((a, r) => a + (r[1] ?? 0), 0) !== x.count)) {
      notify(f.title + '不支持这种展示，可查看' + f.modes.map((m) => labels[m]).join('、'))
      return
    }
    const prev = getView(id)
    const mode = op === 'read' || op === 'sort' ? prev.mode : op === 'reset' ? f.modes[0] : op
    const sorted = op === 'sort' || (op !== 'reset' && prev.sorted)
    hide()
    if (id === 'start' || id === 'end' || id === 'compare' || id === 'hours') {
      const action: Action =
        id === 'compare'
          ? v.cross
            ? 'cross'
            : 'weekly'
          : id === 'hours'
            ? op === 'read'
              ? 'peak'
              : mode === 'heat'
                ? 'heat'
                : 'line'
            : id
      const next = change(v, action)
      const extra = { ...v.cards }
      if (id === 'compare') {
        extra.compare = mode === 'bar' ? 'bar' : 'table'
        extra.sorted = sorted
      } else extra[id] = mode === 'table' ? 'table' : undefined
      set({ ...next, cards: extra })
    } else updateViews((old) => ({ ...old, [id]: { mode, sorted } }))
    if (tab !== 5) view(f.tab)
    remember(
      active === id &&
        subject &&
        !/最多|最少|最高|最低|最晚|最早|最短|最长|博士|本科|专科|硕士|硕博|轮岗|晋升|入职|退休|测评|资格|在岗|休假|出差|未打卡|星期[一二三四五六日]|周[一二三四五六日]/.test(
          q,
        )
        ? subject
        : q,
    )
    selectCard(id)
    setRail(true)
    say(q)
    byModel(ai)
    requestAnimationFrame(() =>
      main.current?.querySelector('[data-card="' + id + '"]')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  function hide() {
    request.current?.abort()
    waiting(false)
    selectCard(undefined)
    remember('')
    byModel(false)
    popup('')
    notify('')
    say('')
    pick(undefined)
  }
  function goto(t: number, q = '') {
    hide()
    view(t)
    say(q)
    if (q) setRail(true)
    main.current?.scrollTo(0, 0)
  }
  function run(act: Action, q = '', preset?: Layout) {
    if (!preset && ['peak', 'start', 'end', 'earliest', 'heat', 'line'].includes(act)) {
      const id = act === 'start' ? 'start' : act === 'end' || act === 'earliest' ? 'end' : 'hours'
      const op = act === 'heat' || act === 'line' ? act : act === 'start' || act === 'end' ? 'line' : 'read'
      return drive({ id, op }, q || undefined)
    }
    hide()
    const next = preset ?? change(v, act)
    if (act === 'both' && next.cards) next.cards = { ...next.cards, start: undefined, end: undefined }
    if (act === 'cross' || act === 'weekly') selectCard('compare')
    if (['save', 'saveReset'].includes(act)) {
      try {
        save(storeTopic(access(x), v))
        notify('已保存专题，可从「我的专题」重开')
      } catch {
        notify('本机无法保存，已保留当前画布')
        return
      }
    }
    if (act === 'open' && !preset) {
      if (!topics.length) {
        notify('当前组织还没有专题')
        return
      }
      set(topics[0])
    } else set(next)
    if (act === 'scope') notify(scopeText)
    if (act === 'both' || act === 'endRead')
      notify('按日班打卡汇总，缺卡不补零。平均下班时间为 ' + val(x.end) + '。')
    if (act === 'reset') notify('已恢复默认画布')
    expand(act === 'log')
    view(4)
    say(q || '分析' + current + '的工时投入')
    setRail(true)
    requestAnimationFrame(() => {
      const root = main.current
      if (!root) return
      root.scrollTop = 0
      const dest =
        act === 'log' ? '.wk-log' : act === 'both' ? '[data-visual=start]' : act === 'weekly' ? '.wk-cross' : ''
      if (dest) root.querySelector(dest)?.scrollIntoView({ block: 'nearest' })
    })
  }
  async function ask(value = draft) {
    const q = value.trim().replace(/\s+/g, '')
    if (!q) return
    request.current?.abort()
    waiting(false)
    if (busy) say('')
    edit('')
    const unsupported = () => notify('请按当前组织和数据期间提问，可从左侧选择常用问题。')
    if (blocked(q)) return unsupported()
    if (q.includes('在册') && !/年龄|学历|入职/.test(q)) return goto(1, q)
    if (/出差次数|休假天数/.test(q)) {
      goto(4, q)
      notify('年内已完成出差 ' + val(x.trips, ' 次') + '，人均休假 ' + val(x.leave, ' 天'))
      return
    }
    if (/概览|概况/.test(q)) return goto(0, q)
    const k = intent(q)
    if (
      k &&
      (/交叉分析|结合.*工时|人数.*工时|上下班|作息|专题|口径|回到每日|每日明细|添加分析/.test(q) ||
        (ready && /保存|恢复默认/.test(q)))
    )
      return run(k, q)
    const direct = parse(q, target)
    const words = safeWords(q)
    const needsModel =
      /甜甜圈|受教育程度|文凭|岁数|出勤情况|离开办公室|到办公室|圆形占比|横着排|用长条|逐行列出|一行一个|排行|高低顺序|画条线|走势|颜色深浅|矩阵/.test(
        q,
      )
    if (!needsModel && direct) return drive(direct, q)
    if (!needsModel && k && (/工时|打卡|下班|上班|热力|作息/.test(q) || ready)) return run(k, q)
    if (!needsModel) {
      const index = [/总结/, /结构|在册/, /人员配置/, /组织能力/].findIndex((r) => r.test(q))
      return index < 0 ? unsupported() : goto(index, q)
    }
    const controller = new AbortController()
    request.current = controller
    waiting(true)
    say(q)
    byModel(false)
    notify('')
    selectCard(target)
    try {
      const result = await fetch('api/zx-hr-profile/v1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ current: target ?? null, words }),
        signal: controller.signal,
      })
      const alias = localAlias(q, target)
      const plan = result.ok ? modelPlan(await result.text()) : result.status === 409 ? alias : undefined
      if (!controller.signal.aborted && plan && (!alias || alias.id === plan.id)) {
        return drive(plan, q, result.ok)
      }
    } catch {
    } finally {
      if (!controller.signal.aborted) waiting(false)
    }
    if (!controller.signal.aborted) {
      say('')
      notify('智询暂未识别，请检查默认模型或直接使用图表按钮。')
    }
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') popup('')
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  const toggle = (m: string) => popup(menu === m ? '' : m)
  const header = (i: number) => (
    <section className="hw-ai">
      <div>
        <strong>
          <I k="spark" />
          AI {i === 0 ? '总述' : i === 4 && v.cross ? '交叉分析' : '分析'}
        </strong>
        <h2>{summaries[i][0]}</h2>
        <p>{summaries[i][1]}</p>
      </div>
    </section>
  )
  const metrics = (i: number) =>
    i === 1 ? (
      <Stats
        items={[
          ['在册人数', x.count, '人'],
          ['平均年龄', x.age, '岁'],
          ['硕士及以上', x.masters, '人'],
          ['硕士及以上占比', ((x.masters * 100) / x.count).toFixed(2) + '%', '按在册统计'],
        ]}
      />
    ) : i === 2 ? (
      <Stats
        items={[
          ['在岗', x.status['在岗'] ?? 0, '人'],
          ['出差', x.status['出差'] ?? 0, '人'],
          ['休假', x.status['休假'] ?? 0, '人'],
          ['未打卡', x.status['未打卡'] ?? 0, '人'],
        ]}
      />
    ) : i === 3 ? (
      <Stats
        items={[
          ['有资格登记', x.qualified, '人'],
          ['历史 360 测评', x.reviews, '人'],
          ['任务登记', x.tasks, '条'],
          ['关联研究文稿', x.reports, '份'],
        ]}
      />
    ) : (
      <Stats
        items={[
          ['日班人均工时', avg?.toFixed(2) ?? null, days.length + ' 天 · ' + n + ' 人日'],
          ['平均下班时间', x.end, x.punches + ' 次打卡'],
          ['人均周工时', val(x.hours, ' 小时'), x.weeks + ' 个有效人周'],
          ['年内已完成出差', val(x.trips, ' 次'), '人均休假 ' + val(x.leave, ' 天')],
        ]}
      />
    )
  const comparison = (
    <section
      className="wk-cross"
      data-card="compare"
      data-mode={getView('compare').mode}
      data-current={active === 'compare'}
    >
      <header>
        <I k="compare" />
        <h3>{a === undefined ? '一级单位' : '统计部门'}人数与工时</h3>
        <span>12 月 7 日至 13 日</span>
        {controls('compare')}
      </header>
      {feedback('compare')}
      {getView('compare').mode === 'bar' ? (
        <Values x={x} id="compare" view={getView('compare')} />
      ) : (
        <div className="wk-scroll">
          <table>
            <thead>
              <tr>
                {['组织', '在册人数', '有效人周', '人均周工时', '平均下班'].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups
                .map((g, i) => ({ g, i }))
                .sort((l, r) => (getView('compare').sorted ? (r.g.hours ?? -1) - (l.g.hours ?? -1) : 0))
                .map(({ g, i }) => (
                  <tr key={i}>
                    <td>
                      <button disabled={!g.label} onClick={() => go(a === undefined ? [i] : [a, i])}>
                        {g.label ?? '未登记'}
                      </button>
                    </td>
                    <td>{g.count}</td>
                    <td>{g.weeks}</td>
                    <td>{val(g.hours, ' 小时')}</td>
                    <td>{val(g.end)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
  function plot(field: 'hours' | 'start' | 'end') {
    const hours = field === 'hours',
      caption = hours ? '每日人均工时' : field === 'end' ? '每日平均下班时间' : '每日平均上班时间'
    return (
      <section
        className="hw-chart"
        key={field}
        data-card={field}
        data-current={active === field}
        data-mode={getView(field).mode}
      >
        <header>
          <I k="graph" />
          <h3>{caption}</h3>
          {controls(field)}
          {!hours && (
            <button className="hw-read" onClick={() => run(field === 'end' ? 'removeEnd' : 'removeStart')}>
              移除
            </button>
          )}
        </header>
        {!(hours && v.detail === 'peak' && peak) && feedback(field)}
        {getView(field).mode === 'table' ? (
          <SeriesTable x={x} id={field} />
        ) : (
          <Trend
            days={days}
            field={field}
            heat={!board && hours && v.chart === 'heat'}
            selected={picked}
            select={(d) => pick(d === picked ? undefined : d)}
          />
        )}
        {picked && (
          <div className="wk-pad hw-day">
            {day(picked)}　{picked.n} 人　{picked.hours} 小时　上班 {time(picked.start)}（{picked.ins} 次）　下班{' '}
            {time(picked.end)}（{picked.outs} 次）
          </div>
        )}
      </section>
    )
  }
  const hours = (
    <>
      {!board && v.cross && ready ? (
        comparison
      ) : (
        <>
          {metrics(4)}
          {plot('hours')}
          {!board && v.detail === 'peak' && peak && (!active || active === 'hours') && (
            <section className="hw-compare">
              <div>
                <strong>{answer?.[0] ?? dailyText}</strong>
                <p>{answer?.[1] ?? summaries[4][1]} 建议核对当天排班和出勤人数。</p>
              </div>
            </section>
          )}
          {!board && v.start && plot('start')}
          {!board && v.end && plot('end')}
          <details open={log} className="wk-log" onToggle={(e) => expand(e.currentTarget.open)}>
            <summary>逐日明细 · {days.length} 个记录日</summary>
            <div className="wk-scroll">
              <table>
                <thead>
                  <tr>
                    {['日期', '有记录人数', '日均工时', '平均上班', '平均下班'].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d.date}>
                      <td>{day(d)}</td>
                      <td>{d.n}</td>
                      <td>{d.hours}</td>
                      <td>{time(d.start)}</td>
                      <td>{time(d.end)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {comparison}
        </>
      )}
    </>
  )
  const details = (i: number) => (
    <div className="wk-grid">
      {cards(i).map((id) => (
        <section key={id} data-card={id} data-mode={getView(id).mode} data-current={active === id}>
          <header>
            <I k={id === 'education' ? 'degree' : id === 'status' ? 'people' : 'chart'} />
            <h3>{fields[id].title}</h3>
            {controls(id)}
          </header>
          {feedback(id)}
          <Values x={x} id={id} view={getView(id)} />
        </section>
      ))}
    </div>
  )
  const tool = (text: string, icon: string, fn: () => void, active = false) => (
    <button key={text} className={'rb-big hw-tool' + (active ? ' active' : '')} onClick={fn}>
      <span className="rb-big-icon">
        <I k={icon} s={22} />
      </span>
      {text}
    </button>
  )
  return (
    <section className="hr-container" data-hours="" data-wk="">
      <header className="hr-ribbon">
        <div className="ribbon-tabs">
          <button className="hr-back" aria-label="返回首页" onClick={back}>
            <I k="back" s={18} />
          </button>
          <button
            className="hr-board"
            aria-pressed={board}
            onClick={() => {
              hide()
              setBoard(!board)
            }}
          >
            传统看板
            <span />
          </button>
          <div className="hw-range">
            <button title={x.version} onClick={reload}>
              <I k="calendar" s={17} />
              WeKnora　{x.date}　刷新
            </button>
          </div>
        </div>
        {!board && (
          <nav className="ribbon-body">
            <div className="ribbon-group">
              <div className="ribbon-group-items">
                <button
                  className={'rb-big ai-entry' + (rail ? ' active' : '')}
                  aria-expanded={rail}
                  onClick={() => setRail(!rail)}
                >
                  <span className="rb-big-icon">
                    <img src={brand} width={24} alt="" />
                  </span>
                  智询
                </button>
                {ready ? (
                  buttons.map(([t, icon, k]) =>
                    tool(
                      t,
                      icon,
                      () => (k === 'chart' || k === 'add' ? toggle(k) : run(k, t)),
                      menu === k || (k === 'cross' && v.cross),
                    ),
                  )
                ) : tab > 0 && tab < 4 ? (
                  <>
                    {tool('AI 总结', 'report', () => goto(tab, '总结' + tabs[tab]))}
                    {cards(tab).map((id) =>
                      tool('AI ' + fields[id].title, 'spark', () => drive({ id, op: 'read' }), active === id),
                    )}
                    {target &&
                      fields[target].modes.map((op) =>
                        tool(
                          labels[op],
                          op === 'table' ? 'table' : op === 'bar' ? 'chart' : 'heat',
                          () => drive({ id: target, op }),
                          getView(target).mode === op,
                        ),
                      )}
                    {target && tool('恢复默认', 'restore', () => drive({ id: target, op: 'reset' }))}
                  </>
                ) : (
                  ['AI 总结', 'AI 结构分析', 'AI 人员盘点', 'AI 能力分析', 'AI 工时对比'].map((t, i) =>
                    tool(t, ['report', 'tree', 'user', 'sparkle', 'compare'][i], () =>
                      i === 0 ? goto(0, t) : drive({ id: i === 4 ? 'compare' : cards(i)[0], op: 'read' }, t),
                    ),
                  )
                )}
              </div>
            </div>
          </nav>
        )}
      </header>
      <div className="hr-stage">
        {!board && rail && (
          <aside className="ai-panel hr-rail">
            <div className="ai-panel-header">
              <div className="ai-panel-title">
                <img src={brand} width={20} alt="" />
                智询
              </div>
              <div className="ai-panel-header-actions">
                <button
                  className="ai-header-btn"
                  aria-label="新建对话"
                  onClick={() => {
                    edit('')
                    hide()
                  }}
                >
                  <I k="newChat" />
                </button>
                <button className="ai-header-btn" aria-label="收起智询" onClick={() => setRail(false)}>
                  <I k="closePane" />
                </button>
              </div>
            </div>
            <div className="hr-chat">
              {question ? (
                <div className="hw-chat" role="log">
                  <p>{question}</p>
                  <b>
                    <img src={brand} width={23} alt="" />
                    智询{model ? ' · 模型理解' : ''}
                    {active ? ' · ' + fields[active].title : ''}
                  </b>
                  <strong>{title}</strong>
                  <p>{busy ? null : (answer?.[1] ?? info[1])}</p>
                  <h4>继续追问</h4>
                </div>
              ) : (
                <h3 className="hw-empty">让 AI 帮你分析{tab === 0 || tab === 5 ? '组织画像' : tabs[tab]}</h3>
              )}
              <div className="hw-suggestions">
                {ready
                  ? actions.map(([q, k]) => (
                      <button key={q} onClick={() => run(k, q)}>
                        {q}
                      </button>
                    ))
                  : questions[focus]
                      .filter((q) => !active || parse(q)?.id !== active || parse(q)?.op === 'read')
                      .map((q) => (
                        <button key={q} onClick={() => ask(q)}>
                          {q}
                        </button>
                      ))}
                {active && !busy && (
                  <>
                    {fields[active].modes
                      .filter((op) => op !== getView(active).mode)
                      .map((op) => (
                        <button key={op} onClick={() => drive({ id: active, op })}>
                          换成{labels[op]}
                        </button>
                      ))}
                    {legal(active, 'sort') && !getView(active).sorted && (
                      <button onClick={() => drive({ id: active, op: 'sort' })}>
                        按{active === 'compare' ? '工时' : '人数'}降序
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
            <form
              className="ai-input-box"
              onSubmit={(e) => {
                e.preventDefault()
                ask()
              }}
            >
              <textarea
                aria-label="输入画像问题"
                placeholder={'询问' + (target ? fields[target].title : tabs[tab]) + '相关问题'}
                rows={2}
                maxLength={240}
                value={draft}
                onChange={(e) => edit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    ask()
                  }
                }}
              />
              <div className="ai-input-footer">
                <I k="org" s={16} />
                <span>{current}</span>
                <button type="submit" className="ai-send-btn" aria-label="提问" disabled={!draft.trim()}>
                  <I k="send" />
                </button>
              </div>
            </form>
          </aside>
        )}
        <main ref={main} className="hr-content" aria-label="组织画像">
          <div className="hw-top">
            <div className="hw-org">
              <button onClick={() => toggle('org')} aria-label="选择组织">
                <I k="org" />
                <span>{current}</span>
                <I k="arrow" />
              </button>
            </div>
            <nav className="hw-tabs">
              {tabs.map((t, i) => (
                <button key={i} aria-pressed={i === tab} onClick={() => goto(i)}>
                  {t}
                </button>
              ))}
            </nav>
            {!board && ready && (
              <div className="hw-topics">
                <button onClick={() => run('reset')}>恢复默认</button>
                <button onClick={() => toggle('topics')}>
                  <I k="stack" />
                  我的专题
                </button>
              </div>
            )}
            {menu && (
              <div className="wk-pop" data-place={menu}>
                <button className="wk-close" onClick={() => popup('')} aria-label="关闭">
                  <I k="x" />
                </button>
                {menu === 'org' ? (
                  <>
                    <b>选择组织</b>
                    <button onClick={() => go([])}>集团整体</button>
                    {x.units.map((u, i) => (
                      <button key={i} aria-pressed={i === a} onClick={() => go([i])}>
                        {u.label}　{u.count} 人
                      </button>
                    ))}
                    {a !== undefined && (
                      <>
                        <b>{x.units[a].label} · 统计部门</b>
                        {x.depts.map((d, i) => (
                          <button key={i} disabled={!d.label} aria-pressed={b === i} onClick={() => go([a, i])}>
                            {d.label ?? '未登记'}　{d.count} 人
                          </button>
                        ))}
                      </>
                    )}
                  </>
                ) : menu === 'topics' ? (
                  <>
                    <b>我的专题</b>
                    {topics.length === 0
                      ? '当前组织暂无专题'
                      : topics.map((t, i) => (
                          <button className="hw-topic" key={i} onClick={() => run('open', label(t), t)}>
                            {label(t)}
                          </button>
                        ))}
                  </>
                ) : menu === 'chart' ? (
                  <>
                    <b>切换图表</b>
                    <button onClick={() => run('heat')}>按星期展示热力图</button>
                    <button onClick={() => run('line')}>切回折线图</button>
                  </>
                ) : (
                  <>
                    <b>添加分析</b>
                    <button onClick={() => run('end')}>每日平均下班时间</button>
                    <button onClick={() => run('start')}>每日平均上班时间</button>
                  </>
                )}
              </div>
            )}
          </div>
          {msg && (
            <div className="hw-toast" role="status">
              {msg}
              <button onClick={() => notify('')}>
                <I k="x" />
              </button>
            </div>
          )}
          <div className="hw-body">
            {!board && tab !== 5 && header(tab)}
            {tab === 0 ? (
              <>
                <div className="wk-grid">
                  {[1, 2, 3, 4].map((i) => (
                    <section key={i}>
                      <header>
                        <button onClick={() => goto(i)}>
                          <I k={['', 'tree', 'user', 'sparkle', 'clock'][i]} />
                          <h3>{tabs[i]}</h3> ›
                        </button>
                        {!board && (
                          <button
                            className="hw-read"
                            onClick={() =>
                              drive({ id: cards(i)[0], op: 'read' }, '解读' + fields[cards(i)[0]].title)
                            }
                          >
                            <I k="ai" />
                            AI 解读
                          </button>
                        )}
                      </header>
                      {i === 1 ? (
                        <Rows title="学历分布" values={x.education} />
                      ) : i === 2 ? (
                        <Rows title="人员状态" values={x.status} />
                      ) : i === 3 ? (
                        <Rows title="登记与测评人数" values={{ 资格登记: x.qualified, '360 测评': x.reviews }} />
                      ) : (
                        plot('hours')
                      )}
                    </section>
                  ))}
                </div>
                {comparison}
              </>
            ) : tab === 5 ? (
              [1, 2, 3, 4].map((i) => (
                <div key={i} className="hw-body">
                  <h3>{tabs[i]}</h3>
                  {!board && header(i)}
                  {i === 4 ? (
                    hours
                  ) : (
                    <>
                      {metrics(i)}
                      {details(i)}
                    </>
                  )}
                </div>
              ))
            ) : ready ? (
              hours
            ) : (
              <>
                {metrics(tab)}
                {details(tab)}
                {comparison}
              </>
            )}
          </div>
        </main>
      </div>
    </section>
  )
}
