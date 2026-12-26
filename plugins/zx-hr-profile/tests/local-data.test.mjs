import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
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
    get(key) {
      assert.equal(key, 'connection')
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
test('the local route accepts fixed scopes and never opens the host model catalog', async () => {
  const s = start()
  for (const req of [
    null,
    {},
    { unit: '集团', dept: 'xx' },
    { path: [-1] },
    { path: [1, 2, 3] },
    { path: [], sql: 'x' },
    { path: [0.1] },
    { path: [], file: 'outside.duckdb' },
    { path: [], tags: [1, 1] },
  ]) {
    assert.equal((await s.post(req)).status, 400)
  }
  assert.deepEqual(await (await s.post({ op: 'models' })).json(), [])
  const denied = await s.post({ op: 'generate', provider: 'local', model: 'test', question: '统计人员状态',
    tab: 2, focus: ['status'], scope: { path: [], tags: [] } })
  assert.equal(denied.status, 403)
  assert.deepEqual(await denied.json(), { error: 'model' })
  await s.stop()
  assert.ok(s.closed())
})
test('missing or corrupt local data returns no diagnostic payload and the route can retry', async () => {
  const key = 'ZHIXUN_HR_DATA_DIR'
  const original = process.env[key]
  const home = await mkdtemp(join(tmpdir(), 'zx-hours-profile-'))
  const api = start()
  try {
    process.env[key] = home
    const check = async () => {
      for (const body of [{ path: [] }, { op: 'analysis' }]) {
        const result = await api.post(body)
        assert.equal(result.status, 503)
        assert.equal(result.headers.get('cache-control'), 'no-store')
        assert.equal(await result.text(), 'null')
      }
    }
    await check()
    await mkdir(join(home,'engine'))
    await writeFile(join(home, 'engine', 'hr-data.duckdb'), 'Invalid DuckDB content')
    await check()
  } finally {
    await api.stop()
    if (original === undefined) delete process.env[key]
    else process.env[key] = original
    await rm(home, { recursive: true, force: true })
  }
})
