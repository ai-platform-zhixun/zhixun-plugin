export const catalog = [
  ['staff', '在册人员与组织归属', '每名在册员工', '基准日', 'profile_v1.display_facts hr_plus.people',
    '按在册工号匹配当前单位与部门。跨期分析需另核历史归属，同名部门按直接单位区分。'],
  ['reviews', '员工年度考核', '每人每考核年度', '2023—2025 年', 'hr.t07',
    '按工号和年度查重。只选近三个完整考核年度，按在册名单另核三年资料覆盖。'],
  ['hours', '员工月度工时', '每人每月', '2026 年 1—11 月', 'hr_plus.monthly',
    '仅纳入完整月份。日均按总工时除以有效工作日，项目工时不重复加到总工时中。'],
  ['projects', '项目月度参与', '每人每项目每月', '2026 年 1—11 月', 'sim36.project_month',
    '按人和月份汇总项目投入后与月表对账。只按工号直接连接会重复计入多个月份。'],
  ['trips', '已完成出差明细', '每次出差', '年初至基准日', 'hr_plus.trips',
    '出发和结束均在年内，结束日不早于出发日。与月表逐人核对次数，并单列预存标签差异。'],
  ['outputs', '项目成果采用记录', '每条采用记录', '年初至基准日', 'hr_plus.outputs',
    '限定成果状态已采用且采用日期在年内。核实项目经历需再比对员工、项目编号、角色及日期。'],
] as const

export type DatasetKey = (typeof catalog)[number][0]
export interface EngineData {
  version: string
  edition: 'simulation' | 'local'
  revision: string
  date: string
  sources: {name: string; label:string; topic:string; grain:string; populated:Record<string,number>; usage: string; note: string; rows: number; fields: [string, string][]}[]
  datasets: Record<DatasetKey, [number, number]>
  checks: {
    departments: number
    pairs: number
    missingOrg: number
    invalid: number
    tripMismatch: number
    legacyCount: number
    legacyDiff: number
    monthDiff: number
  }
  histogram: number[]
}

export function trial(total: number, counts: number[], threshold: number) {
  if (![1, 2, 3].includes(threshold) || counts.length !== 4 ||
      ![total, ...counts].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('考核分组无效')
  const eligible = counts.reduce((a, b) => a + b, 0)
  if (eligible > total) throw Error('考核人数超出在册范围')
  const hit = counts.slice(threshold).reduce((a, b) => a + b, 0)
  return { hit, miss: eligible - hit, unknown: total - eligible, eligible }
}
