import test from 'node:test'
import assert from 'node:assert/strict'
import { panelFacts, panelModes, position, validPanels } from '../src/panel-source.ts'
import { chart, facts } from '../src/layered-model.ts'
test('registered panels cannot supply arbitrary evidence or repeat a reference', () => {
  assert.ok(validPanels(['1.1.0.2', '3.0.1.2'], 'person'))
  for (const v of [
    [],
    ['1.1.0.1', '1.1.0.1'],
    ['5.0.0.0'],
    ['1.2.0.0'],
    [{}],
    ['__proto__'],
    ['1.0.0.0', '2.0.0.0', '3.0.0.0', '4.0.0.0', '3.1.1.1', '1.0.1.1'],
  ])
    assert.ok(!validPanels(v, 'org'))
})
test('skill inputs never forward arbitrary text, names, ids, or private demographic attributes', () => {
  const c = chart(
    '部门投入',
    [{ 部门: '业务部', 人数: 13, 工号: 13123, 姓名: '甲某', 事项: '任意文本' }],
    '部门 人数 工号 姓名 事项',
  )
  const s = JSON.stringify(panelFacts(c))
  assert.match(s, /13/)
  assert.doesNotMatch(s, /业务部|13123|甲某|任意文本/)
  assert.equal(panelFacts(facts('政治面貌', { 党员: 9 })), undefined)
  assert.equal(panelFacts(facts('家庭关系', { 子女: 1 })), undefined)
  assert.equal(panelFacts(chart('未登记', [], '项目 人数')), undefined)
  assert.deepEqual(panelModes(chart('分布', [{ 分类: '甲', 人数: 9 }], '分类 人数', 'ring')), [
    'ring',
    'bar',
    'table',
  ])
})
test('native comparison and plans land beside the corresponding content', () => {
  assert.equal(position('org', 4, 'compare', true), 1)
  assert.equal(position('org', 2, 'rotation', true), 6)
  assert.equal(position('person', 3, 'assessment', true), 5)
  assert.equal(position('person', 3, 'assessment', false), 1)
})
