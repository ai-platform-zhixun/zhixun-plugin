import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compareHome} from '../scripts/compare-home.mjs'

const sample=()=>({width:744,height:850,viewport:1024,controls:Array.from({length:14},(_,i)=>({
  label:'首页控件'+i,disabled:false,position:[i*20,8,18,16]
}))})

test('home comparison rejects missing, disabled or moved actions and different host widths',()=>{
  const expected=sample()
  assert.equal(compareHome(sample(),expected),0)
  for(const mutate of [
    value=>value.controls.pop(),
    value=>value.controls[2].disabled=true,
    value=>value.controls[2].position[0]+=20,
    value=>value.viewport=value.width
  ]){
    const actual=sample()
    mutate(actual)
    assert.throws(()=>compareHome(actual,expected),assert.AssertionError)
  }
})
