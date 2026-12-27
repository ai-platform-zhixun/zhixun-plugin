import type { Data } from './analysis'
import type { Row } from './layered-cache'

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const label = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
export const utilization = (hours: number, days: number) => (100 * hours) / (days * 7)
// Personal workload comparisons require ten valid days. Organisation totals still include every recorded hour.
export const personalMonthMinimum = 10
export const eligibleDays = (days: unknown, personal: boolean): days is number =>
  isNumber(days) && (personal ? days >= personalMonthMinimum : days > 0)
export function adjacentMonths(before: string, after: string) {
  const index = (key:string) => Number(key.slice(0,4))*12 + Number(key.slice(5))
  return index(after) - index(before) === 1
}
// Never present a previous, busier month as the current one when the latest month is sparse.
export function shortPersonalMonth(x: Data) {
  return !!x.person && x.facts?.months?.some(row =>
    typeof row.月份==='string' && adjacentMonths(row.月份, x.date.slice(0,7)) &&
    (!eligibleDays(row.工作日,true) || !isNumber(row.工时) || row.工时<0))
}
const enoughRecords = (n: number, expected: number) => n >= 10 && n >= expected * 0.8

type PeerWorkload = {
  unit: string
  department: string
  month: string
  total: number
  workDays: number
  hours: number
  workCount: number
  travelCount: number
  trips: number
}

function peer(row: Row): PeerWorkload | undefined {
  const total = row.月记录人数
  if (!label(row.单位) || !/^\d{4}-\d{2}$/.test(String(row.月份)) || !isNumber(total) || total < 10) return
  return {
    unit: label(row.单位),
    department: label(row.部门),
    month: String(row.月份),
    total,
    workDays: isNumber(row.工作日) ? row.工作日 : 0,
    hours: isNumber(row.工时) ? row.工时 : -1,
    workCount: isNumber(row.工时人数) ? row.工时人数 : 0,
    travelCount: isNumber(row.出差记录人数) ? row.出差记录人数 : 0,
    trips: isNumber(row.出差次数) ? row.出差次数 : -1,
  }
}

export function readPeerWorkload(x: Data, latestMonth: string, reference: number) {
  const peers = (x.facts?.insightPeers ?? []).flatMap((row) => {
    const item = peer(row)
    return item && item.month === latestMonth ? [item] : []
  })
  const units = peers.filter((row) => !row.department)
  const departments = peers.filter((row) => row.department)
  const work = (rows: PeerWorkload[]) =>
    rows
      .filter((r) => enoughRecords(r.workCount, r.total) && r.workDays > 0 && r.hours >= 0)
      .map((r) => ({ ...r, ratio: utilization(r.hours, r.workDays) }))
      .sort((a, b) => b.ratio - a.ratio || a.unit.localeCompare(b.unit) || a.department.localeCompare(b.department))
  const byUnit = x.path.length ? [] : work(units)
  const byDepartment = work(departments)
  const validTrips = (rows: PeerWorkload[]) => rows.filter((r) => enoughRecords(r.travelCount, r.total) && r.trips >= 0)
  const totals = validTrips(units).reduce(
    (total, r) => ({ count: total.count + r.travelCount, trips: total.trips + r.trips }),
    { count: 0, trips: 0 },
  )
  const travelRate = totals.count ? (100 * totals.trips) / totals.count : undefined
  const counted = validTrips(departments)
    .filter((r) => r.trips >= 3)
    .map((r) => ({ ...r, rate: (100 * r.trips) / r.travelCount }))
  const frequent = counted
    .slice()
    .filter((r) => travelRate === undefined || r.rate >= travelRate * 1.2)
    .sort((a, b) => b.rate - a.rate || b.trips - a.trips || a.department.localeCompare(b.department))
    .slice(0, 3)
  return {
    reference,
    travelRate,
    byUnit: byUnit.slice(0, 3),
    unitLow: byUnit.at(-1),
    tripVolume: counted.sort((a, b) => b.trips - a.trips || b.rate - a.rate).slice(0, 3),
    byDepartment: byDepartment.slice(0, 3),
    elevated: (x.path.length ? byDepartment : byUnit).filter((r) => r.ratio >= reference + 5).slice(0, 3),
    frequent,
  }
}

export function readNamedWorkload(x: Data, latestMonth: string, reference: number) {
  if (
    x.person ||
    x.path.length !== 2 ||
    x.path[1] < 0 ||
    x.path[1] >= 3 ||
    x.tags?.length ||
    x.units?.[x.path[0]]?.label !== '集团本部' ||
    x.count < 10
  )
    return []
  const seen = new Set<string>()
  const people = (x.facts?.insightPeople ?? []).flatMap((row) => {
    const name = label(row.姓名)
    const hours = row.工时
    const days = row.工作日
    if (
      !name ||
      seen.has(name) ||
      row.月份 !== latestMonth ||
      !isNumber(hours) ||
      hours < 0 ||
      !isNumber(days) ||
      days < 10 ||
      !isNumber(row.部门记录人数) ||
      row.部门记录人数 < 10 ||
      !isNumber(row.部门饱和度) ||
      Math.abs(row.部门饱和度 - reference) > 0.05
    )
      return []
    const ratio = utilization(hours, days)
    if (ratio < reference + 8) return []
    seen.add(name)
    const previous =
      isNumber(row.上月工时) && row.上月工时 >= 0 && isNumber(row.上月工作日) && row.上月工作日 >= 10
        ? utilization(row.上月工时, row.上月工作日)
        : undefined
    return [{ name, hours, days, ratio, previous, count: row.部门记录人数 }]
  })
  return people.sort((a, b) => b.ratio - a.ratio).slice(0, 3)
}
