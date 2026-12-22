import test from 'node:test'
import assert from 'node:assert/strict'
import { zxReplacements } from '../src/balloon-targets.ts'

const del = {kind:'del',from:3,to:5,author:'智询',zxTurn:'one',date:'2026-12-16'}
const ins = {...del,kind:'ins',from:5,to:7}
const earlier = {...ins,from:1,to:3}
const safe = () => true

test('a single replacement works in either mark order and across distinct edits',()=>{
  assert.equal(zxReplacements([earlier,del],safe).get(del),earlier)
  const second = {...del,from:9,to:11}
  const next = {...ins,from:11,to:12}
  assert.deepEqual([...zxReplacements([del,ins,second,next],safe)],[[del,ins],[second,next]])
})

test('do not link ambiguous, unrelated or protected changes',()=>{
  for(const patch of [{author:'人工编辑'},{zxTurn:'two'},{zxTurn:null},{from:6},{date:'other'},
    {kind:'rPrChange'},{story:true},{overlapped:true},{moveId:'move'}])
    assert.equal(zxReplacements([del,{...ins,...patch}],safe).size,0)
  assert.equal(zxReplacements([earlier,del,ins],safe).size,0)
  assert.equal(zxReplacements([del,ins,{...del,from:7,to:8}],safe).size,0)
  assert.equal(zxReplacements([del,ins],r=>r!==ins).size,0)
  assert.equal(zxReplacements([del,ins].map(r=>({...r,zxTurn:undefined})),safe).size,0)
})
