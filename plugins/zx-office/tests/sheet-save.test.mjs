import test from 'node:test'
import assert from 'node:assert/strict'
import {awaitSheetSave} from '../src/sheet-save.ts'

test('a manual save can follow a busy background save, only for the same workbook',async()=>{
  const before={}
  for(const changed of [false,true]){
    let active=before
    const gate={busy:true,async run(job){if(changed)active={};this.busy=false;return job()}}
    assert.equal(await awaitSheetSave(gate,()=>active),!changed)
  }
  const stillBusy={busy:true,async run(job){return job()}}
  assert.equal(await awaitSheetSave(stillBusy,()=>before),false)
})
