import { review360, axes } from './review360.ts'
import type { Data } from './analysis'
import { employeeWorkPosition, organizationPosition, scriptedFeedback } from './insight-profile.ts'
import { readPeerWorkload, adjacentMonths, eligibleDays, shortPersonalMonth, utilization } from './insight-workload.ts'

export type GenerationReason = 'entry' | 'question' | 'topic' | 'drill' | 'regenerate'
export const generationDelay: Record<GenerationReason, number> = {
  entry: 1300,
  question: 1650,
  topic: 1350,
  drill: 1550,
  regenerate: 1450,
}

type PlotRow = {
  label: string
  value: number
  detail?: string
  comparison?: number
  path?: number[]
}
export type InsightPlot = {
  title: string
  period: string
  unit: '%' | '次' | '次 / 百人' | '人' | '分' | '小时'
  rows: PlotRow[]
  note: string
  benchmark?: { value: number; label: string }
  comparisonLabel?: string
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const number = (v: number) => v.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
const p = (v: number) => number(v) + '%'
const period = (key: string) => key.slice(0, 4) + ' 年 ' + Number(key.slice(5)) + ' 月'

const unitLabels: Record<string, string> = {
  大连飞创信息技术有限公司: '飞创公司',
  大商所飞泰测试技术有限公司: '飞泰公司',
  大连商品交易所行政服务有限责任公司: '行政服务公司本级',
  大连期货大厦商务运营管理有限公司: '商务运营公司',
  大连期货大厦物业管理有限公司: '物业管理公司',
  北京大商所期货与期权研究中心有限公司: '研究中心',
}

export const shortUnit = (label: string) => unitLabels[label] ?? label

function completeMonths(x: Data) {
  return (x.facts?.months ?? [])
    .filter((row) => typeof row.月份 === 'string' && /^\d{4}-\d{2}$/.test(row.月份) && row.月份 < x.date.slice(0, 7))
    .slice()
    .sort((a, b) => String(a.月份).localeCompare(String(b.月份)))
}

function firstHeadquartersDepartments(x: Data) {
  const unit = x.path[0]
  if (x.path.length !== 1 || x.units?.[unit]?.label !== '集团本部') return []
  return x.depts
    .flatMap((row, index) => (row.label && row.count > 0 ? [{ label: row.label, path: [unit, index] }] : []))
    .slice(0, 3)
}

function organizationWorkPlot(
  x: Data,
  months: ReturnType<typeof completeMonths>,
  name: string,
): InsightPlot | undefined {
  const last = months.at(-1)
  if (!last || !isNumber(last.工时) || last.工时 < 0 || !isNumber(last.工作日) || last.工作日 <= 0) return
  const latest = String(last.月份)
  const current = utilization(last.工时, last.工作日)
  const internal = !x.tags?.length ? organizationPosition(x, latest) : undefined
  if (!internal) {
    const rows = months.slice(-3).flatMap((row) =>
      isNumber(row.工时) && row.工时 >= 0 && isNumber(row.工作日) && row.工作日 > 0
        ? [
            {
              label: period(String(row.月份)),
              value: utilization(row.工时, row.工作日),
              detail: number(row.工作日) + ' 有效工作日',
            },
          ]
        : [],
    )
    if (!rows.length) return
    return {
      title: '最近完整月折算工时饱和度',
      period: '按每个有效工作日 7 小时折算',
      unit: '%',
      rows,
      note: period(latest) + '折算工时饱和度为 ' + p(current) + '。当前范围只做自身历月对照。',
    }
  }
  if (!x.path.length) {
    const rows = internal.units
      .map((unit) => {
        const index = x.units.findIndex((item) => item.label === unit.unit)
        return {
          label: shortUnit(unit.unit),
          value: unit.work,
          detail: unit.workCount + ' 人有工时记录',
          path: index >= 0 ? [index] : undefined,
        }
      })
      .sort((a, b) => b.value - a.value)
    const first = rows[0]
    const lastUnit = rows.at(-1)
    if (!first || !lastUnit) return
    const span = Math.abs(Number(first.value.toFixed(1)) - Number(lastUnit.value.toFixed(1)))
    return {
      title: '集团各单位的工时饱和度对照',
      period: period(latest) + ' · 集团加权值 ' + p(current),
      unit: '%',
      rows,
      benchmark: { value: internal.work, label: '单位中位数' },
      note:
        first.label +
        '为 ' +
        p(first.value) +
        '，' +
        lastUnit.label +
        '为 ' +
        p(lastUnit.value) +
        '。最高和最低相差 ' +
        number(span) +
        ' 个百分点。可下钻到单位核对其部门分布。',
    }
  }
  const selected = firstHeadquartersDepartments(x)
  if (selected.length) {
    const rows = selected.flatMap((item) => {
      const row = organizationPosition({ ...x, path: item.path, count: x.depts[item.path[1]].count }, latest)
      return row
        ? [
            {
              label: item.label,
              value: row.current.work,
              detail: row.current.workCount + ' 人有工时记录',
              path: item.path,
              median: row.work,
            },
          ]
        : []
    })
    const first = rows[0]
    if (first)
      return {
        title: '本部三个部门的工时饱和度',
        period: period(latest) + ' · 单位加权值 ' + p(current),
        unit: '%',
        rows,
        benchmark: { value: first.median, label: '集团内部门中位数' },
        note:
          '比较' +
          rows.map((row) => row.label + ' ' + p(row.value)).join('、') +
          '。点击部门下钻，可看具体投入与需关注事项。',
      }
  }
  return {
    title: name + '的工时饱和度对照',
    period: period(latest) + ' · 同口径有效工时',
    unit: '%',
    rows: [
      { label: name, value: current },
      { label: '集团整体', value: internal.group.work },
    ],
    benchmark: { value: internal.work, label: '集团内' + internal.level + '中位数' },
    note:
      name +
      '为 ' +
      p(current) +
      '，集团整体为 ' +
      p(internal.group.work) +
      '。比较线为集团内' +
      internal.level +
      '中位数 ' +
      p(internal.work) +
      '。',
  }
}

function workChangePlot(months: ReturnType<typeof completeMonths>): InsightPlot | undefined {
  const valid = months
    .filter((row) => isNumber(row.工时) && row.工时 >= 0 && isNumber(row.工作日) && row.工作日 > 0)
    .slice(-2)
  if (valid.length !== 2) return
  const [before, after] = valid
  if (!adjacentMonths(String(before.月份),String(after.月份))) return
  const previousDays = Number(before.工作日)
  const days = Number(after.工作日)
  const previousHours = Number(before.工时)
  const hours = Number(after.工时)
  const previousAverage = previousHours / previousDays
  const average = hours / days
  const calendar = (days - previousDays) * previousAverage
  const intensity = (average - previousAverage) * days
  const difference = hours - previousHours
  const label = period(String(before.月份)) + ' → ' + period(String(after.月份))
  const note =
    '累计工作日从 ' +
    number(previousDays) +
    ' 变为 ' +
    number(days) +
    '，日均有效工时从 ' +
    number(previousAverage) +
    ' 变为 ' +
    number(average) +
    ' 小时。'
  if (difference > 0 && calendar >= 0 && intensity >= 0) {
    return {
      title: '总工时增量由什么带来',
      period: label,
      unit: '小时',
      rows: [
        { label: '累计工作日变化的贡献', value: calendar, detail: '按上期日均有效工时折算' },
        { label: '日均有效工时变化的贡献', value: intensity, detail: '按本期累计工作日折算' },
      ],
      note:
        note +
        '总工时增加 ' +
        number(difference) +
        ' 小时，其中约 ' +
        number((100 * calendar) / difference) +
        '% 对应累计工作日变化。总量增长不能说明人手不足，调整编制还需同一岗位持续承压的证据。',
    }
  }
  return {
    title: '有效工时与工作日同月比较',
    period: label,
    unit: '小时',
    rows: [before, after].map((row) => ({
      label: period(String(row.月份)),
      value: Number(row.工时),
      detail: number(Number(row.工作日)) + ' 有效工作日',
    })),
    note: note + '总工时' + (difference >= 0 ? '增加 ' : '减少 ') + number(Math.abs(difference)) + ' 小时。',
  }
}

function employeeWorkPlot(x: Data): InsightPlot | undefined {
  const work = employeeWorkPosition(x)
  if (!work) return
  const rows = work.months
    .slice(0, 6)
    .reverse()
    .map((row) => ({
      label: period(row.month),
      value: row.work,
      comparison: row.ref?.median,
      detail: row.days + ' 个有效工作日',
    }))
  const { latest } = work
  const note =
    period(latest.month) +
    '个人饱和度为 ' +
    p(latest.work) +
    (latest.ref ? '，同部门其他员工中位数为 ' + p(latest.ref.median) + '。' : '，同部门参照暂不可用。') +
    (work.above >= 2 ? '已连续 ' + work.above + ' 个月高于同部门中位数。' : '')
  return {
    title: '个人投入与同部门中位数',
    period: '最近完整月 · 按有效工作日折算',
    rows,
    unit: '%',
    comparisonLabel: '同部门其他员工中位数',
    note,
  }
}

function travelPlot(x: Data, months: ReturnType<typeof completeMonths>): InsightPlot | undefined {
  const latest = months.at(-1)
  if (!latest || !isNumber(latest.出差次数)) return
  const key = String(latest.月份)
  const peers = !x.path.slice(1).length && !x.tags?.length ? readPeerWorkload(x, key, 0) : undefined
  const frequent = peers?.frequent ?? []
  if (frequent.length) {
    const volume = peers?.tripVolume[0]
    return {
      title: '出差较频繁部门 · 每百人次数',
      period: period(key) + ' · 每百名有出差字段人员',
      unit: '次 / 百人',
      rows: frequent.map((row) => ({
        label: row.department,
        value: row.rate,
        detail: shortUnit(row.unit) + ' · ' + row.trips + ' 次 / ' + row.travelCount + ' 人',
      })),
      benchmark: peers?.travelRate === undefined ? undefined : { value: peers.travelRate, label: '当前范围频次' },
      note:
        (volume ? volume.department + '出差 ' + volume.trips + ' 次，在可比部门里次数最多。' : '') +
        '按出差频次看，' +
        frequent[0].department +
        '为每百人 ' +
        number(frequent[0].rate) +
        ' 次。结合出差日期核对本岗覆盖和备份。',
    }
  }
  const rows = months
    .slice(-3)
    .flatMap((row) =>
      isNumber(row.出差次数) && row.出差次数 >= 0 ? [{ label: period(String(row.月份)), value: row.出差次数 }] : [],
    )
  return rows.length
    ? {
        title: '当前范围月度出差次数',
        period: '最近有记录的完整月',
        rows,
        unit: '次',
        note: period(key) + '登记 ' + latest.出差次数 + ' 次。相同员工可有多次出差。',
      }
    : undefined
}

function rotationPlot(x: Data): InsightPlot | undefined {
  const row = x.org?.[1]
  if (!row) return
  const totals = [
    ['年内已轮岗', row.年内已轮岗人数],
    ['至 2027 年底计划轮岗', row.快照次日至次年末计划轮岗人数],
    ['未来三年预计退休', row.未来三年预计退休人数],
    ['两份计划名单重合', row.轮岗与预计退休交集],
  ] as const
  const rows = totals.flatMap(([label, value]) => (isNumber(value) && value >= 0 ? [{ label, value }] : []))
  return rows.length
    ? {
        title: '轮岗与退休安排',
        period: '在册数据截至 ' + x.date,
        unit: '人',
        rows,
        note:
          rows.map((item) => item.label + ' ' + item.value + ' 人').join('，') +
          (Number(row.轮岗与预计退休交集)>0?'。两份名单有重合，只有离岗时间冲突且职责无人承担时，才需要提前调配。':'。计划人数不能直接相加推算岗位缺口。'),
      }
    : undefined
}

function reviewPlot(x: Data, complete: boolean): InsightPlot | undefined {
  const review=complete?review360(x):undefined
  if(review)return {title:'360评价 · 六项表现',period:review.source,unit:'分',
    rows:axes.map((label,i)=>({label,value:review.scores[i],detail:review.records[i][2]})),note:review.summary.replaceAll('*','')}
  const feedback = complete ? scriptedFeedback(x) : []
  if (feedback.length)
    return {
      title: '本轮分角色反馈覆盖',
      period: '预设反馈 · 按角色汇总',
      unit: '人',
      rows: feedback.map((row) => ({ label: row.role, value: row.count, detail: row.strength })),
      note:
        feedback
          .slice(0, 2)
          .map((row) => row.role + ' ' + row.count + ' 人肯定' + row.strength)
          .join('；') +
        '。' +
        feedback[0].role +
        '建议' +
        feedback[0].improvement +
        '。',
    }
  const registered = x.person?.能力素质?.测评指标
  if (!Array.isArray(registered)) return
  const newest = registered.find((row) => typeof row.起始 === 'string')?.起始
  if (!newest) return
  const rows = registered
    .filter((row) => row.起始 === newest)
    .slice(0, 4)
    .flatMap((row) =>
      row.指标 && isNumber(row.均分) && row.均分 >= 0 ? [{ label: String(row.指标), value: row.均分 }] : [],
    )
  return rows.length
    ? {
        title: '最近登记的 360 分项',
        period: String(newest),
        unit: '分',
        rows,
        note:
          '最近一期记录包括' +
          rows.map((row) => row.label + ' ' + number(row.value) + ' 分').join('、') +
          '。各分项可在同一批次的测评记录中核对。',
      }
    : undefined
}

export function generateInsightPlot(x: Data, name: string, topic: string, complete: boolean, question = '') {
  const months = completeMonths(x).filter(row=>!x.person||eligibleDays(row.工作日,true))
  switch (topic) {
    case '工作投入':
      if (shortPersonalMonth(x)) return
      if (/工时为什么变化|工时.{0,5}增量|下钻分析.*有效工时/.test(question)) {
        const change = workChangePlot(months)
        if (change) return change
      }
      return x.person ? employeeWorkPlot(x) : organizationWorkPlot(x, months, name)
    case '出差与调配':
      return x.person ? undefined : travelPlot(x, months)
    case '接续与备份':
      return x.person ? undefined : rotationPlot(x)
    case '考核与 360':
      return x.person ? reviewPlot(x, complete) : undefined
    default:
      return undefined
  }
}
