import test from 'node:test'
import assert from 'node:assert/strict'
import { firstPage, validPage } from '../src/directory.ts'
import { connectorSession } from '../src/bridge.mjs'
import { SnapshotPool } from '../src/display.ts'

test('directory warm-up joins first click and is released with the workbench', async () => {
  assert.ok(validPage(firstPage))
  const calls = []
  const pool = new SnapshotPool(async (request, signal) => {
    calls.push(signal)
    return request.page
  })
  const warm = pool.get(firstPage)
  const clicked = pool.get({ ...firstPage, tags: [] })
  assert.equal(warm, clicked)
  assert.equal(await clicked, 0)
  assert.equal(pool.peek(firstPage), 0)
  assert.equal(calls.length, 1)
  pool.reset()
  assert.ok(calls[0].aborted)
  assert.equal(pool.peek(firstPage), undefined)
})

test('Windows idle session is bounded, single, disposable and sends no data', { skip: process.platform !== 'win32' }, () => {
  const lifetime = new AbortController()
  let finish, count = 0, closed = 0, args, timeout
  const ready = connectorSession(lifetime.signal, (_file, params, options, cb) => {
    count++
    finish = cb
    args = params
    timeout = options.timeout
    return { stdin: { on() {}, end() { closed++ } } }
  })
  ready()
  ready()
  assert.equal(count, 1)
  assert.deepEqual(args, ['-d', 'Ubuntu-D-Validation', '--exec', '/usr/bin/timeout', '300', '/bin/cat'])
  assert.equal(timeout, 305000)
  finish()
  ready()
  assert.equal(count, 2)
  lifetime.abort()
  assert.equal(closed, 1)
  ready()
  assert.equal(count, 2)
})
