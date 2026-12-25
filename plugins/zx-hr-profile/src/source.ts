import { useEffect, useState } from 'react'
type Group = {
  leader?: import('./management').Lead
  label: string | null
  count: number
  hours: number | null
  weeks: number
  end: string | null
}
export type Point = {
  date: string
  n: number
  hours: number
  start: number | null
  end: number | null
  ins: number
  outs: number
}
export type Snapshot = {
  date: string
  version: string
  path: number[]
  units: Group[]
  depts: Group[]
  days: Point[]
  count: number
  education: Record<string, number>
  ages: Record<string, number>
  status: Record<string, number>
  masters: number
  age: number | null
  hired: number
  transfers: number
  promotions: number
  retire: number | null
  qualified: number
  certificates: number
  reviews: number
  reports: number
  tasks: number
  hours: number | null
  weeks: number
  end: string | null
  punches: number
  trips: number | null
  leave: number | null
}
export function useSnapshot(path: number[], enabled = true) {
  const [data, set] = useState<Snapshot>()
  const [failed, fail] = useState(false)
  const [attempt, refresh] = useState(0)
  const key = JSON.stringify(path)
  useEffect(() => {
    if (!enabled) return
    const cancel = new AbortController()
    let active = true
    async function load() {
      try {
        const res = await fetch('api/zx-hr-profile/v1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          signal: cancel.signal,
          body: JSON.stringify({ path: JSON.parse(key) }),
        })
        if (!res.ok) throw Error()
        const x: Snapshot = await res.json()
        if (
          x.version !== 'P1-20261219.1' ||
          x.date !== '2026-12-19' ||
          JSON.stringify(x.path) !== key ||
          !(x.count > 0) ||
          !Array.isArray(x.days) ||
          !x.units.length
        )
          throw Error()
        if (active) {
          set(x)
          fail(false)
        }
      } catch {
        if (active) {
          set(undefined)
          fail(true)
        }
      }
    }
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 60000)
    return () => {
      active = false
      clearInterval(timer)
      cancel.abort()
    }
  }, [key, attempt, enabled])
  return {
    data: enabled && data && JSON.stringify(data.path) === key ? data : undefined,
    failed,
    reload: () => {
      set(undefined)
      fail(false)
      refresh((a) => a + 1)
    },
  }
}
