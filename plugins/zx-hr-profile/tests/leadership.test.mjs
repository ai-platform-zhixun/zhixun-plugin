import test from 'node:test'
import assert from 'node:assert/strict'
import { layers, pages, splitRows, linked } from '../src/leadership.ts'
test('岗位分层保留未登记，助理和普通经理不冒充正副职', () => {
  const roles = ['某部总监助理', '某部副总监', '执行经理', null, '某部总监', '某部副总监（主持工作）']
  const rows = roles.map((post, code) => ({ post, code }))
  assert.deepEqual(
    layers(rows).map((list) => list.map((v) => v.code)),
    [[4], [1, 5], [0, 2, 3]],
  )
})
test('六种默认看板及分页不丢行', () => {
  assert.deepEqual(
    [pages([], false), pages([1], false), pages([1, 2], false), pages([], true)].map((a) => a.length),
    [1, 3, 1, 1],
  )
  assert.deepEqual(splitRows([3, 2, 1], 5, 2), [1])
  assert.deepEqual(splitRows([], 0, 2), [])
})
test('联动限定五卡，同一张再选取消', () => {
  const keys = ['ages', 'mix', 'education', 'posts', 'hours']
  assert.deepEqual(linked(keys, 'moves'), keys)
  assert.deepEqual(linked(keys, 'education'), ['ages', 'mix', 'posts', 'hours'])
})
