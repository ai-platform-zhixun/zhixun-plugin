import type { Key } from './studio'
import type { Peer } from './analysis'
import { workload } from './portrait.ts'

export type Lead = { code: string; name: string; photo?: string }
export function branches<T extends { i: number; leader?: Lead }>(rows: T[]) {
  const groups = new Map<string, { leader?: Lead; items: T[] }>()
  for (const row of rows) {
    const leader = row.leader?.code && row.leader.name ? row.leader : undefined
    const key = leader?.code ?? ''
    const group = groups.get(key) ?? { leader, items: [] as T[] }
    group.items.push(row)
    groups.set(key, group)
  }
  return [...groups.values()]
}

export const questions: Record<Key, string> = {
  posts: '关键岗位有没有人可以接替？',
  tenure: '哪些岗位需要提前安排交接？',
  ages: '团队的经验传承如何安排？',
  mix: '人员构成有哪些变化值得了解？',
  education: '现有专业背景能否支撑下一阶段任务？',
  majors: '哪些专业需要补充实践经验？',
  status: '今天的岗位覆盖需要怎样调整？',
  moves: '人员变动影响了哪些工作安排？',
  rotation: '哪些交接需要提前排期？',
  retirement: '近期有哪些经验需要传承？',
  coverage: '资格与岗位要求是否匹配？',
  reviews: '哪些岗位还需要补充评价依据？',
  outputs: '重点工作由谁承担，产出有何进展？',
  weekly: '本周人力投入集中在哪里？',
  hours: '哪些工作日需要关注排班？',
  start: '早班交接是否需要调整？',
  end: '哪些时段需要安排轮值？',
  compare: '哪里需要优先了解人手情况？',
  travel: '差旅和休假期间如何安排替岗？',
  identity: '当前承担哪些职责？',
  service: '现岗位有哪些适应和交接需求？',
  school: '学习经历如何应用到工作中？',
  history: '职责发生过哪些变化？',
  changes: '岗位变化后需要哪些支持？',
  experience: '哪些经历可以在新任务中复用？',
  cert: '哪些资格已用于实际工作？',
  assessment: '哪些表现值得在面谈中进一步了解？',
  results: '哪些成果能说明个人贡献？',
  grades: '考核反馈与工作变化有何联系？',
  rewards: '哪些事项获得过正式认可？',
  trip: '差旅后如何安排工作衔接？',
  duty: '近期投入和休整如何平衡？',
}

type Allocation = Pick<Peer, 'count' | 'weeks' | 'hours' | 'trips' | 'present' | 'leave'> & {
  // Only accept totals computed for the same valid cohort and week by the scoped source.
  availableHours?: number
  availableWeeks?: number
  lateCount?: number
}
const rounded = (n: number) => Number(n.toFixed(2))
export function measures(g: Allocation) {
  const h = g.weeks > 0 && Number.isFinite(g.hours) ? g.hours : null
  const ratio =
    h != null && g.availableWeeks === g.weeks && g.availableHours && g.availableHours > 0
      ? rounded((100 * h * g.weeks) / g.availableHours)
      : null
  return [
    h,
    g.trips ?? null,
    g.count && Number.isFinite(g.present) ? rounded((100 * g.present) / g.count) : null,
    g.leave ?? null,
    g.count && Number.isFinite(g.trips) ? rounded(g.trips / g.count) : null,
    ratio,
    Number.isInteger(g.lateCount) && g.lateCount! >= 0 ? g.lateCount! : null,
  ]
}
export function workloadNote(rows: { hours: number | null }[]) {
  const { valid, high, median } = workload(rows)
  if (!valid.length) return '本周没有可比的完整记录，请先确认排班和打卡覆盖。'
  if (valid.length === 1) return '仅有一人具备完整记录，暂不做团队比较。'
  const spread = rounded(valid[0].hours! - valid.at(-1)!.hours!)
  if (!spread) return '有效记录的工时相同，安排轮值前还需了解各岗位承担的任务。'
  return (
    '本周最高与最低相差 ' +
    spread +
    ' 小时，' +
    high.length +
    ' 人高于团队中位数 ' +
    rounded(median!) +
    ' 小时。请先对照项目节点和轮值安排，再决定是否调配支持。工时较短的同事需结合请假、外勤记录看待。'
  )
}

export const titles = [
  '人均周工时',
  '年内出差次数',
  '当日在岗率',
  '年内人均休假',
  '年内人均出差',
  '工时占可用工时',
  '当日迟到人数',
]
export const units = ['小时', '次', '%', '天', '次', '%', '人']
export function peerSummary(groups: Peer[], metric: number) {
  const values = groups
    .filter((g) => g.label && g.count)
    .map((g) => ({ label: g.label, value: measures(g)[metric] }))
    .filter((g) => g.value != null)
    .sort((a, b) => (metric === 2 ? a.value! - b.value! : b.value! - a.value!))
  const top = values[0]
  const equal = values.filter((g) => g.value === top?.value)
  const guidance = [
    '对照当周交付节点和轮班安排，优先了解需要临时支持的岗位。',
    '团队规模会影响出差总次数。再看人均出差和外出期间的替岗安排。',
    '结合当天出差和休假名单，确认关键岗位是否有同事接替。',
    '人均天数不代表每个人都已休整，排班前请核对未休假人员的安排。',
    '确认外勤是否集中在少数人身上，提前安排轮换和返程休整。',
    '对照实际任务、排班和跨部门支持，再决定是否调整人手。',
    '请先核对外勤、弹性班次与补签记录，再了解具体原因。',
  ]
  return {
    question: [
      '哪些团队需要优先了解排班？',
      '外出期间，哪些团队要安排替岗？',
      '当天哪些团队需要补位？',
      '休假如何兼顾工作衔接？',
      '哪些团队需要关注外勤轮换？',
      '哪里需要调配支持？',
      '哪些出勤异常需要跟进？',
    ][metric],
    brief: !top
      ? '当前范围没有可比记录。'
      : values.length > 1 && equal.length === values.length
        ? values.length + ' 个组织的' + titles[metric] + '相同，均为 ' + top.value + ' ' + units[metric] + '。'
        : top.label +
          (equal.length > 1 ? ' 等 ' + equal.length + ' 个组织' : '') +
          '的' +
          titles[metric] +
          '为 ' +
          top.value +
          ' ' +
          units[metric] +
          (values.length > 1
            ? '，在 ' + values.length + ' 个组织中' + (metric === 2 ? '最低。' : '最高。')
            : '，缺少同级对照。'),
    advice: guidance[metric],
  }
}
