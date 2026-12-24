import { apply } from '../dist/index.js'
import { forKind, groups } from '../src/studio.ts'
import { evidence } from '../src/evidence.ts'
import assert from 'node:assert/strict'
let api, stop
apply({
  effect: (f) => {
    stop = f()
  },
  get: (k) =>
    k === 'connection'
      ? {
          fetch: {
            register(r) {
              api = r
              return async () => {}
            },
          },
        }
      : null,
})
async function get(body) {
  const r = await api.fetch(
    new Request('http://localhost' + api.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  assert.equal(r.status, 200)
  return await r.json()
}
try {
  for (const [kind, x] of [
    ['org', await get({ path: [], tags: [] })],
    ['person', await get({ employee: (await get({ find: '' })).matches[0].code })],
  ]) {
    const keys = forKind(kind)
    for (const k of keys) {
      const v = evidence(x, k)
      assert.ok(v.指标 && v.口径 && v.数据, k)
      if (x.person)
        for (const name of ['姓名', '工号', '单位', '部门'])
          assert.ok(!JSON.stringify(v.数据).includes(x.person.基本信息[name]), k)
      if (JSON.stringify(v.数据).includes('null')) console.log('has missing fields', k)
    }
    console.log('PASS', kind, groups(kind).length, groups(kind).flat().length, keys.length)
  }
} finally {
  await stop()
}
