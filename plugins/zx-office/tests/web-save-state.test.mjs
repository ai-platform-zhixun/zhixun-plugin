import {test} from 'node:test'
import assert from 'node:assert/strict'
import {confirmedSave} from '../src/web/save-state.ts'

const view=()=>({changes:new EventTarget(),state:{path:'draft',ready:true,dirty:true},problem:''})

test('an engine save response cannot authorize reload until its editor reports clean',async()=>{
  const editor=view()
  let allowed=false
  const waiting=confirmedSave(editor,'draft').then(()=>{allowed=true})
  editor.changes.dispatchEvent(new Event('state'))
  await Promise.resolve()
  assert.equal(allowed,false)
  editor.state.dirty=false
  editor.changes.dispatchEvent(new Event('state'))
  await waiting
  assert.equal(allowed,true)
})

test('reject stale connection, another document, concurrent work and unresolved edits',async()=>{
  for(const update of [{ready:false},{path:'other'},{dirty:false,writing:true},{}]){
    const editor=view()
    const waiting=confirmedSave(editor,'draft',15)
    Object.assign(editor.state,update)
    editor.changes.dispatchEvent(new Event('state'))
    await assert.rejects(waiting)
    assert.equal(editor.state.dirty,update.dirty??true)
  }
})
