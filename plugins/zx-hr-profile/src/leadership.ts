import type { Data } from './analysis'
import type { Key } from './studio'
export type Frequency = Record<string, number>
export type PanelGroup = {
  status: Frequency
  majors: Frequency
  grades: Frequency
  service: Frequency
  current: number
  next: number
  ages: (number | null)[]
}
export type BoardFacts = {
  age: Frequency
  origin: Frequency
  service: Frequency
  retiring: number
  tasks?: { title: string; n: number }[]
  annual?: { year: number; label: string; size: number | null; hires: number | null; quality: string }[]
  groups?: Record<string, PanelGroup>
}
export function pages(path: number[], person: boolean) {
  if (person) return ['员工画像']
  if (!path.length) return ['集团画像']
  return path.length === 2 ? ['部门画像'] : ['人员结构与工作状态', '年龄与工作年限', '学历与专业及人才发展']
}
export function splitRows<T>(rows: T[], page: number, size: number) {
  const first = Math.max(0, Math.min(page, Math.ceil(rows.length / size) - 1)) * size
  return rows.slice(first, first + size)
}
export function linked(ids: Key[], id: Key) {
  return ids.includes(id) ? ids.filter((v) => v !== id) : ids.length < 5 ? [...ids, id] : ids
}
export function layers<T extends { post: string | null; rank?: 0 | 1 | 2 }>(members: T[]) {
  const groups: T[][] = [[], [], []]
  for (const member of members) {
    const post = (member.post || '').replace(/\s|[（(]主持工作[）)]$/g, '')
    const deputy = /(副总监|副主任|副部长|副总经理)$/.test(post)
    const chief = /(总监|主任|部长|总经理)$/.test(post)
    groups[member.rank ?? (deputy ? 1 : chief ? 0 : 2)].push(member)
  }
  return groups
}

export function attention(area: { name: string; ids: Key[] }, x: Data, fallback: string) {
  const per: Partial<Record<Key, string>> = {
    posts: '请部门负责人标出只有一人能承担的关键职责，排定替岗和交接演练。',
    ages: '安排经验传承时，先确认哪些岗位在近期有人离任，再和接手人一起明确交接事项。',
    education: '对照下阶段任务列出需要的专业背景，再向项目负责人确认实际经历。',
    status: '当天排班先看出差、休假同事负责的环节有没有人接手，再决定是否需要临时支援。',
    rotation: '把计划轮岗和预计退休名单放到同一张交接日历，优先避开关键岗位同时换人。',
    coverage: '将持证要求与在岗职责逐项对照，先安排关键岗位证照的续期和备份。',
    outputs: '从代表任务中抽查实际分工和验收结果，区分牵头、协作与材料署名。',
    weekly:
      x.path.length === 2
        ? '请部门负责人对照同周排班和交付节点，优先跟进工时集中的岗位，确认是否需要轮值。'
        : '先看工时集中在哪些单位，再下钻到部门核对值班、项目节点和可用人手。',
    compare: '先选有效人周充足、职责相近的团队对照，再讨论短期支援安排。',
    travel: '安排出差前同步查看请假日程，确保关键窗口有人值守。',
    identity: '结合本人近期承担的任务，面谈时确认职责范围是否与登记岗位一致。',
    school: '请本人举例说明专业训练在当前任务中的应用，作为后续学习安排的参考。',
    history: '面谈时选一次职责变化，了解独立负责的工作和遇到的困难。',
    changes: '围绕最近一次岗位变化，确认新职责需要哪些资源和带教支持。',
    cert: '将登记资格对照现岗要求，面谈时确认近期实践和续期安排。',
    assessment: '与本人核对最近一个测评周期的具体事例，共同确定下一次回顾的目标。',
    results: '优先选一项有验收结果的任务，了解本人负责的环节与协作边界。',
    grades: '回顾考核时结合当年的岗位和任务变化，请主管提供具体事例。',
    duty: '面谈时先了解集中投入的任务、排班和补休安排，不按下班时间评价绩效。',
    trip: '把差旅与休假放回项目日历，确认交接人和后续休整安排。',
  }
  return area.ids.map((id) => per[id]).find(Boolean) ?? fallback
}
