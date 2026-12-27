import type { Data } from './analysis'
import { eligibleDays, shortPersonalMonth, utilization } from './insight-workload.ts'

const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const string = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const median = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
const share = (n: number, population: number) => (100 * n) / population

export function organizationPosition(x: Data, month: string) {
  const data = (x.facts?.insightOrgBenchmarks ?? []).flatMap((row) => {
    const {
      在册人数: n,
      本科及以上: degrees,
      四十岁以下: young,
      年龄有效: ageCount,
      计划轮岗: planned,
      已轮岗: rotated,
      工时人数: workCount,
      工时: hours,
      工作日: days,
    } = row
    const level = string(row.层级)
    if (
      row.月份 !== month ||
      !number(n) ||
      n < 10 ||
      !number(degrees) ||
      !number(young) ||
      !number(ageCount) ||
      (planned != null && !number(planned)) ||
      !number(rotated) ||
      !number(workCount) ||
      !number(hours) ||
      !number(days) ||
      days <= 0 ||
      workCount < n * 0.8 ||
      !['集团', '单位', '部门'].includes(level)
    )
      return []
    return [
      {
        level,
        unit: string(row.单位),
        dept: string(row.部门),
        n,
        degrees,
        young,
        ageCount,
        planned: planned ?? undefined,
        rotated,
        workCount,
        hours,
        days,
        work: utilization(hours, days),
        edu: share(degrees, n),
        age: ageCount > 0 ? share(young, ageCount) : undefined,
        plan: planned == null ? undefined : share(planned, n),
      },
    ]
  })
  const group = data.find((row) => row.level === '集团')
  const units = data.filter((row) => row.level === '单位')
  const departments = data.filter((row) => row.level === '部门')
  const isGroup = x.path.length === 0
  const isDepartment = x.path.length === 2
  const level = isDepartment ? '部门' : '单位'
  const unit = x.units?.[x.path[0]]?.label
  const dept = x.depts?.[x.path[1]]?.label
  const peers = isDepartment ? departments : units
  const rolled = !isGroup && !isDepartment && x.rollups?.some((row) => row.index === x.path[0])
  const current =
    (isGroup ? group : peers.find((row) => row.unit === unit && (!isDepartment || row.dept === dept))) ??
    (rolled && unit ? rollupPosition(x, unit, month) : undefined)
  if (!group || !current || current.n !== x.count || peers.length < 2) return
  const ages = peers.flatMap((row) => (row.age !== undefined ? [row.age] : []))
  return {
    group,
    units,
    current,
    peers,
    level,
    work: median(peers.map((row) => row.work)),
    edu: median(peers.map((row) => row.edu)),
    age: ages.length >= 2 ? median(ages) : undefined,
    plan: peers.every(row => row.plan != null) ? median(peers.map(row => row.plan!)) : undefined,
  }
}

function rollupPosition(x: Data, unit: string, month: string) {
  const total = x.count
  const row = x.facts?.months?.find((r) => r.月份 === month)
  const plan = x.org?.[1]?.快照次日至次年末计划轮岗人数
  const rotated = x.transfers
  const ageCount = x.org?.[0]?.年龄有效人数
  if (
    !row ||
    total < 10 ||
    !number(row.人数) ||
    row.人数 < total * 0.8 ||
    !number(row.工时) ||
    !number(row.工作日) ||
    row.工作日 <= 0 ||
    (plan != null && !number(plan)) ||
    !number(rotated) ||
    !number(ageCount)
  )
    return
  const degrees = ['本科', '硕士', '博士'].reduce((n, key) => n + (x.education[key] ?? 0), 0)
  const young = (x.ages['30岁以下'] ?? 0) + (x.ages['30–39岁'] ?? 0)
  return {
    level: '单位',
    unit,
    dept: '',
    n: total,
    degrees,
    young,
    ageCount,
    planned: plan,
    rotated,
    workCount: row.人数,
    hours: row.工时,
    days: row.工作日,
    work: utilization(row.工时, row.工作日),
    edu: share(degrees, total),
    age: ageCount > 0 ? share(young, ageCount) : undefined,
    plan: plan == null ? undefined : share(plan, total),
  }
}

export function consecutiveReviews(x: Data) {
  const rows = new Map<number, Set<string>>()
  const schemes = new Map<number, Set<string>>()
  for (const item of x.facts?.annual ?? []) {
    if (!/^\d{4}$/.test(String(item.年度)) || !string(item.等级)) continue
    const year = Number(item.年度)
    const labels = schemes.get(year) ?? new Set<string>()
    labels.add(string(item.方案))
    schemes.set(year, labels)
    const grades = rows.get(year) ?? new Set<string>()
    grades.add(string(item.等级))
    rows.set(year, grades)
  }
  const years = [...rows.keys()].sort((a, b) => b - a)
  const latest = years[0]
  if (latest === undefined) return
  const run: { year: number; grade: string }[] = []
  for (let year = latest; ; year--) {
    const grades = rows.get(year)
    if (grades?.size !== 1 || schemes.get(year)?.size !== 1 ||
        !schemes.get(latest)?.has([...schemes.get(year)!][0])) break
    const grade = [...grades][0]
    if (!['良好', '优秀'].includes(grade)) break
    run.push({ year, grade })
  }
  const firstOtherGrade = run.findIndex((row) => row.grade !== '优秀')
  return {
    latest,
    latestGrades: [...rows.get(latest)!].join('、'),
    run,
    excellent: firstOtherGrade < 0 ? run.length : firstOtherGrade,
    missing: years[1] != null && latest - years[1] > 1 ? latest - 1 : undefined,
  }
}

export function employeeWorkPosition(x: Data) {
  if (shortPersonalMonth(x)) return
  const refs = new Map(
    (x.facts?.insightEmployeeBenchmarks ?? [])
      .filter(
        (row) =>
          typeof row.月份 === 'string' && number(row.部门个人中位数) && number(row.参照人数) && row.参照人数 >= 10,
      )
      .map((row) => [String(row.月份), { median: Number(row.部门个人中位数), n: Number(row.参照人数) }]),
  )
  const months = (x.facts?.months ?? [])
    .flatMap((row) => {
      const month = string(row.月份)
      if (
        !/^\d{4}-\d{2}$/.test(month) ||
        month >= x.date.slice(0, 7) ||
        !number(row.工时) ||
        row.工时 < 0 ||
        !eligibleDays(row.工作日, true)
      )
        return []
      return [
        { month, work: utilization(row.工时, row.工作日), hours: row.工时, days: row.工作日, ref: refs.get(month) },
      ]
    })
    .sort((a, b) => b.month.localeCompare(a.month))
  const latest = months[0]
  if (!latest) return
  const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5))
  let above = 0
  let aboveStandard = 0
  for (const [i, row] of months.entries()) {
    if (monthIndex(latest.month) - monthIndex(row.month) !== i) break
    if (above === i && row.ref !== undefined && row.work > row.ref.median) above++
    if (aboveStandard === i && row.work > 100) aboveStandard++
  }
  return { latest, months, above, aboveStandard }
}

type FeedbackRow = { role: string; count: number; strength: string; improvement: string }
type ScriptedReview = { project: string; role: string; hours: number; review: FeedbackRow[] }
const reviews: ScriptedReview[] = [
  {
    project: '持仓变化监测指标完善',
    role: '项目协调人',
    hours: 177.97,
    review: [
      {
        role: '上级',
        count: 3,
        strength: '能拆清项目节点和责任，便于跟进进度',
        improvement: '跨组依赖出现延迟时应提前预警',
      },
      {
        role: '下级',
        count: 5,
        strength: '分工清楚，遇到堵点时能够协调资源',
        improvement: '优先级调整后希望更早同步原因和影响',
      },
      {
        role: '同级',
        count: 4,
        strength: '协作事项能及时接住并安排对接',
        improvement: '重要变更宜尽早明确确认人和完成时间',
      },
    ],
  },
  {
    project: '盘中价差监测指标完善',
    role: '专业复核',
    hours: 167.91,
    review: [
      { role: '上级', count: 3, strength: '复核能够抓住关键规则和例外情形', improvement: '对影响交付的疑点应及时升级' },
      {
        role: '同级',
        count: 5,
        strength: '复核意见具体，便于分析人员复验',
        improvement: '建议把异常结论和后续责任人写入同一清单',
      },
    ],
  },
  {
    project: '盘中价差监测指标完善',
    role: '监测分析',
    hours: 169.25,
    review: [
      { role: '上级', count: 3, strength: '分析能说清数据口径和结果依据', improvement: '异常变化需要更早给出风险解释' },
      { role: '同级', count: 4, strength: '能协同复核样本和补充依据', improvement: '希望在取数前同步样本筛选规则' },
    ],
  },
]

export function scriptedFeedback(x: Data) {
  if (x.model === '1.3') return []
  const latest = x.facts?.months?.find((row) => row.月份 === '2026-11')
  return (
    reviews.find(
      (item) =>
        item.hours === latest?.工时 &&
        x.facts?.projects?.some((row) => row.项目 === item.project && row.分工 === item.role && row.进度 === '进行中'),
    )?.review ?? []
  )
}
