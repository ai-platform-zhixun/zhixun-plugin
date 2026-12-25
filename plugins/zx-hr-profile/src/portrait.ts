export type Member = {
  rank?: 0 | 1 | 2
  grades?: Record<string, string | null>
  photo?: string
  code: string
  name: string
  post: string | null
  status: string | null
  hours: number | null
  daily: (number | null)[]
}
export type WorkView = 'all' | 'high' | 'low' | 'heat'
export function workload<T extends { hours: number | null }>(rows: T[]) {
  const valid = rows.filter((r) => r.hours != null && Number.isFinite(r.hours)).sort((a, b) => b.hours! - a.hours!)
  const n = valid.length
  const median = n ? (valid[Math.floor((n - 1) / 2)].hours! + valid[Math.floor(n / 2)].hours!) / 2 : null
  return {
    mean: n ? valid.reduce((sum, r) => sum + r.hours!, 0) / n : null,
    median,
    valid,
    sorted: [...valid, ...rows.filter((r) => r.hours == null || !Number.isFinite(r.hours))],
    high: valid.filter((r) => r.hours! > median!),
    low: valid.filter((r) => r.hours! < median!).reverse(),
  }
}
export function loadIntent(q: string) {
  if (/人员配置|结合|跨维度|关联分析|月|上周|去年|连续|长期|趋势|过去|明年|上期|同比|环比/.test(q)) return ''
  if (/饱和|承接|有空|有余力|忙不忙/.test(q)) return 'capacity'
  if (!/人员|员工|哪些人|谁|工作强度|个人|同事|每个人/.test(q)) return ''
  if (/热力|每日|每天|逐日/.test(q) && /工时|工作时间|日班/.test(q)) return 'heat'
  if (!/时长|工时|工作时间|强度|负荷|工作量|投入/.test(q)) return ''
  if (/低|短|少|轻/.test(q)) return 'low'
  if (/高|长|多|重/.test(q)) return 'high'
  return 'all'
}
