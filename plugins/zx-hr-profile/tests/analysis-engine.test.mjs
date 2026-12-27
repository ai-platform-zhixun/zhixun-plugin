import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'
import { trial } from '../src/engine.ts'

test('only the fixed aggregate operation accepts no other input', async () => {
  let route, stop
  apply({
    get: () => ({ fetch: { register(r) { route = r; return async () => {} } } }),
    effect(fn) { stop = fn() },
  })
  try {
    for (const key of ['path','employee','file','sql','tags','table','refresh','threshold','find']) {
      const response = await route.fetch(new Request('http://localhost' + route.path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'analysis', [key]: key === 'refresh' ? true : 'x' }),
      }))
      assert.equal(response.status, 400, key)
    }
  } finally { await stop() }
})

test('trial preserves incomplete employees and validates its partition', () => {
  const counts = [7, 4, 2, 1]
  assert.deepEqual(trial(18, counts, 2), { hit: 3, miss: 11, unknown: 4, eligible: 14 })
  assert.equal(trial(18, counts, 3).hit, 1)
  assert.equal(trial(0, [0,0,0,0], 2).eligible, 0)
  assert.throws(() => trial(12, counts, 2))
  assert.throws(() => trial(18, counts, 0))
  assert.throws(() => trial(18, [1,1,-1,0], 3))
})
