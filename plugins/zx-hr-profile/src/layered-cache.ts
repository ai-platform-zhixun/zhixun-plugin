export const detailKeys = {
  person: ['basic', 'career', 'competency', 'achievement', 'effort'],
  org: ['structure', 'staffing', 'capability', 'workload'],
}
export const readingKey = (...parts: unknown[]) => JSON.stringify(parts)
export type Cell = string | number | null | undefined
export type Row = Record<string, Cell>
export type Packet = Record<string, Row[]>
export type Extension = { facts?: Packet; revision?: string; detail?: string }
export class ReadingSession {
  full = false
  hr = false
  drafts = new Map<string, string>()
  readings = new Map<
    string,
    {
      title: string
      analysis: string
      advice: string
      sources: string[]
      skills: string[]
      strength?: { text: string }
      development?: { text: string }
    }
  >()
  clear() {
    this.readings.clear()
    this.drafts.clear()
  }
}
