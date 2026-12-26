export const catalog = [
  ['staff', '在册人员与组织归属', '每名在册员工', '基准日', 'mart.org_membership mart.org_headcount mart.org_directory mart.roster',
    '按行政归属统计，每人只计一次。同名部门按标识区分。部门待核人员仍计入登记单位。'],
  ['reviews', '员工年度考核', '每人每考核年度', '2023—2025 年', 'mart.review_history',
    '按人员标识和年度查重。只选近三个完整考核年度，按在册名单另核三年资料覆盖。'],
  ['hours', '员工月度工时', '每人每月', '2026 年 1—11 月', 'core.work_month mart.work_by_month',
    '仅纳入完整月份。日均按总工时除以有效工作日，项目工时不重复加到总工时中。'],
  ['projects', '项目月度参与', '每人每项目每月每种角色', '2026 年 1—11 月', 'core.project_effort mart.project_by_month',
    '按人和月份汇总项目投入后与月表对账。只按工号直接连接会重复计入多个月份。'],
  ['trips', '年内登记行程', '每次出差', '年初至基准日', 'core.trip',
    '按登记行程去重，起止均在统计期内，不代表已核准出行。'],
  ['outputs', '成果参与记录', '每项成果每名参与人', '截至基准日', 'core.contributor core.deliverable core.acceptance',
    '参与记录不代表成果已采用。采用结论另需核对验收记录。'],
] as const

export type DatasetKey = (typeof catalog)[number][0]
export interface EngineData {
  version: string
  model:string
  file:string
  profileFile:string
  profile:{name:string;note:string;rows:number}[]
  edition: 'simulation' | 'local'
  revision: string
  date: string
  sources: {view:boolean;name: string; label:string; topic:string; grain:string; populated:Record<string,number>; usage: string; note: string; rows: number; fields: [string, string][]}[]
  datasets: Record<DatasetKey, [number, number]>
  checks: {
    departments: number
    pairs: number
    missingOrg: number
    invalid: number
    issues: number
    emptyTables: number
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
