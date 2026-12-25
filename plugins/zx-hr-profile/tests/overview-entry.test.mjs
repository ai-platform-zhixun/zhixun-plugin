import test from 'node:test'
import assert from 'node:assert/strict'
import { OverviewEntry } from '../src/overview-entry.ts'

const root = { path: [], tags: [] }

test('only the group is prepared once, and first click joins it even while pending', async () => {
  const calls = []
  let finish
  const entry = new OverviewEntry((body, signal) => {
    calls.push({ body, signal })
    return new Promise(resolve => { finish = resolve })
  })
  entry.prepare()
  entry.prepare()
  const pool = entry.pool()
  entry.claim(pool)
  const pending = pool.get(root)
  entry.prepare()
  assert.deepEqual(calls.map(x => x.body), [root])
  finish('ready')
  await pending
  assert.equal(pool.peek(root), 'ready')
  assert.equal(entry.pool().peek(root), undefined)
  pool.reset()
  assert.equal(calls[0].signal.aborted, true)
})

test('early click cancels speculation, failed reads retry and plugin unload aborts pending work', async () => {
  let calls = 0, signal
  const entry = new OverviewEntry(async (body, s) => {
    signal = s
    if (++calls === 1) throw Error('offline')
    return 'ready'
  })
  entry.prepare()
  await assert.rejects(entry.pool().get(root))
  assert.equal(await entry.pool().get(root), 'ready')
  entry.dispose()
  assert.ok(signal.aborted)
  assert.equal(entry.pool().peek(root), undefined)
  const early = new OverviewEntry(async () => ++calls)
  early.claim(early.pool())
  early.prepare()
  assert.equal(calls, 2)
})

test('the idle copy expires without polling and never carries over to a new workspace', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  let reads = 0
  const entry = new OverviewEntry(async () => ++reads)
  entry.prepare()
  assert.equal(await entry.pool().get(root), 1)
  t.mock.timers.tick(300001)
  assert.equal(entry.pool().peek(root), undefined)
  entry.prepare()
  assert.equal(reads, 1)
  entry.dispose()
})
