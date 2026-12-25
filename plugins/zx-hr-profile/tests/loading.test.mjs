import test from 'node:test'
import assert from 'node:assert/strict'
import { firstPage, validPage } from '../src/directory.ts'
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
