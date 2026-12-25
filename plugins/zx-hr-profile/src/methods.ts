import { assignments, learning, monthFacts, projectFacts } from './reading.ts'
import type { Data } from './analysis.ts'
import { catalog, type Key, type Kind } from './studio.ts'

const methods = {
  person: ['hr-position', 'hr-career', 'hr-competency', 'hr-contribution', 'hr-effort'],
  org: ['hr-structure', 'hr-staffing', 'hr-org-capability', 'hr-org-hours'],
} as const
const labels: Record<string, string> = {
  'hr-position': '任职阶段与经验迁移',
  'hr-career': '职业路径与职责变化',
  'hr-competency': '学习与实际判断',
  'hr-contribution': '个人分工与成果采用',
  'hr-effort': '工作安排与投入变化',
  'hr-structure': '组织经验与岗位接续',
  'hr-staffing': '轮岗与接替顺序',
  'hr-org-capability': '资格覆盖与任务验证',
  'hr-org-hours': '工作日校正与排班判断',
  'hr-employee': '员工经历与成果',
  'hr-organization': '组织与人员配置',
  'hr-workload': '工时与考勤',
}

const dimensionIds = new Set<string>([...methods.person, ...methods.org])
export const usesExamples = (id: string) => dimensionIds.has(id)
export const guideIds = Object.freeze(Object.keys(labels))

export function methodLabel(id: string) {
  return typeof id === 'string' && Object.hasOwn(labels, id) ? labels[id] : undefined
}
export function pageSkills(kind: Kind, tab: number): string[] {
  if (tab === 0) return [kind === 'person' ? 'hr-employee' : 'hr-organization', 'hr-workload']
  const id = methods[kind][tab - 1]
  return id ? [id] : []
}
export function methodsFor(kind: Kind, keys: Key[]) {
  const result = new Set<string>()
  for (const key of keys) {
    const card = catalog[key]
    const method = card?.kind === kind && methods[kind][card.tab - 1]
    if (method) result.add(method)
  }
  return [...result]
}

// Narrow a full dimension reading only. Card questions keep their original evidence.
export function scopedFacts<T extends { 数据: unknown }>(method: string | undefined, id: Key, raw: T) {
  if (!method || !raw.数据 || typeof raw.数据 !== 'object') return raw
  const data = raw.数据 as Record<string, unknown>
  if (
    method === 'hr-org-capability' &&
    id === 'coverage' &&
    typeof data.资格与历史测评且本年有任务人数 === 'number' &&
    typeof data.同时有360测评人数 === 'number'
  ) {
    return {
      ...raw,
      数据: {
        有资格且有历史测评人数: data.同时有360测评人数,
        其中本年也有任务登记人数: data.资格与历史测评且本年有任务人数,
      },
    }
  }
  if (method === 'hr-structure' && id === 'tenure') {
    const n = data.现岗不足三年人数,
      b = data.司龄满五年且现岗不足三年人数
    if (
      typeof n === 'number' &&
      typeof b === 'number' &&
      Number.isInteger(n) &&
      Number.isInteger(b) &&
      n > 0 &&
      b >= 0 &&
      b <= n
    )
      return {
        ...raw,
        数据: {
          现岗不足三年人数: n,
          其中司龄满五年人数: b,
          其中司龄满五年占比百分数: Math.round((1000 * b) / n) / 10,
        },
      }
  }
  if (method === 'hr-contribution' && id === 'results' && Array.isArray(data.最近项目按起始月)) {
    const { 独立材料统计_无法归属项目或认定主笔, 所列项目按角色, 项目记录总数, 最近项目按起始月, ...work } = data
    return {
      ...raw,
      数据: {
        ...work,
        最近项目按起始月: 最近项目按起始月.slice(-2).map(({ 投入小时, ...project }) => project),
      },
    }
  }
  if (method === 'hr-career' && Array.isArray(data.最近项目按起始月)) {
    const events = data.最近项目按起始月.map(({ 起始, 主题词, 角色 }) => ({ 起始, 主题词, 角色 }))
    const current = Array.isArray(data.连续阶段) ? data.连续阶段.filter((r) => r.截至快照仍任职) : []
    const start = !data.跨部门同期任职 && current.length === 1 ? current[0].开始 : undefined
    const recent = events.at(-1)
    // Compare projects starting on opposite sides of a change, never attribute a project to a department.
    const prior =
      start && recent && recent.起始 > start && Array.isArray(recent.主题词)
        ? events
            .slice()
            .reverse()
            .find(
              (r) =>
                r.起始 < start &&
                Array.isArray(r.主题词) &&
                r.主题词.some(
                  (t: string) =>
                    recent.主题词.includes(t) &&
                    !['分析', '业务', '工作', '项目', '管理', '数据', '研究'].includes(t),
                ),
            )
        : undefined
    return {
      ...raw,
      数据: {
        分部门累计: data.分部门累计,
        连续阶段: data.连续阶段,
        司龄整年: data.司龄整年,
        跨部门同期任职: data.跨部门同期任职,
        最近项目按起始月: prior && recent ? [prior, recent] : events,
      },
    }
  }
  const months = data.当前范围近三个完整月按有记录人员统计
  if (
    (method === 'hr-effort' || method === 'hr-org-hours') &&
    (id === 'weekly' || id === 'duty') &&
    Array.isArray(months) &&
    months.length >= 2
  )
    return {
      ...raw,
      数据: {
        ...(data.年内出差次数 != null
          ? { 年内出差次数: data.年内出差次数, 年内休假总天数: data.年内休假总天数 }
          : {}),
        当前范围近三个完整月按有记录人员统计:
          method === 'hr-effort'
            ? months.map(({ 人均有效小时, 人均工作日, 人均项目小时, 记录人数, ...other }) => ({
                ...other,
                ...(人均有效小时 != null ? { 有效小时: 人均有效小时 } : {}),
                ...(人均工作日 != null ? { 工作日: 人均工作日 } : {}),
                ...(人均项目小时 != null ? { 项目小时: 人均项目小时 } : {}),
              }))
            : months,
      },
    }
  return raw
}

// Limit standard readings to the records that answer the question. Do not change the visible card plan.
export function readingKeys(x: Data, method: string | undefined, selected: Key[]): Key[] {
  const has = (id: Key) => selected.includes(id)
  if (method === 'hr-career' && has('experience') && projectFacts(x).项目记录总数) return ['experience']
  if (method === 'hr-contribution' && has('results') && (assignments(x).length || projectFacts(x).项目记录总数))
    return ['results']
  if (method === 'hr-structure' && has('tenure') && typeof x.org?.[0]?.现岗不足三年人数 === 'number')
    return ['tenure']
  if (
    method === 'hr-org-capability' &&
    has('coverage') &&
    typeof x.org?.[2]?.资格与历史测评且本年有任务人数 === 'number'
  )
    return ['coverage']
  if (
    method === 'hr-staffing' &&
    has('rotation') &&
    has('retirement') &&
    typeof x.org?.[1]?.轮岗与预计退休交集 === 'number'
  )
    return ['rotation', 'retirement']
  if (method === 'hr-effort' && has('duty') && monthFacts(x).length >= 2) return ['duty']
  if (method === 'hr-org-hours' && has('weekly') && monthFacts(x).length >= 2) return ['weekly']
  return selected
}

// The model sees no personal identity. Avoid guessing pronouns when referring to the employee.
export function employeeText(value: string) {
  return value.replace(
    /(^|[，。：、；！？“\s]|请|让|如果|若|由|问|对|向|看|给|与|从|使|说明|表明|确认|核实|考察|判断|观察|帮助|支持|在)(?:他|她)(?!们)/g,
    '$1该员工',
  )
}

export function concurrentTraining(x: Data) {
  const facts = learning(x)
  return facts.最近培训.some((t) => t.月份 && facts.最近三项项目实践_不代表全部经历?.some((p) => p.起始 === t.月份))
}

// These claims require evidence that the simulation does not provide.
export function unsupportedClaim(method: string | undefined, text: string, concurrent = false) {
  if (
    method === 'hr-competency' &&
    (/分不清|把握不住|不会判断|缺乏判断|能力不足|判断力不足|未能掌握|不胜任/.test(text) ||
      (concurrent &&
        /(?:学习|学过|参加|培训|训练|项目|参与)[^。！？\n]{0,35}(?:随后|之后才|紧接着|培训后|学习后|训练后)/.test(
          text,
        )))
  )
    return true
  if (
    method === 'hr-structure' &&
    /司龄(?:已|有|满|超过|达|不足|不满|至少|约|为)*[零一二三四五六七八九十两\d]+人|多为|多是|以[^。！？\n]{1,16}为主|占主(?:体|导)|过半|一半|占半|大多|多数|少数|大部分|普遍|半数|[一二三四五六七八九十两]成/.test(
      text,
    )
  )
    return true
  if (
    method === 'hr-contribution' &&
    /都由(?:他|她|本人)做|(?:确认|看)(?:本人|他|她)改动了哪|可确认的交付|版本[^。！？\n]{0,24}(?:就能|即可|可判断)[^。！？\n]{0,12}(?<!否)被(?:实际)?采用|完成交付|已交付|独立任务|(?:本人|他|她)(?:所)?(?:修改|撰写|设计|提出)的|独自完成了|独立完成了/.test(
      text,
    )
  )
    return true
  if (method !== 'hr-competency' && method !== 'hr-contribution') return false
  return /(?:已|已经|充分|显然|足以)(?:独立|熟练)?(?:掌握|胜任|具备|主导|牵头|落地应用|独立负责)|(?:可以|适合|建议|可)(?:直接)?(?:交办|晋升|提拔|任命|委以)|(?:成果|方法|建议|报告)(?:已被|已经|得到)(?:实际|正式)?(?:采用|推广|应用)/.test(
    text,
  )
}
