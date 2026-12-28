import type { Data } from './analysis'

export type Department = { label: string | null; count: number; index: number }
export type Branch = { label: string; count: number; index: number; departments: Department[] }

// Use the server's path before sorting, searching or excluding unnamed departments.
export function organizationBranches(x: Data, term: string): Branch[] {
  const query = term.trim().toLowerCase()
  const unit = x.path[0]
  return x.units.flatMap(({label, count}, index) => {
    if (!label || !count || (unit != null && index !== unit)) return []
    const entries = unit == null ? x.structure?.[index] ?? [] :
      x.depts.map((d, i) => ({label: d.label, count: d.count, index: i}))
    const whole = label.toLowerCase().includes(query)
    const departments = entries.filter(d => d.count > 0 && d.label && (whole || d.label.toLowerCase().includes(query)))
    return whole || departments.length ? [{ label, count, index, departments }] : []
  }).sort((a,b) => Number(b.label === '集团本部') - Number(a.label === '集团本部'))
}
