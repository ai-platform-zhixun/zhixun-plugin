import type { Data } from './analysis'
export type Row = Record<string, string | number | null>
export const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : [])
export const join = (...v: unknown[]) =>
  v.filter((x) => typeof x === 'number' || (typeof x === 'string' && x.trim() && x !== '—')).join(' · ')
function latest(v: unknown, key: string) {
  return rows(v).sort((a, b) => String(b[key] ?? '').localeCompare(String(a[key] ?? '')))
}
export function story(x: Data) {
  const p = x.person ?? {},
    b = p.基本信息 ?? {},
    h = p.关键历练 ?? {},
    a = p.成就信息 ?? {},
    c = p.能力素质 ?? {}
  const history = latest(h.任职详情 ?? h.任职段, '开始')
  const roles = history.filter((r) => r.任职类型 === '主要任职'),
    other = history.filter((r) => r.任职类型 !== '主要任职')
  const changes = latest(h.异动, '生效日'),
    school = latest(b.教育经历, '起始'),
    tasks = latest(a.任务登记, '分配日')
  const tests = latest(c.测评指标, '起始'),
    certs = latest(c.资格, '颁发日期')
  const events = latest(a.奖惩明细, '日期'),
    active = events.filter((r) => r.撤销 === 'N' && r.日期 && String(r.日期) <= x.date)
  const awards = active.filter((r) => ['奖励', '各类表彰', '党内奖励', '竞赛获奖'].includes(String(r.类型)))
  const penalties = active.filter((r) => r.类型 === '惩戒')
  const yearly = new Map<number, Set<string>>()
  for (const r of rows(a.历年考核登记)) {
    const y = Number(r.年度)
    if (!Number.isInteger(y) || y < 1900 || y > Number(x.date.slice(0, 4))) continue
    if (!yearly.has(y)) yearly.set(y, new Set())
    yearly.get(y)!.add(String(r.登记等级 || '未登记'))
  }
  const annual = [...yearly].sort(([a], [b]) => a - b).map(([y, g]) => [y, [...g]] as const)
  const departments = [...new Set(roles.map((r) => r.部门).filter(Boolean))]
  const change = changes.find((r) => r.原岗位 && r.新岗位 && r.原岗位 !== r.新岗位)
  const path = change
    ? String(change.生效日 || '').replace(/^(\d{4})-0?(\d+)-\d{2}$/, '$1 年 $2 月') +
      '从' +
      change.原岗位 +
      '转至' +
      change.新岗位
    : roles.length > 1 && roles.at(-1)?.岗位
      ? '早期任职于' + roles.at(-1)?.岗位
      : ''
  const rep = tasks.find((t) => t.任务名称)
  const summary = [
    b.加入公司日期 ? String(b.加入公司日期).slice(0, 4) + ' 年入司' : '',
    path,
    b.登记岗位 && change?.新岗位 !== b.登记岗位 ? '现任' + b.登记岗位 : '',
  ]
    .filter(Boolean)
    .join('，')
  const recent = annual.slice(-3)
  const grade =
    recent.length === 3 &&
    recent.every(
      ([year, g], i) => year === recent[0][0] + i && g.length === 1 && g[0] === recent[0][1][0] && g[0] !== '未登记',
    )
      ? recent[0][0] + '–' + recent[2][0] + ' 年连续三年考核为“' + recent[0][1][0] + '”'
      : annual.length
        ? annual.at(-1)![0] + ' 年考核登记为“' + annual.at(-1)![1].join('、') + '”'
        : ''
  const prompt = rep
    ? '在“' + rep.任务名称 + '”中，这位员工具体负责哪些工作？'
    : change
      ? '从' + change.原岗位 + '转岗后，哪些经验可以沿用？'
      : '现岗位最需要补充哪类实践经验？'
  return {
    roles,
    other,
    changes,
    school,
    tasks,
    tests,
    certs,
    events,
    awards,
    penalties,
    annual,
    departments,
    rep,
    grade,
    prompt,
    summary: [summary, grade].filter(Boolean).join('。') + (summary || grade ? '。' : '暂无可核对的任职或考核记录。'),
  }
}
