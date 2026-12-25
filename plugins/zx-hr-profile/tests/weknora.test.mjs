import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { apply } from '../dist/index.js'
function start() {
  let route,
    stop,
    closed = false
  apply({
    effect(fn) {
      stop = fn()
    },
    get() {
      return {
        fetch: {
          register(r) {
            route = r
            return async () => {
              closed = true
            }
          },
        },
      }
    },
  })
  const post = (body) =>
    route.fetch(
      new Request('http://localhost/api/zx-hr-profile/v1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )
  return { post, stop, closed: () => closed }
}
test('only fixed scoped requests, no credentials or unbounded MCP passthrough', async () => {
  const s = start()
  for (const req of [
    null,
    {},
    { unit: '集团', dept: 'xx' },
    { path: [-1] },
    { path: [1, 2, 3] },
    { path: [], sql: 'x' },
    { path: [0.1] },
  ]) {
    assert.equal((await s.post(req)).status, 400)
  }
  await s.stop()
  assert.ok(s.closed())
})
test('missing or modified local connector fails closed without sending diagnostic data', async () => {
  const key = process.platform === 'win32' ? 'USERPROFILE' : 'HOME'
  const original = process.env[key]
  const home = await mkdtemp(join(tmpdir(), 'zx-hours-profile-'))
  const folder = join(home, '.zhixun', 'hr-20261219')
  const api = start()
  try {
    process.env[key] = home
    const check = async () => {
      const result = await api.post({ path: [] })
      assert.equal(result.status, 503)
      assert.equal(result.headers.get('cache-control'), 'no-store')
      assert.equal(await result.text(), 'null')
    }
    await check()
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'hr-studio-030.py'), 'raise ValueError("Unexpected connector execution")')
    await check()
  } finally {
    await api.stop()
    if (original === undefined) delete process.env[key]
    else process.env[key] = original
    await rm(home, { recursive: true, force: true })
  }
})
