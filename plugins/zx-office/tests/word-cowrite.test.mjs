import test from 'node:test'
import assert from 'node:assert/strict'
import {rewriteWarning} from '../src/word-language.ts'
const before='本次培训由培训部牵头负责。'
test('reordered agency keeps the same actor and obligation',()=>{
  for(const after of ['培训部牵头负责本次培训。','培训部牵头负责本次培训工作。']){
    assert.equal(rewriteWarning(before,after,false),'')
    assert.equal(rewriteWarning(after,before,false),'')
  }
})
test('changing the actor, duty or factual constraints is still blocked',()=>{
  for(const after of ['培训部牵头负责本次考核。','培训部负责本次培训。','人事部牵头负责本次培训。','培训部不牵头负责本次培训。','培训部牵头负责本次培训，预算3万元。'])
    assert.ok(rewriteWarning(before,after,false),after)
  assert.ok(rewriteWarning('培训部负责组织，财务部负责核算。','财务部负责组织，培训部负责核算。',false))
})
