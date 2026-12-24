// One pool belongs to one mounted desktop panel. Only the same request may join a read.
export class SnapshotPool<T> {
  private rows = new Map<string, { expires: number; work: Promise<T>; value?: T; cancel: AbortController }>()
  private load: (body: unknown, signal: AbortSignal) => Promise<T>
  constructor(load: (body: unknown, signal: AbortSignal) => Promise<T>) {
    this.load = load
  }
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
    const cancel = new AbortController()
    const item = { cancel, expires: Infinity, value: undefined as T | undefined, work: this.load(body, cancel.signal) }
    this.rows.set(key, item)
    item.work.then(
      (value) => {
        item.value = value
        item.expires = Date.now() + 60000
      },
      () => {
        if (this.rows.get(key) === item) this.rows.delete(key)
      },
    )
    if (this.rows.size > 18)
      for (const [id, row] of this.rows) {
        if (row.expires !== Infinity) {
          this.rows.delete(id)
          break
        }
      }
    return item.work
  }
  reset() {
    for (const row of this.rows.values()) row.cancel.abort()
    this.rows.clear()
  }
}
export function intervalOrder(label: string) {
  if (/不足|未满|以下|小于|^[<≤]/.test(label)) return -1
  if (/未登记|其他|未知/.test(label)) return Infinity
  return Number(label.match(/\d+/)?.[0] ?? Infinity)
}
export function coverageMatrix(count: number, cert: number, review: number, both: unknown) {
  if (typeof both !== 'number' || ![count, cert, review, both].every((n) => Number.isSafeInteger(n) && n >= 0))
    return null
  const values = [both, cert - both, review - both, count - cert - review + both]
  return values.every((n) => n >= 0) ? values : null
}
export function businessText(value: string, labels: Record<string, string>) {
  return value.replace(/[A-Za-z_]+/g, (key) => (Object.hasOwn(labels, key) ? labels[key] : key))
}
