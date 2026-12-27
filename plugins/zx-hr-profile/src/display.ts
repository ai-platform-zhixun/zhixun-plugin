// One pool belongs to one mounted desktop panel. Only the same request may join a read.
import {ReadingSession} from './layered-cache.ts'
export class SnapshotPool<T> {
  readonly session = new ReadingSession()
  private rows = new Map<string, { expires: number; work: Promise<T>; value?: T; cancel: AbortController }>()
  private reload = false
  // The desktop adapter accepts three simultaneous calls. Keep one free for an interactive model request.
  private reads = 0
  private queue: (()=>void)[] = []
  private async schedule(body: unknown, signal: AbortSignal, fresh: boolean): Promise<T> {
    if (this.reads < 2) this.reads++
    else await new Promise<void>((resolve, reject) => {
      const start = () => {
        signal.removeEventListener('abort', abort)
        resolve()
      }
      const abort = () => {
        this.queue = this.queue.filter(waiting => waiting !== start)
        reject(signal.reason)
      }
      this.queue.push(start)
      signal.addEventListener('abort', abort, { once: true })
    })
    try {
      signal.throwIfAborted()
      return await this.load(body, signal, fresh)
    } finally {
      const next = this.queue.shift()
      if (next) next()
      else this.reads--
    }
  }
  private load: (body: unknown, signal: AbortSignal, fresh?: boolean) => Promise<T>
  constructor(load: (body: unknown, signal: AbortSignal, fresh?: boolean) => Promise<T>, ttl = Infinity) {
    this.load = load
    this.ttl = ttl
  }
  private ttl: number
  private key(body: unknown) {
    return JSON.stringify(body, Object.keys(body as object).sort())
  }
  peek(body: unknown) {
    const item = this.rows.get(this.key(body))
    return item && item.expires > Date.now() ? item.value : undefined
  }
  get(body: unknown): Promise<T> {
    const key = this.key(body)
    const previous = this.rows.get(key)
    if (previous && previous.expires > Date.now()) return previous.work
    for (const [id, row] of this.rows) {
      if (row.expires <= Date.now()) this.rows.delete(id)
    }
    const cancel = new AbortController()
    const item = {
      cancel,
      expires: Infinity,
      value: undefined as T | undefined,
      work: this.schedule(body, cancel.signal, this.reload),
    }
    this.reload = false
    this.rows.set(key, item)
    item.work.then(
      (value) => {
        item.value = value
        item.expires = Date.now() + this.ttl
      },
      () => {
        if (this.rows.get(key) === item) this.rows.delete(key)
      },
    )
    if (this.rows.size > 18)
      for (const [id, row] of this.rows) {
        if (row.value !== undefined) {
          this.rows.delete(id)
          break
        }
      }
    return item.work
  }
  invalidate(body: unknown) {
    const key = this.key(body)
    this.rows.get(key)?.cancel.abort()
    this.rows.delete(key)
  }
  reset(fresh = false) {
    this.session.clear()
    this.reload = fresh
    for (const row of this.rows.values()) row.cancel.abort()
    this.rows.clear()
  }
}
export function intervalOrder(label: string) {
  if (/^(不足|未满|小于|[<≤])|以下/.test(label)) return -1
  if (/未登记|其他|未知/.test(label)) return Infinity
  return Number(label.match(/\d+/)?.[0] ?? Infinity)
}
export function coverageMatrix(count: number, cert: number, review: number | null, both: unknown) {
  if (review == null || typeof both !== 'number' || ![count, cert, review, both].every((n) => Number.isSafeInteger(n) && n >= 0))
    return null
  const values = [both, cert - both, review - both, count - cert - review + both]
  return values.every((n) => n >= 0) ? values : null
}
export function businessText(value: string, labels: Record<string, string>) {
  return value.replace(/[A-Za-z_]+/g, (key) => (Object.hasOwn(labels, key) ? labels[key] : key))
}
