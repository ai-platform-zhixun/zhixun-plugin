import { SnapshotPool } from './display'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Data } from './analysis'
import type { Plan } from './studio'
import { readSnapshot } from './read-snapshot'
import { Studio } from './Organization'
type Match = { name: string; code: string; dept: string; unit: string; post: string }
export type Scope = { path: number[]; tags: number[]; employee?: string }
export async function request(body: unknown, signal: AbortSignal) {
  const r = await readSnapshot(signal, () =>
    fetch('api/zx-hr-profile/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
      cache: 'no-store',
    }),
  )
  if (!r.ok) throw Error('读取失败')
  const data = await r.json()
  if (data.version !== 'P1-20261219.1' || data.date !== '2026-12-19') throw Error('快照不匹配')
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
export function SnapshotProvider({ children }: { children: ReactNode }) {
  const [pool] = useState(() => new SnapshotPool(request))
  useEffect(() => {
    let active = true
    void pool
      .get({ path: [], tags: [] })
      .then((x) => {
        if (active) warmBranch(pool, x)
      })
      .catch(() => {})
    return () => {
      active = false
      pool.reset()
    }
  }, [pool])
  return <poolContext.Provider value={pool}>{children}</poolContext.Provider>
}
function Finder({ choose }: { choose: (code: string) => void }) {
  const [q, edit] = useState(''),
    [matches, set] = useState<Match[]>(),
    [error, fail] = useState(false),
    [retry, again] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    set(undefined)
    fail(false)
    const timer = setTimeout(
      () =>
        request({ find: q }, c.signal)
          .then((v) => {
            if (!c.signal.aborted) set(v.matches)
          })
          .catch(() => {
            if (!c.signal.aborted) fail(true)
          }),
      220,
    )
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [q, retry])
  return (
    <div className="wk-find">
      <h2>员工画像</h2>
      <input
        autoFocus
        maxLength={40}
        aria-label="搜索员工"
        value={q}
        placeholder="姓名或完整工号"
        onChange={(e) => {
          set(undefined)
          edit(e.target.value)
        }}
      />
      {error ? (
        <button onClick={() => again((n) => n + 1)}>重新连接</button>
      ) : !matches ? (
        '正在查找员工'
      ) : matches.length === 0 ? (
        '没有匹配的在册员工'
      ) : (
        matches.map((r) => (
          <button className="wk-person" key={r.code} onClick={() => choose(r.code)}>
            <strong>
              {r.name}　{r.code}
            </strong>
            <span>
              {r.unit}　{r.dept}　{r.post}
            </span>
          </button>
        ))
      )}
    </div>
  )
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
  const [data, set] = useState<Data | undefined>(() => (person ? undefined : pool.peek(scope))),
    [failed, fail] = useState(false)
  const select = (value: Scope) => {
    prime(undefined)
    if (person) nav(0)
    set(person ? undefined : pool.peek(value))
    fail(false)
    change(value)
  }
  const refresh = () => {
    pool.reset()
    prime(undefined)
    set(undefined)
    fail(false)
    retry((i) => i + 1)
  }
  const rerun = (plan: Plan) => {
    pool.reset()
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
        const x = await (person ? request(body, c.signal) : pool.get(body))
        if (
          person
            ? x.person?.基本信息?.工号 !== scope.employee
            : JSON.stringify(x.path) !== JSON.stringify(scope.path) ||
              JSON.stringify(x.tags) !== JSON.stringify(scope.tags)
        )
          throw Error('scope')
        if (!c.signal.aborted) {
          if (!person) warmBranch(pool, x)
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
  if (!searching && data && (person || data.count > 0))
    return (
      <>
        <div style={{ display: child ? 'none' : 'contents' }}>
          <Studio
            key={JSON.stringify(scope)}
            {...{ x: data, board, plain, back, scope, select, refresh, tab, nav, seed, rerun, origin }}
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
  return (
    <section className="hr-container" data-hours="" data-wk="">
      <div className="ribbon-tabs">
        <button aria-label="返回首页" onClick={back}>
          ←　返回{origin ?? '首页'}
        </button>
      </div>
      {searching ? (
        <Finder choose={(employee) => select({ ...scope, employee })} />
      ) : (
        <div className="wk-wait" role="status">
          {failed ? (
            <>
              <b>暂时无法读取 WeKnora 人力数据</b>
              <button onClick={refresh}>重新连接</button>
            </>
          ) : data ? (
            '没有同时满足条件的在册人员'
          ) : (
            '正在读取画像'
          )}
          {(data || failed) && (
            <button onClick={() => select({ path: [], tags: [] })}>
              {person ? '重新选择员工' : '清除筛选并返回集团'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
