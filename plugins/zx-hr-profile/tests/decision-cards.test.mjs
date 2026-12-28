import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleReading } from '../src/executive-reading.ts'
import { decisionCards, monthChange } from '../src/decision-cards.ts'

test('rollups distinguish monthly staff changes, accepted work and percentage points', () => {
  for (const [example, count, change, late] of [['group', 1532, 3, 2], ['dept', 52, 2, 1]]) {
    const cards = decisionCards({ count, path: [], tags: [] }, exampleReading(example), example)
    assert.deepEqual(cards.map(c=>c.title), ['人员队伍','重点工作','运行情况'])
    assert.equal(cards[0].change, '较上月 +'+change+' 人')
    assert.equal(cards[1].progress.late, late)
    assert.match(cards[1].detail, /灾备/)
    assert.equal(cards[2].change, '较上月 +2.4 个百分点')
    assert.match(cards[2].basis.join(' '),/10 月.*11 月/)
  }
})
test('an incomplete period does not generate a trend or claim zero growth', () => {
  assert.equal(monthChange([8], '人'), '')
  assert.equal(monthChange([10,10], '人'), '与上月持平')
  assert.equal(monthChange([10,7], '人'), '较上月 −3 人')
  assert.equal(monthChange([108.34,108.46], '个百分点'), '较上月 +0.2 个百分点')
  const r=exampleReading('staff-zhang')
  assert.equal(decisionCards({person:{},tags:[]},r,'staff-zhang')[2].change,'')
})
