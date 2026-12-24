import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, standard, tabs, forKind } from '../src/studio.ts'
import { guidance, areas, actions, resolveCard, tableArea, partFor } from '../src/regions.ts'
import { modes, insight } from '../src/analysis.ts'
for (const kind of ['org', 'person'])
  test(kind + ' covers each group once, and text selects the same primary card', () => {
    for (let tab = 1; tab < tabs[kind].length - 1; tab++) {
      const p = standard(kind, tab)
      const zones = areas(kind, p)
      assert.ok(zones.length >= 2)
      assert.deepEqual(zones.flatMap((v) => v.ids).sort(), p.order.slice().sort())
      for (const id of p.order) assert.equal(resolveCard(catalog[id].ask, kind, tab), id, catalog[id].ask)
      const changed = tableArea(p, zones[0])
      for (const id of p.order) assert.equal(changed.mode[id], zones[0].ids.includes(id) ? 'table' : undefined)
      assert.deepEqual(p.mode, {})
      const tools = actions(kind, tab)
      assert.ok(tools.length >= 2)
      for (const a of tools) {
        assert.equal(catalog[a.id].tab, tab)
        assert.ok(forKind(kind).includes(a.id))
        assert.ok(modes(a.id, a.part).includes(a.mode))
      }
    }
  })
test('navigating between clock, post, review and task variants', () => {
  assert.equal(partFor('duty', '下班时间变化'), 3)
  assert.equal(partFor('posts', '岗位人数'), 0)
  assert.equal(partFor('reviews', '360测评'), 0)
  assert.equal(partFor('results', '任务明细'), 1)
  assert.equal(partFor('posts', '这张图改成表格'), undefined)
  assert.equal(resolveCard('最近一次岗位变动是什么', 'person', 2), 'changes')
  assert.equal(resolveCard('年内出差次数', 'org', 4), 'travel')
  assert.equal(resolveCard('今天出差多少人', 'org', 2), 'status')
})
test('guidance uses the selected roster and missing evidence', () => {
  const x = { org: [{}, { 无计划日期人数: 8, 快照次日至次年末计划轮岗人数: 12 }, {}, {}] }
  const p = standard('org', 2)
  assert.match(guidance(x, p, 'rotation'), /8 人缺失/)
  assert.doesNotThrow(() => insight(x, 'rotation', p))
})
test('comparison explanation follows the displayed statistic', () => {
  const x = {
    org: [{}, {}, {}, {}],
    path: [],
    units: [
      { label: '甲', count: 5, hours: 41, weeks: 5, weekdays: [8, 9], box: [30, 34, 35, 40, 60] },
      { label: '乙', count: 7, hours: 39, weeks: 7, weekdays: [7, 8], box: [34, 36, 40, 42, 48] },
    ],
  }
  const p = standard('org', 4)
  p.mode.compare = 'heat'
  assert.match(insight(x, 'compare', p)[0], /周二.*9/)
  p.mode.compare = 'box'
  assert.match(insight(x, 'compare', p)[0], /乙.*中位.*40/)
})
