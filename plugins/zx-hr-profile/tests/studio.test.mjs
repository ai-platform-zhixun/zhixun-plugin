import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, groups, requestOK, locate, suggest, allowed, restore } from '../src/studio.ts'
test('nine dimensions have 27 source groups with distinct prompts and real alternatives', () => {
  for (const [kind, expected] of [
    ['org', [5, 4, 3, 2]],
    ['person', [3, 3, 2, 3, 2]],
  ]) {
    const ids = groups(kind)
    assert.deepEqual(
      ids.map((g) => g.length),
      expected,
    )
    assert.equal(new Set(ids.flat()).size, ids.flat().length)
    for (const id of ids.flat()) {
      const c = catalog[id]
      assert.ok(suggest(id).length >= 2, id)
      assert.ok(c.modes.length >= 2 && c.modes.includes('table'), id)
      assert.ok(c.check && c.basis, id)
    }
  }
})
test('specific metrics, validation and persisted actions', () => {
  assert.equal(locate('累计到明年底的轮岗计划', 'org'), 'rotation')
  assert.equal(locate('专业分布', 'org'), 'majors')
  assert.equal(locate('有没有资格登记', 'person'), 'cert')
  assert.equal(locate('工作时长', 'person'), 'duty')
  assert.equal(allowed('moves', 'ring'), false)
  assert.equal(requestOK({ path: [0], tags: [0, 8, 9] }), true)
  for (const v of [
    { path: [0], tags: [14] },
    { path: [], tags: [1, 1] },
    { employee: 'a', path: [] },
    { find: '', sql: 'a' },
    { employee: '' },
  ])
    assert.equal(requestOK(v), false)
  assert.equal(restore({ order: ['__proto__'] }, 'org'), undefined)
})
