import type { Data } from './analysis'
import { dimensionInsight, staffEvidence } from './dimension-insights.ts'
import { canComplete } from './insight-page.ts'
import { employeeWorkPosition, organizationPosition, scriptedFeedback } from './insight-profile.ts'
import { readNamedWorkload } from './insight-workload.ts'

export type CrossFinding = { title: string; text: string; dimensions: number[] }
export type CrossInsight = {
  summary: string
  groups: { name: string; icon: string; attention?: boolean; findings: CrossFinding[] }[]
}

const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const format = (v: number) => v.toLocaleString('zh-CN', { maximumFractionDigits: 1 })
const percent = (v: number) => v.toFixed(1) + '%'
const difference = (value: number, reference: number) => Number((Number(value.toFixed(1)) - Number(reference.toFixed(1))).toFixed(1))
const finding = (title: string, text: string, ...dimensions: number[]): CrossFinding => ({ title, text, dimensions })

function against(value: number, reference: number, label: string) {
  const gap = difference(value, reference)
  return percent(value) + '，' + label + '为 ' + percent(reference) + '，' +
    (gap ? (gap > 0 ? '高 ' : '低 ') + format(Math.abs(gap)) + ' 个百分点。' : '两者基本一致。')
}

function departments(x: Data): CrossInsight | undefined {
  if (x.path.length !== 2 || x.units[x.path[0]]?.label !== '集团本部') return
  const months = (x.facts?.months ?? []).filter(row =>
    typeof row.月份 === 'string' && /^\d{4}-\d{2}$/.test(row.月份) && row.月份 < x.date.slice(0,7),
  ).sort((a,b) => String(b.月份).localeCompare(String(a.月份)))
  const [latest, previous] = months
  const time = latest && String(latest.月份)
  const benchmark = time && organizationPosition(x,time)
  if (!benchmark || !latest) return
  const { current, group, work } = benchmark
  const named = readNamedWorkload(x, time, current.work)
  const staffing = x.org?.[1]
  const intersections = staffing?.轮岗与预计退休交集
  const groupPlanGap = current.plan == null || group.plan == null ? undefined : difference(current.plan, group.plan)
  const learning = dimensionInsight(x, 3)

  let change = '本期记录 ' + format(current.hours) + ' 小时，有效工作日合计 ' + format(current.days) + ' 天。'
  if (previous && numeric(previous.工时) && previous.工时 > 0 && numeric(previous.工作日) && previous.工作日 > 0) {
    const shift = (current.hours / previous.工时 - 1) * 100
    const priorAvg = previous.工时 / previous.工作日
    const todayAvg = current.hours / current.days
    const trend = Number(shift.toFixed(1))
    change = '相较 ' + previous.月份 + '，总工时' + (trend ? (trend > 0 ? '增加 ' : '减少 ') + percent(Math.abs(trend)) : '基本持平') +
      '，累计工作日由 ' + format(previous.工作日) + ' 天变为 ' + format(current.days) +
      ' 天，日均工时由 ' + priorAvg.toFixed(2) + ' 小时变为 ' + todayAvg.toFixed(2) + ' 小时。'
  }
  const rotation = current.plan == null || group.plan == null ? '年内已轮岗 ' + current.rotated + ' 人，未来轮岗计划未登记。' : '年内已轮岗 ' + current.rotated + ' 人，至次年末计划轮岗 ' + current.planned +
    ' 人，占在册 ' + against(current.plan,group.plan,'集团整体') +
    (numeric(intersections) && intersections > 0 ? '其中 ' + intersections + ' 人同时列入预计退休名单。' : '')
  const active = numeric(x.status?.在岗) ? '，当日在岗 ' + x.status.在岗 + ' 人' : ''
  const age = current.age !== undefined && group.age !== undefined
    ? '40 岁以下人员占比 ' + against(current.age, group.age, '集团整体') : ''
  const exposure = numeric(latest.出差次数) ? time + ' 出差 ' + latest.出差次数 + ' 次。' : ''
  const handover = numeric(intersections) && intersections > 0
  const summary = handover
    ? '优先确认轮岗与退休名单重合人员的接手安排，再结合队伍结构、项目实践和近期工时核对岗位覆盖。'
    : groupPlanGap != null && groupPlanGap >= 5
      ? '计划轮岗比例高于集团整体。优先确认关键岗位备份和交接时间，再核对同期工作安排。'
      : named.length
        ? '部门总量与同层中位数的差异之外，个别员工投入偏高。优先核对任务集中度和备份。'
        : '结合集团内部对照判断队伍所处位置，并用工作日、项目参与和轮岗进度核对下一阶段安排。'
  const staffingRisk = handover
    ? '轮岗和退休名单重合 ' + intersections + ' 人，按人逐一落实接手人、走查资料与截止日期。'
    : current.planned != null && current.planned > 0
      ? '结合 ' + current.planned + ' 人的计划轮岗名单，明确交接人，并用工作组及项目分工核对关键任务覆盖。'
      : '以工作组和项目分工核对关键岗位备份，确认已有人员和后续任务的衔接。'
  const loadRisk = named.length
    ? named.map(r => r.name + '（' + percent(r.ratio) + '）').join('、') +
      '均高出本部门折算饱和度 ' + percent(current.work) + ' 至少 8 个百分点。结合排班、项目和出差核对任务集中情况。'
    : '按最近两个完整月复盘任务安排及排班变化。' + exposure + '结合现场任务核实覆盖和备份。'
  return { summary, groups: [
    { name: '整体情况', icon: 'org', findings: [
      finding('队伍构成在集团中的位置',
        '部门在册 ' + current.n + ' 人' + active + '。本科及以上占比 ' + against(current.edu, group.edu, '集团整体') + age, 1),
      finding('培训参与与项目实践', learning.analysis + ' ' + learning.advice, 3),
    ] },
    { name: '近期变化', icon: 'restore', findings: [
      finding('轮岗执行与后续安排', rotation, 2),
      finding('部门运行与工时变化', time + ' 折算饱和度 ' + against(current.work, work, '集团内部门中位数') + change, 4),
    ] },
    { name: '需关注', icon: 'pin', attention: true, findings: [
      finding(handover ? '优先落实重合人员的交接' : '按岗位和项目核对备份', staffingRisk, 1, 2, 3),
      finding(named.length ? '核对投入偏高人员的任务安排' : '结合任务和排班复核工作投入', loadRisk, 4),
    ] },
  ] }
}

function employee(x: Data): CrossInsight | undefined {
  const feedback = scriptedFeedback(x)
  if (!feedback.length && x.model !== '1.3') return
  const { assignment, annualLine, annual } = staffEvidence(x)
  const position = dimensionInsight(x, 1)
  const experience = dimensionInsight(x, 2)
  const work = employeeWorkPosition(x)
  const latest = work?.latest
  const strongest = feedback[0]
  const comparisons = work && latest
    ? latest.month + ' 个人折算工时饱和度 ' + (latest.ref
      ? against(latest.work, latest.ref.median, '同部门其他员工中位数')
      : percent(latest.work) + '。当前月份的部门可比样本不足。') +
      (work.above >= 2 ? '连续 ' + work.above + ' 个完整月高于该部门参照。' : '')
    : '本期工时记录不足以建立完整月比较。'
  if (x.model === '1.3') {
    if (!annual && !assignment && !latest) return
    const competency = dimensionInsight(x, 3)
    const review = annualLine || '尚无可比年度考核。'
    return {
      summary: [review, assignment, '可根据近期项目中的分工与交付结果，判断能否独立承担同类任务。'].filter(Boolean).join(' '),
      groups: [
        { name: '岗位与历练', icon: 'work', findings: [
          finding(position.title, position.analysis, 1),
          finding(experience.title, experience.analysis, 2),
        ] },
        { name: '能力与成果', icon: 'trend', findings: [
          finding(annual?.run && annual.run.length >= 2 ? '考核表现具有连续性' : '考核与项目分工',
            [review, assignment].filter(Boolean).join(' '), 4, 2),
          finding('技能与项目应用', competency.analysis, 3),
        ] },
        { name: '面谈关注', icon: 'pin', attention: true, findings: [
          finding('核对投入与阶段交付', comparisons + '结合项目节点确认当前分工及下一阶段安排。', 5, 2),
          finding('核实技能应用', '分角色反馈未登记。能否独立承担同类工作，还需结合近期项目中的实际分工和交付结果判断。', 3),
        ] },
      ],
    }
  }
  const messages = feedback.map(r => r.role + ' ' + r.count + ' 人反馈' + r.strength + '。').join(' ')
  const development = feedback.map(r => r.role + '反馈建议' + r.improvement + '。').join(' ')
  return {
    summary: strongest.strength + '。本轮反馈的首要发展建议是' + strongest.improvement + '。',
    groups: [
      { name: '岗位与历练', icon: 'work', findings: [
        finding(position.title, position.analysis, 1),
        finding(experience.title, experience.analysis, 2),
      ] },
      { name: '核心优势', icon: 'trend', findings: [
        finding(annual && annual.run.length >= 2 ? '考核表现具有连续性' : '已登记考核与当前分工',
          [annualLine, assignment].filter(Boolean).join(' '), 4, 2),
        finding('分角色反馈印证的优势', messages, 3),
      ] },
      { name: '待发展与关注', icon: 'pin', attention: true, findings: [
        finding('分角色反馈指出的改进重点', development, 3),
        finding('本期投入与同部门比较', comparisons + '可在项目复盘时核对任务节点、分工和后续安排。', 5, 2),
      ] },
    ],
  }
}

export function crossDimensionInsight(x: Data, available: boolean): CrossInsight | undefined {
  if (!available || !canComplete(x)) return
  return x.person ? employee(x) : departments(x)
}
