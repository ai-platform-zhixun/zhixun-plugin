import test from 'node:test'
import assert from 'node:assert/strict'
import {measureBookSample,bookSample} from '../scripts/slides-long-fixture.mjs'

test('step labels do not merge into a metric, and mismatched units do not count',()=>{
  const records=[['见面会','报名165人']]
  const count=text=>measureBookSample(records,['青禾书店','店长下月预约取书','见面会 '+text]).found
  assert.equal(count('1 2 3 165 人'),1)
  for(const text of ['1165 人','165 次','0.165 人'])assert.equal(count(text),0)
})
test('all controlled samples retain their units',()=>{
  for(const n of [10,20,35]){
    const {records}=bookSample(n)
    const evaluation=measureBookSample(records,['青禾书店','店长下月预约取书',...records.map(row=>row.join(' '))])
    assert.deepEqual(evaluation.issues,[])
  }
})
