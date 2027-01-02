import test from 'node:test'
import assert from 'node:assert/strict'
import {chatReplacement} from '../src/chat-selection.ts'

test('Word main conversation accepts only the captured range of the same document',()=>{
  const doc={}
  const shot={key:'ticket',doc,from:9,to:11,text:'复核'}
  assert.equal(chatReplacement(shot,doc,'ticket',' 仔细核对 '),'仔细核对')
  for(const check of [()=>chatReplacement(shot,{},'ticket','替换'),()=>chatReplacement(shot,doc,'other','替换'),
    ()=>chatReplacement(undefined,doc,'ticket','替换')]) assert.throws(check,/重新选择/)
  for(const value of ['复核','a\nb',' ','a'.repeat(8001),null])assert.throws(()=>chatReplacement(shot,doc,'ticket',value))
})
