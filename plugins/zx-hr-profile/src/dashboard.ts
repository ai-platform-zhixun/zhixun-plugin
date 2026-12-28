import type { Data } from './analysis'
import { organizationBranches } from './directory-tree.ts'
import { totals, groupMonth } from './personnel-rollup.ts'
import { units } from './reading-examples.ts'
import { scopeRelease } from './review360.ts'

export const monthlySeries = {
  months: totals.group.map(row => row.month),
  hours: totals.group.map(row => row.rate),
  people: totals.roster.values,
}

export function unitPlan(label: string) {
  const name = label === '物业公司' ? '物业管理公司' : label === '行政服务公司' ? '行政服务公司本级' : label
  return units.find(row => row.name === name)
}

type Alert = { flag: string; title: string; subject: string; path: number[] }

export function dashboard(x: Data & {release?:string}, term='') {
  const all = organizationBranches(x,'')
  const showTrends = x.release === scopeRelease && x.count === groupMonth.staff && !x.path.length &&
    !x.tags.length && all.length === units.length && all.every(row => unitPlan(row.label)?.staff === row.count)
  const rows = organizationBranches(x,term).map(row => ({
    ...row, plan: showTrends ? unitPlan(row.label) : undefined,
  }))
  const alerts: Alert[] = []
  // Resolve the affected branch against the current hierarchy before filtering search results.
  if (showTrends) {
    const hq = all.find(row=>row.label==='集团本部')
    const tech = hq?.departments.find(row=>row.label==='信息科技二部')
    if (hq && tech) alerts.push({flag:'延期',title:'灾备演练',subject:'信息科技二部',path:[hq.index,tech.index]})
    const research = all.find(row=>row.label==='研究中心')
    if (research) alerts.push({flag:'延期',title:'重点产区调研',subject:research.label,path:[research.index]})
    const commerce = all.find(row=>row.label==='商务运营公司')
    const sustained = totals.units.商务运营公司.sustained
    if (commerce && sustained) alerts.push({flag:'高负荷',title:sustained+' 人连续三个月',subject:commerce.label,path:[commerce.index]})
  }
  return { rows, alerts, showTrends, max: Math.max(1,...all.map(r=>r.count)),
    unitCount:all.length, departments:all.reduce((n,row)=>n+row.departments.length,0) }
}
