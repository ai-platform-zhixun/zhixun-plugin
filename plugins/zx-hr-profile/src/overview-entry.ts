import { SnapshotPool } from './display.ts'

export const groupScope = { path: [], tags: [] }

// Bound to the active desktop plugin. Only the first panel can take the prepared pool.
// Its other reads (including people) are never shared with a later mount.
export class OverviewEntry<T> {
  private initial?: SnapshotPool<T>
  private attempted = false
  private expiry?: ReturnType<typeof setTimeout>
  private readonly load: (body: unknown, signal: AbortSignal, fresh?: boolean) => Promise<T>

  constructor(load: (body: unknown, signal: AbortSignal, fresh?: boolean) => Promise<T>) {
    this.load = load
    this.initial = new SnapshotPool(load)
  }

  prepare() {
    const first = this.initial
    if (!first || this.attempted) return
    this.attempted = true
    void first.get(groupScope).catch(() => {}) // failed reads are evicted, so opening can retry
    this.expiry = setTimeout(() => this.dispose(), 300000)
  }

  pool() {
    return this.initial ?? new SnapshotPool(this.load)
  }

  claim(pool: SnapshotPool<T>) {
    if (pool === this.initial) {
      clearTimeout(this.expiry)
      this.initial = undefined
    }
  }

  dispose() {
    clearTimeout(this.expiry)
    this.initial?.reset()
    this.initial = undefined
  }
}
