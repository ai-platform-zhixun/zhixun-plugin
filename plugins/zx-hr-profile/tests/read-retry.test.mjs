import test from 'node:test'
import assert from 'node:assert/strict'
import { readSnapshot } from '../src/read-snapshot.ts'

test('read-only throttling is bounded and never retries another error', async () => {
  const delays = []
  const signal = new AbortController().signal
  const statuses = [429, 429, 200, 403, 503]
  const send = async () => new Response(null, { status: statuses.shift() })
  const read = () =>
    readSnapshot(signal, send, async (ms) => {
      delays.push(ms)
    })
  assert.equal((await read()).status, 200)
  assert.equal((await read()).status, 403)
  assert.equal((await read()).status, 503)
  assert.deepEqual(delays, [350, 900])
  const limited = await readSnapshot(
    signal,
    async () => new Response(null, { status: 429 }),
    async (ms) => {
      delays.push(ms)
    },
  )
  assert.equal(limited.status, 429)
  assert.equal(delays.length, 6)
})
test('cancelling a scope during backoff prevents a stale request', async () => {
  const c = new AbortController()
  let calls = 0
  const pending = readSnapshot(c.signal, async () => {
    calls++
    return new Response(null, { status: 429 })
  })
  await new Promise((resolve) => setImmediate(resolve))
  c.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(calls, 1)
})
