import { clock, daily, stats, week, deptWeek } from './attendance.ts'
import { staff } from './model.ts'

// Keep daily weighted values separate from the complete week cohort.
const valid = daily(false).filter(
  (row) => row.n > 0 && row.hours !== null && row.start !== null && row.end !== null,
)
export const days = valid.map((row) => ({
  ...row,
  hours: Number(row.hours),
  start: Number(row.start),
  end: Number(row.end),
}))
export type Day = (typeof days)[number]
const mean = stats(days)!
const peak = days.reduce((a, b) => (a.hours >= b.hours ? a : b))
const earliest = days.reduce((a, b) => (a.start <= b.start ? a : b))
const latest = days.reduce((a, b) => (a.end >= b.end ? a : b))
const firstOut = days.reduce((a, b) => (a.end <= b.end ? a : b))
export const dateLabel = (d: Day) => '12 月 ' + d.date.split('/')[1] + ' 日'
const groups = staff.map(([name, count], i) => ({
  name,
  staff: count,
  valid: week.validPerGroup,
  hours: i === 0 ? week.delivery : week.operations,
}))
const count = groups.reduce((n, g) => n + g.staff, 0)
const covered = groups.reduce((n, g) => n + g.valid, 0)
const friday = days.find((d) => d.date === '12/18')!
export const report = {
  mean,
  peak,
  earliest,
  latest,
  firstOut,
  groups,
  count,
  covered,
  deptWeek,
  friday,
  gap: (groups[0].hours - groups[1].hours).toFixed(1),
  headGap: groups[1].staff - groups[0].staff,
  peakMinutes: Math.round((peak.hours - Number(mean.hours)) * 60),
  endSpan: latest.end - friday.end,
  lateBy: latest.end - toMin(mean.end),
}
export function toMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const heatRows = [7, 14].map((first) =>
  Array.from({ length: 6 }, (_, i) => days.find((d) => d.date === '12/' + (first + i)) ?? null),
)
export function compareDay(weekday: 2 | 3) {
  const [a, b] = heatRows.map((row) => row[weekday - 1]!)
  return {
    a,
    b,
    minutes: Math.round((b.hours - a.hours) * 60),
    startDelta: b.start - a.start,
    endDelta: b.end - a.end,
  }
}
export const diff = (n: number, time = false) =>
  n === 0 ? '持平' : (time ? (n < 0 ? '早 ' : '晚 ') : n < 0 ? '少约 ' : '多约 ') + Math.abs(n) + ' 分钟'
export const suggestions = {
  default: [
    '哪一天的工时最长？',
    '部门上下班时间有什么变化？',
    '两组人均周工时相差多少？',
    '把每日工时按星期排列',
  ],
  peak: ['把每日工时换成热力图', '对比这两天的打卡明细', '哪天下班最早？'],
  heat: ['再加一张下班时间趋势图', '比较两个周三的工时', '切回折线图'],
  end: ['结合两个组的人数比较工时', '再看上班时间趋势', '查看当天的有效记录'],
  cross: ['把这次对比保存为专题', '查看两组的统计口径', '回到每日工时'],
  reset: ['重新打开刚才的专题', '查看每日工时明细', '哪一天的工时最长？'],
  weekly: ['结合人员配置比较两组工时', '查看两组的统计口径', '回到每日工时'],
}
export type Action =
  | 'peak'
  | 'wed'
  | 'heat'
  | 'line'
  | 'end'
  | 'start'
  | 'both'
  | 'weekly'
  | 'cross'
  | 'reset'
  | 'save'
  | 'saveReset'
  | 'open'
  | 'log'
  | 'scope'
  | 'earliest'
  | 'summary'
  | 'removeEnd'
  | 'removeStart'
  | 'endRead'
const requests: [RegExp, Action][] = [
  [/(?:保存|存为|收藏).*?(?:还原|恢复|回到默认)/, 'saveReset'],
  [/(?:重新|打开|重开|查看|上次).*专题/, 'open'],
  [/(?:保存|存为|收藏)/, 'save'],
  [/恢复默认|还原|回到每日|回到默认/, 'reset'],
  [/口径|统计范围|计入.*人/, 'scope'],
  [/交叉分析|人员配置|人数.*工时|工时.*人数|人手|缺人/, 'cross'],
  [/明细|有效记录|打卡记录/, 'log'],
  [/下班.*最早|最早.*下班/, 'earliest'],
  [/上班.*下班|上下班|作息/, 'both'],
  [/下班|晚走/, 'end'],
  [/上班/, 'start'],
  [/热力|热图|星期排列|按星期|按周几/, 'heat'],
  [/折线|线图/, 'line'],
  [/周三|星期三/, 'wed'],
  [/最长|最高|峰值|周二|星期二|解读/, 'peak'],
  [/两组|两个组|周工时|组间|交付组|运行组/, 'weekly'],
  [/总结|工时|工作时长/, 'summary'],
]
export function intent(text: string): Action | undefined {
  const q = text.replace(/\s/g, '')
  if (/不要|取消保存|不保存|删除|薪酬|工资|绩效|上个月|去年|近八周/.test(q)) return
  return requests.find(([r]) => r.test(q))?.[1]
}
type CardModes = { hours?: 'table'; start?: 'table'; end?: 'table'; compare?: 'bar' | 'table'; sorted?: boolean }
export type Layout = {
  cards?: CardModes
  chart: 'line' | 'heat'
  end: boolean
  start: boolean
  cross: boolean
  detail: 'peak' | 'wed' | 'weekly' | 'endRead' | 'none'
}
export const initial: Layout = { chart: 'line', end: false, start: false, cross: false, detail: 'none' }
export function change(prev: Layout, action: Action): Layout {
  const base: Layout = { ...prev, cross: false, detail: 'none' }
  switch (action) {
    case 'peak':
    case 'wed':
    case 'weekly':
      return { ...base, detail: action }
    case 'endRead':
      return { ...base, end: true, detail: action }
    case 'heat':
    case 'line':
      return { ...base, chart: action }
    case 'end':
    case 'earliest':
      return { ...base, end: true }
    case 'start':
      return { ...base, start: true }
    case 'both':
      return { ...base, start: true, end: true }
    case 'removeEnd':
      return { ...base, end: false }
    case 'removeStart':
      return { ...base, start: false }
    case 'cross':
      return { ...base, cross: true }
    case 'summary':
      return base
    case 'reset':
    case 'saveReset':
      return initial
    default:
      return prev
  }
}
export const topicsKey = 'zx-hr-profile:sample:ops:20261207-19:views:v1'
type Shelf = Pick<Storage, 'getItem' | 'setItem'>
function sanitize(value: unknown): Layout | null {
  if (!value || typeof value !== 'object') return null
  const { chart, start, end, cross, detail } = value as Layout
  if (
    (chart !== 'line' && chart !== 'heat') ||
    typeof start !== 'boolean' ||
    typeof end !== 'boolean' ||
    typeof cross !== 'boolean' ||
    !['peak', 'wed', 'weekly', 'endRead', 'none'].includes(detail)
  )
    return null
  const result: Layout = { chart, end, start, cross, detail }
  const c = (value as Layout).cards
  if (c && typeof c === 'object') {
    const modes: CardModes = {}
    for (const id of ['start', 'end', 'hours'] as const) if (c[id] === 'table') modes[id] = 'table'
    if (c.compare === 'bar' || c.compare === 'table') modes.compare = c.compare
    if (c.sorted === true) modes.sorted = true
    result.cards = modes
  }
  return result
}
export function readTopics(storage: Shelf): Layout[] {
  const raw = storage.getItem(topicsKey)
  if (!raw) return []
  try {
    const data: unknown = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.map(sanitize).filter((x): x is Layout => !!x)
  } catch {
    return []
  }
}
export function topicName(v: Layout) {
  if (v.cross) return '交付组与运行组人数及工时对比'
  const detail = { peak: '周二对比', wed: '周三对比', weekly: '两组周工时', endRead: '下班解读', none: '' }[
    v.detail
  ]
  return [v.chart === 'heat' ? '工时热力图' : '工时折线图', v.start && '上班', v.end && '下班', detail]
    .filter(Boolean)
    .join(' · ')
}
export function storeTopic(storage: Shelf, view: Layout) {
  const entry = sanitize(view)
  if (!entry) throw Error('无法保存该视图')
  const items = [
    entry,
    ...readTopics(storage).filter(
      (v) => topicName(v) !== topicName(entry) || JSON.stringify(v.cards) !== JSON.stringify(entry.cards),
    ),
  ]
  storage.setItem(topicsKey, JSON.stringify(items))
  return items
}
export function answer(action: Action): [string, string, keyof typeof suggestions] {
  const { a, b, minutes } = compareDay(action === 'wed' ? 3 : 2)
  switch (action) {
    case 'peak':
    case 'wed':
      return [
        dateLabel(b) + '，' + b.hours + ' 小时',
        '当天比 ' +
          dateLabel(a) +
          ' ' +
          diff(minutes) +
          '。我把两个' +
          (action === 'wed' ? '周三' : '周二') +
          '的上下班时间也放在一起，方便你对照。',
        'peak',
      ]
    case 'heat':
      return [
        '已换成热力图',
        '两个周二排在同一列，从 ' + a.hours + ' 小时增至 ' + b.hours + ' 小时。12 月 12 日没有打卡记录。',
        'heat',
      ]
    case 'line':
      return ['已换成折线图', '已按日期展示人均工时。点选数据点可以查看当日明细。', 'default']
    case 'start':
      return [
        '已添加上班时间趋势',
        dateLabel(earliest) + '平均上班最早，为 ' + clock(earliest.start) + '。',
        'end',
      ]
    case 'both':
      return [
        '已对照上下班时间',
        '平均 ' + mean.start + ' 上班，' + mean.end + ' 下班。' + dateLabel(latest) + '平均下班最晚。',
        'end',
      ]
    case 'end':
    case 'endRead':
      return [
        '已添加下班时间趋势',
        dateLabel(latest) + '平均下班最晚，也是人均工时最长的一天。两张图里已同步标出。',
        'end',
      ]
    case 'earliest':
      return [dateLabel(firstOut) + '下班最早', '当天平均下班时间为 ' + clock(firstOut.end) + '。', 'end']
    case 'cross':
      return [
        '交付组人均多 ' + report.gap + ' 小时',
        '运行组在册多 ' +
          report.headGap +
          ' 人。两组各有 ' +
          week.validPerGroup +
          ' 人的记录覆盖完整一周，已按这 ' +
          covered +
          ' 人计算周工时。',
        'cross',
      ]
    case 'weekly':
      return [
        '交付组人均多 ' + report.gap + ' 小时',
        '完整周内，交付组人均 ' + groups[0].hours + ' 小时，运行组人均 ' + groups[1].hours + ' 小时。',
        'weekly',
      ]
    case 'scope':
      return [
        '周工时按完整人周计算',
        '只统计 12 月 7 日至 13 日排班记录完整的员工。日均工时按各日有效记录加权。',
        'weekly',
      ]
    case 'log':
      return [
        '已展开逐日明细',
        '共 ' + days.length + ' 天，' + mean.n + ' 条有效记录。工时按登记时长单独统计。',
        'default',
      ]
    case 'saveReset':
      return ['专题已保存', '工时投入已恢复默认视图。打开「我的专题」，就能查看刚才保存的对比。', 'reset']
    case 'save':
      return ['专题已保存', '打开「我的专题」可以重新查看。', 'reset']
    case 'reset':
      return ['已恢复默认画像', '已保存的专题会继续保留。', 'default']
    case 'open':
      return ['已打开专题', '已恢复保存时的分析内容。', 'weekly']
    default:
      return [
        dateLabel(peak) + '工时最长',
        '人均 ' + peak.hours + ' 小时，比日均多约 ' + report.peakMinutes + ' 分钟。',
        'default',
      ]
  }
}
