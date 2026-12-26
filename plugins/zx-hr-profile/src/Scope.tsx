import { LoadingPage } from './Loading'
import { firstPage } from './directory'
import { Register } from './RegisterView'
import type { SnapshotPool } from './display'
import { groupScope, type OverviewEntry } from './overview-entry'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Data } from './analysis'
import type { Plan } from './studio'
import { readSnapshot } from './read-snapshot'
import { Studio } from './Organization'
export type Scope = { path: number[]; tags: number[]; employee?: string }
export async function request(body: unknown, signal: AbortSignal, fresh = false) {
  const r = await readSnapshot(signal, () =>
    fetch('api/zx-hr-profile/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fresh ? { ...(body as object), refresh: true } : body),
      signal,
      cache: 'no-store',
    }),
  )
  if (!r.ok) throw Error('读取失败')
  const data = await r.json()
  if (!['simulation', 'local'].includes(data.edition) || data.version !== 'V1.3-20261219' || data.date !== '2026-12-19')
    throw Error('快照不匹配')
  return data
}
const poolContext = createContext<SnapshotPool<Awaited<ReturnType<typeof request>>> | null>(null)
export function useSnapshots() {
  const pool = useContext(poolContext)
  if (!pool) throw Error('Missing portrait scope')
  return pool
}
function warmBranch(pool: ReturnType<typeof useSnapshots>, x: Data) {
  if (!x.org || x.path.length || !x.count) return
  const branch = x.units.findIndex((g) => g.label === '集团本部' && g.count > 0)
  if (branch >= 0) void pool.get({ path: [branch], tags: x.tags }).catch(() => {})
}
export type Entry = OverviewEntry<Awaited<ReturnType<typeof request>>>
export function SnapshotProvider({ children, entry }: { children: ReactNode; entry: Entry }) {
  const [pool] = useState(() => entry.pool())
  useEffect(() => {
    let active = true
    entry.claim(pool)
    void pool
      .get(groupScope)
      .then((x) => {
        if (active) warmBranch(pool, x)
      })
      .catch(() => {})
    void pool.get(firstPage).catch(() => {})
    return () => {
      active = false
      pool.reset()
    }
  }, [pool, entry])
  return <poolContext.Provider value={pool}>{children}</poolContext.Provider>
}
function demoRoster(page: import('./directory').DirectoryPage | undefined): string[] {
  return page?.entries.slice(0, 3).map((row) => row.emp) ?? []
}

export function ScopePage({
  person,
  back,
  initial,
  origin,
  traditional = false,
}: {
  person: boolean
  back: () => void
  traditional?: boolean
  initial?: Scope
  origin?: string
}) {
  const pool = useSnapshots()
  const [scope, change] = useState<Scope>(initial ?? { path: [], tags: [] })
  const [board, plain] = useState(traditional)
  const [child, visit] = useState<Scope>()
  const [reload, retry] = useState(0)
  const [seed, prime] = useState<Plan>()
  const [tab, nav] = useState(0)
  // Insight is a separate destination. Saved plans still use overview = 0.
  const [insights, setInsights] = useState(true)
  const [topic, setTopic] = useState('全景')
  const [demoEmployees, setDemoEmployees] = useState<string[]>(() => demoRoster(pool.peek(firstPage)))
  const cached = (s: Scope): Data | undefined => {
    if (!person) return pool.peek(s)
    const row = s.employee && pool.peek({ employee: s.employee })
    return row && row.person?.基本信息?.工号 === s.employee ? row : undefined
  }
  const [data, set] = useState<Data | undefined>(() => cached(scope)),
    [failed, fail] = useState(false)
  const select = (value: Scope) => {
    prime(undefined)
    if (person && !value.employee && origin === '花名册') return back()
    if (person) nav(0)
    set(cached(value))
    fail(false)
    change(value)
  }
  const refresh = () => {
    pool.reset(true)
    prime(undefined)
    set(undefined)
    fail(false)
    retry((i) => i + 1)
  }
  const rerun = (plan: Plan) => {
    setInsights(false)
    prime(plan)
    nav(plan.tab)
    set(undefined)
    fail(false)
    retry((n) => n + 1)
  }
  const searching = person && !scope.employee
  useEffect(() => {
    if (searching || child) return
    const c = new AbortController()
    const body = person ? { employee: scope.employee } : scope
    let pending = false
    const read = async () => {
      if (pending) return
      pending = true
      try {
        const [x, directory] = await Promise.all([
          pool.get(body),
          person ? pool.get(firstPage).catch(() => undefined) : Promise.resolve(undefined),
        ])
        if (
          person
            ? x.person?.基本信息?.工号 !== scope.employee
            : JSON.stringify(x.path) !== JSON.stringify(scope.path) ||
              JSON.stringify(x.tags) !== JSON.stringify(scope.tags)
        )
          throw Error('scope')
        if (!c.signal.aborted) {
          if (person) setDemoEmployees(demoRoster(directory))
          else warmBranch(pool, x)
          set(x)
          fail(false)
        }
      } catch {
        if (!c.signal.aborted) {
          set(undefined)
          fail(true)
        }
      } finally {
        pending = false
      }
    }
    read()
    return () => c.abort()
  }, [scope, reload, person, searching, child])
  if (!searching && data && (person || data.count > 0)) {
    const unit = person ? undefined : data.units[scope.path[0]]
    const available = person
      ? !!scope.employee && demoEmployees.includes(scope.employee)
      : scope.path.length < 2 ||
        (unit?.label === '集团本部' &&
          data.depts
            .flatMap((dept: Data['depts'][number], index: number) => (dept.label && dept.count > 0 ? [index] : []))
            .slice(0, 3)
            .includes(scope.path[1]))
    return (
      <>
        <div style={{ display: child ? 'none' : 'contents' }}>
          <Studio
            key={JSON.stringify(scope)}
            {...{ x: data, board, plain, back, scope, select, refresh, tab, nav, seed, rerun, origin }}
            insight={{ available, active: available && insights && !board, setInsights, topic, setTopic }}
            openEmployee={(employee) => visit({ path: [], tags: [], employee })}
          />
        </div>
        {child && (
          <ScopePage
            person
            traditional={board}
            initial={child}
            back={() => visit(undefined)}
            origin={String(data.depts[scope.path[1]]?.label ?? '组织画像')}
          />
        )}
      </>
    )
  }
  if (searching)
    return (
      <Register
        back={back}
        pool={pool}
        detail={(employee, close) => (
          <ScopePage
            person
            traditional={board}
            initial={{ path: [], tags: [], employee }}
            origin="花名册"
            back={close}
          />
        )}
      />
    )
  if (!failed && !data) return <LoadingPage back={back} origin={origin} />
  return (
    <section className="hr-container" data-hours="" data-wk="">
      <div className="ribbon-tabs">
        <button aria-label={`返回${origin ?? '首页'}`} onClick={back}>
          ←　返回{origin ?? '首页'}
        </button>
      </div>
      <div className="wk-wait" role="status">
        {failed ? (
          <>
            <b>无法读取本地人力数据文件</b>
            <button onClick={refresh}>重新读取</button>
          </>
        ) : (
          '没有同时满足条件的在册人员'
        )}
        <button onClick={() => select({ path: [], tags: [] })}>{person ? '重新选择员工' : '清除筛选并返回集团'}</button>
      </div>
    </section>
  )
}
