import { hoursComparison } from './reading.ts'
import type { Data } from './analysis'
import type { Row, Cell, Packet } from './layered-cache'
export type ChartKind = 'line' | 'bar' | 'ring' | 'stack' | 'timeline' | 'table' | 'facts' | 'tree' | 'bridge'
export interface Chart {
  title: string
  kind: ChartKind
  rows: Row[]
  cols: string[]
  jump?: number
}
export type Section = { name: string; cards: Chart[]; note: string }
export type Page = { title: string; metrics: Row; lead: string; note: string; action: string; sections: Section[] }
export const show = (v: Cell | undefined) =>
  v == null || v === ''
    ? '—'
    : typeof v === 'number'
      ? v.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
      : String(v)
export const round = (n: number) => Math.round(n * 100) / 100
export function chart(
  title: string,
  rows: Row[],
  columns: string,
  kind: ChartKind = 'table',
  jump?: number,
): Chart {
  return { title, kind, rows, cols: columns.split(' '), jump }
}
export const facts = (name: string, record: Row, jump?: number) =>
  chart(
    name,
    Object.entries(record).map(([项目, 内容]) => ({ 项目, 内容 })),
    '项目 内容',
    'facts',
    jump,
  )
export const section = (name: string, note: string, ...cards: Chart[]): Section => ({ name, note, cards })
export function rows(v: unknown): Row[] {
  return Array.isArray(v) ? v : []
}
export const sum = (list: Row[], key: string) => round(list.reduce((n, r) => n + Number(r[key] ?? 0), 0))
export function group(list: Row[], key: string, metric: string) {
  const buckets = new Map<string, number>()
  for (const r of list) {
    const k = show(r[key])
    buckets.set(k, round((buckets.get(k) ?? 0) + Number(r[metric] ?? 0)))
  }
  return Array.from(buckets, ([分类, 合计]) => ({ 分类, 合计 }))
}
const guidance: [RegExp, string, string][] = [
  [/人员规模|人员分布|部门观察/, '可按下级团队比较人员规模。', '下钻时核对直属与兼任人员的统计归属。'],
  [/组织网络|分管范围|管理人数/, '跨组任务可结合负责人分工查看。', '交接时需核对直接上级及代办授权。'],
  [/发展全景|工作节点|转折|任职|历练/, '可对照转岗前后的重点任务。', '建议区分公司资历与新岗位适应时间。'],
  [/学习|资格|课程|培训/, '可从后续项目寻找独立应用的例子。', '建议按结课日和任务起始日回访。'],
  [/成果|表现|考核|收尾|项目/, '可从具体分工了解个人交付。', '建议分别核实考核年度与成果归属。'],
  [/交接|人员变化|人员结构/, '优先看同一岗位是否有多项变动。', '可将轮岗日期与预计退休日期对照。'],
  [
    /工时|工作投入|近期投入|月度|部门比较|年度累计|强度/,
    '资源安排还需结合业务量与积压。',
    '建议先对照有效工作日、假勤和班次。',
  ],
  [/出勤|休假|差旅|现场/, '可按业务节点检查现场衔接。', '出差和请假分开核对，关注代办安排。'],
]
export function sectionPrompt(name: string, hr: boolean) {
  const match = guidance.find(([test]) => test.test(name))
  return match?.[hr ? 2 : 1] ?? ''
}
export function hours(x: Data, d: Packet, hr: boolean) {
  const months = (d.months ?? x.facts?.months ?? []).map((r): Row => ({
    ...r,
    观察组: r.达标组,
    标准: 7 * Number(r.工作日),
    日均: round(Number(r.工时) / Number(r.工作日)),
    饱和度: round((100 * Number(r.工时)) / (7 * Number(r.工作日))),
  }))
  const complete = months.filter((r) => String(r.月份) < x.date.slice(0, 7))
  const recent = months.slice(-7)
  const last: Row = complete.at(-1) ?? {},
    prev: Row = complete.at(-2) ?? {}
  const text = last.月份 ? show(last.月份) + ' · ' + show(last.工时) + ' 小时' : '没有可用完整月'
  const metrics = {
    有效工时: last.工时,
    有效工作日: last.工作日,
    标准工时: last.标准,
    '饱和度 %': last.饱和度,
    日均小时: last.日均,
  }
  const breakdown: Row[] =
    last.月份 && last.项目 != null && last.学习 != null
      ? [
          { 类型: '项目', 小时: last.项目 },
          { 类型: '学习', 小时: last.学习 },
          { 类型: '其他（含差旅）', 小时: round(+last.工时! - Number(last.项目) - Number(last.学习)) },
        ]
      : []
  const delta = prev.月份 ? round(Number(last.工时) - Number(prev.工时)) : null
  const dayEffect =
    delta === null
      ? 0
      : round(((Number(last.工作日) - Number(prev.工作日)) * Number(prev.工时)) / Number(prev.工作日))
  const comparison = x.person ? undefined : hoursComparison(x)
  const bridge = comparison
    ? [
        { 来源: '人数变化', 小时: comparison.人数影响约小时 },
        { 来源: '工作日变化', 小时: comparison.工作日影响约小时 },
        { 来源: '日均变化', 小时: comparison.日均影响约小时 },
      ]
    : delta === null
      ? []
      : [
          { 来源: '工作日变化', 小时: dayEffect },
          { 来源: '日均变化', 小时: round(delta - dayEffect) },
        ]
  const insight =
    delta === null
      ? '尚无两个完整月可比较。'
      : show(prev.月份) +
        ' 至 ' +
        show(last.月份) +
        '，总量变化 ' +
        show(delta) +
        ' 小时，日均由 ' +
        show(prev.日均) +
        ' 变为 ' +
        show(last.日均) +
        ' 小时。' +
        (hr
          ? '工作日变化对应约 ' +
            show(comparison?.工作日影响约小时 ?? dayEffect) +
            ' 小时，核对同期假勤和任务安排。'
          : '先看工作日差异，再结合交付节点判断是否需要协调。')
  const jump = x.person ? 5 : 4
  const current = section(
    '近期投入 · 本月截至 ' + x.date.slice(8) + ' 日',
    '按每工作日 7 小时折算。项目和学习计入有效工时，未结束月份单列观察。',
    chart('有效工时 · 小时', recent, '月份 工时', 'line', jump),
    chart('工时饱和度 · %', recent, '月份 饱和度', 'line', jump),
    chart(text, breakdown, '类型 小时', 'ring', jump),
  )
  const trend = section(
    '近三年变化 · 总量与强度',
    '每月按有效工作日折算标准工时。历史按当前对象追溯，缺少有效工作日的月份不参与比较。',
    chart('有效与标准工时', months, '月份 工时 标准', 'line'),
    chart('工时饱和度 · %', months, '月份 饱和度', 'line'),
  )
  const year = Number(x.date.slice(0, 4))
  const yearly = [year - 2, year - 1, year].flatMap((y) => {
    const period = months.filter(
      (r) => String(r.月份).startsWith(y + '-') && String(r.月份).slice(5) < x.date.slice(5, 7),
    )
    return period.length
      ? [
          {
            年份: y,
            完整月数: period.length,
            工时: sum(period, '工时'),
            项目: sum(period, '项目'),
            学习: sum(period, '学习'),
          },
        ]
      : []
  })
  const annual = section(
    '年度累计与同期对比',
    '同期比较截至上个完整月，先核对有记录月数。',
    chart('年度累计 · 小时', yearly, '年份 完整月数 工时 项目 学习'),
    chart('最近完整月对比', complete.slice(-2), '月份 工时 工作日 日均 项目 学习'),
  )
  const away = chart('请假与差旅 · 扩展日程', d.away ?? [], '开始 结束 事项 人数 登记天数')
  return {
    metrics,
    current,
    trend,
    annual,
    away,
    insight,
    bridge,
    breakdown,
    months,
    recent,
    complete,
    text,
    last,
    prev,
    delta,
  }
}
