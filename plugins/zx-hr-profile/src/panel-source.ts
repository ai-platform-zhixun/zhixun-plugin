import { panelTerms } from './reading.ts'
import { standard, tabs, type Kind, type Key, type Mode } from './studio.ts'
import type { Data } from './analysis.ts'
import type { Chart } from './layered-model.ts'
import { detailKeys, type Extension } from './layered-cache.ts'
import { employeePage } from './layered-employee.ts'
import { organizationPage } from './layered-organization.ts'

// Positions belong to the snapshot schema. The server rebuilds every reference from the same version.
export type Panel = { ref: string; title: string }
export function validPanels(values: unknown, kind: Kind): values is string[] {
  return (
    Array.isArray(values) &&
    values.length > 0 &&
    values.length <= 5 &&
    new Set(values).size === values.length &&
    values.every(
      (v) =>
        typeof v === 'string' &&
        /^\d\.[01]\.(?:0|[1-9]\d?)\.(?:0|[1-9]\d?)$/.test(v) &&
        Number(v[0]) < tabs[kind].length - 1,
    )
  )
}

const placements: Record<Kind, Partial<Record<Key, number[]>>> = {
  org: {
    posts: [1, 4],
    tenure: [1, 4],
    education: [1, 4],
    ages: [1, 4],
    mix: [1, 2],
    rotation: [1, 6],
    retirement: [1, 6],
    status: [1],
    moves: [1],
    coverage: [0],
    reviews: [1, 4],
    outputs: [0, 5],
    compare: [1],
    weekly: [0],
    hours: [0],
    start: [0, 10],
    end: [0, 10],
    travel: [2, 7],
  },
  person: {
    identity: [0],
    service: [1, 2],
    school: [0, 4],
    history: [0, 4],
    changes: [0, 2],
    experience: [1, 5],
    cert: [0],
    assessment: [1, 5],
    grades: [0, 2],
    results: [1, 5],
    rewards: [0, 4],
    trip: [1, 2],
    duty: [0],
  },
}
export function position(kind: Kind, tab: number, id: Key, full: boolean) {
  const slots = placements[kind][id]
  if (!tab || !standard(kind, tab).order.includes(id) || !slots) return 0
  return (full ? slots[1] : undefined) ?? slots[0]
}
export function panelModes(c: Chart): Mode[] {
  const original: Mode =
    c.kind === 'facts' || c.kind === 'bridge'
      ? 'metrics'
      : c.kind === 'stack'
        ? 'column'
        : c.kind === 'tree'
          ? 'table'
          : c.kind
  const modes = new Set<Mode>([original])
  const values = c.cols.slice(1)
  if (
    values.length &&
    c.rows.length &&
    values.every(
      (k) =>
        c.rows.some((r) => typeof r[k] === 'number') &&
        c.rows.every((r) => r[k] == null || typeof r[k] === 'number'),
    )
  ) {
    modes.add('bar')
    if (/年|月|日期|时间/.test(c.cols[0])) modes.add('line')
  }
  modes.add('table')
  if (original === 'table' && modes.size === 1 && c.rows.length) modes.add('list')
  return [...modes]
}
const personal = /性别|党|政治|家庭|婚姻|籍贯|民族|出生|个人信息|身份|重要日期|关怀|分管|负责人|所属团队|海外|宗教/
const blocked = /姓名|人员姓名|工号|证件|手机|电话|编号|代码|序号|^id$|^code$/i
const label =
  /^(?:\d{4}(?:[-年]\d{1,2}月?)?|\d{1,2}月|\d+[-~至]\d+岁?|[012]?\d:[0-5]\d|在岗|休假|出差|借调|抽调|轮岗|退休|晋升|提拔|转任|入职|参与|负责|牵头|已完成|完成|已采用|已评审|已结项|在办|进行中|年假|初级|中级|高级|掌握|熟悉|了解|熟练|精通|工作能力|工作态度|工作作风|工作业绩|优秀|良好|合格|未登记)$/
export function panelFacts(c: Chart) {
  if (c.title.endsWith(' · 示例') || personal.test(c.title) || !c.rows.length || c.kind === 'tree') return
  const rows = c.rows
    .map((r) => {
      const out: Record<string, string | number> = {}
      if (
        (c.kind === 'facts' || c.kind === 'bridge') &&
        typeof r.项目 === 'string' &&
        /^[\u4e00-\u9fff]{2,14}$/.test(r.项目) &&
        !personal.test(r.项目) &&
        !blocked.test(r.项目)
      ) {
        if (typeof r.内容 === 'number' && Number.isFinite(r.内容)) out[r.项目] = r.内容
        return out
      }
      for (const k of c.cols) {
        const v = r[k]
        if (personal.test(k) || blocked.test(k)) continue
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
        if (typeof v === 'string' && label.test(v)) out[k] = v
        else {
          const topics = panelTerms(k, v)
          if (topics) out[k + '关键词'] = topics
        }
      }
      return out
    })
    .filter((r) => Object.keys(r).length)
  if (!rows.length) return
  return { 图表: c.title, 有效行数: rows.length, 按原顺序最多取末十二行: rows.slice(-12) }
}

function anchor(kind: Kind, tab: number, c: Chart): Key {
  const t = c.title
  if (kind === 'org') {
    if (tab === 4 || (!tab && /工时|出勤|差旅|饱和/.test(t)))
      return /下班/.test(t) ? 'end' : /出勤|假|差旅/.test(t) ? 'travel' : 'weekly'
    if (tab === 3 || (!tab && /项目|考核|培训|技能|专业与实践/.test(t)))
      return /考核|测评/.test(t) ? 'reviews' : /项目|任务/.test(t) ? 'outputs' : 'coverage'
    if (tab === 2 || (!tab && /变化|入职|安排|退休|状态/.test(t)))
      return /退休/.test(t) ? 'retirement' : /变化|入职|安排|异动/.test(t) ? 'moves' : 'status'
    return /年龄/.test(t) ? 'ages' : /年限|工龄/.test(t) ? 'tenure' : /专业|学历/.test(t) ? 'education' : 'posts'
  }
  if (tab === 5 || (!tab && /工时|休假|差旅|饱和/.test(t))) return /假|差旅/.test(t) ? 'trip' : 'duty'
  if (tab === 4 || (!tab && /项目|成果|任务|考核|奖惩/.test(t)))
    return /考核/.test(t) ? 'grades' : /奖惩/.test(t) ? 'rewards' : 'results'
  if (tab === 3 || (!tab && /课程|培训|资格/.test(t))) return /测评|评价/.test(t) ? 'assessment' : 'cert'
  if (tab === 2 || (!tab && /方向|经历|毕业/.test(t))) return /项目/.test(t) ? 'experience' : 'history'
  return /教育/.test(t) ? 'school' : 'service'
}

export async function resolvePanels(
  x: Data,
  scope: Record<string, unknown>,
  refs: string[],
  hr: boolean,
  load: (r: Record<string, unknown>) => Promise<unknown>,
) {
  const kind = x.person ? 'person' : 'org'
  if (!validPanels(refs, kind)) throw Error('scope')
  const packets = new Map<string, Extension>()
  const items = []
  for (const ref of refs) {
    const [tab, full, i, j] = ref.split('.').map(Number)
    const detail = detailKeys[kind][tab - 1] ?? (x.person ? 'effort' : 'staffing')
    if (full && !packets.has(detail)) {
      const p = (await load({ ...scope, detail })) as Extension
      if (!p?.facts || p.revision !== x.revision || p.detail !== detail) throw Error('scope')
      packets.set(detail, p)
    }
    const page = (x.person ? employeePage : organizationPage)(
      x,
      tab,
      !!full,
      hr,
      full ? (packets.get(detail)?.facts ?? {}) : {},
    )
    const chart = page.sections[i]?.cards[j]
    if (!chart) throw Error('scope')
    const data = panelFacts(chart)
    if (!data) throw Error('insufficient')
    items.push({ id: anchor(kind, tab, chart), data, modes: panelModes(chart) })
  }
  return items
}
