// Fictional daytime records. Department entries are daily aggregates, with n usable punches.
// Month, snapshot and coverage follow the available December reporting window.
const records = [
  [7, 21, 521, 1078, 7.91, 515, 1074, 7.8],
  [8, 22, 517, 1091, 8.14, 520, 1092, 8.1],
  [9, 21, 513, 1102, 8.35, 510, 1108, 8.5],
  [10, 22, 521, 1086, 8.02, 519, 1096, 8.2],
  [11, 22, 524, 1071, 7.76, 523, 1065, 7.4],
  [14, 21, 519, 1088, 8.17, 516, 1080, 8.0],
  [15, 22, 515, 1112, 8.58, 508, 1122, 8.9],
  [16, 20, 516, 1096, 8.24, null, null, null],
  [17, 22, 521, 1084, 8.05, 520, 1085, 8.1],
  [18, 21, 523, 1079, 7.93, 524, 1078, 7.9],
  [19, 21, 518, 1089, 8.16, 516, 1089, 8.2],
] as const
type Reading = { n: number; start: number; end: number; hours: number }
export function daily(emp: boolean) {
  return records.map(([day, n, start, end, hours, a, b, c]) => {
    const date = '12/' + day
    if (!emp) return { date, n, start, end, hours }
    if (a === null || b === null || c === null) return { date, n: 0, start: null, end: null, hours: null }
    return { date, n: 1, start: a, end: b, hours: c }
  })
}
export function clock(minutes: number) {
  const t = Math.floor(minutes)
  return [Math.floor(t / 60), t % 60].map((v) => String(v).padStart(2, '0')).join(':')
}
export function stats(rows: (Reading | { n: number; start: null; end: null; hours: null })[]) {
  const valid = rows.filter(
    (r): r is Reading => r.n > 0 && r.start !== null && r.end !== null && r.hours !== null,
  )
  const n = valid.reduce((sum, r) => sum + r.n, 0)
  if (!n) return null
  const avg = (key: 'start' | 'end' | 'hours') => valid.reduce((sum, r) => sum + r[key] * r.n, 0) / n
  return { n, start: clock(avg('start')), end: clock(avg('end')), hours: avg('hours').toFixed(2) }
}
export function hoursSummary(emp: boolean, trend = false): [string, string] {
  const rows = daily(emp)
  const avg = stats(rows)
  const valid = rows.filter((r) => r.start !== null).filter((r) => r.n > 0)
  if (!avg || !valid.length) return ['暂无有效打卡记录', '当前日期范围无法比较上下班时间。']
  const peak = valid.reduce((a, b) => (a.end >= b.end ? a : b))
  const earliest = valid.reduce((a, b) => (a.start <= b.start ? a : b))
  const last = valid[valid.length - 1]
  const scope = emp ? '' : '平均'
  if (trend)
    return [
      peak.date + ' ' + scope + '下班时间最晚，为 ' + clock(peak.end),
      earliest.date +
        ' ' +
        scope +
        '上班最早，为 ' +
        clock(earliest.start) +
        '。' +
        last.date +
        ' ' +
        scope +
        '下班时间为 ' +
        clock(last.end) +
        '，比最晚一天早 ' +
        (peak.end - last.end) +
        ' 分钟。',
    ]
  const longest = valid.reduce((a, b) => (a.hours >= b.hours ? a : b))
  const diff = (longest.hours - Number(avg.hours)).toFixed(2)
  const peakLabel = longest.date === peak.date ? '当日' : peak.date
  return [
    longest.date +
      ' ' +
      (emp ? '在岗' : '人均在岗') +
      longest.hours.toFixed(2) +
      ' 小时，比日均多 ' +
      diff +
      ' 小时',
    peakLabel +
      scope +
      '下班时间为 ' +
      clock(peak.end) +
      '，是这段时间最晚的一天。平均上班 ' +
      avg.start +
      '，平均下班 ' +
      avg.end +
      '。' +
      (emp ? '12/16 缺卡，未计入均值。' : '共计 ' + avg.n + ' 条有效记录。'),
  ]
}
// Complete week 12/7–13 only. Each group includes ten employees with all scheduled records.
export const week = {
  period: '12/7 – 12/13',
  personal: records.slice(0, 5).reduce((s, r) => s + Number(r[7]), 0),
  validPerGroup: 10,
  delivery: 40.6,
  operations: 39.4,
}
export const deptWeek = (week.delivery + week.operations) / 2
