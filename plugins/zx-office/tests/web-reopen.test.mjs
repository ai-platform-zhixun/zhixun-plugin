import test from 'node:test'
import assert from 'node:assert/strict'
import {saveWithReopen} from '../src/web/reopen.ts'

test('a save stays locked during the post-save grid replacement, without delaying late journal transfer',async()=>{
  const events=[]
  let finish
  const ctx={openLazyWorkbook:async(_,options)=>{
    finish=options.onInitialRangeLoaded
    events.push('skeleton')
    return true
  }}
  const done=saveWithReopen(ctx,async port=>{
    await port.openLazyWorkbook('sample',{continueChat:true})
    events.push('late edits')
    return {ok:true}
  },busy=>events.push(busy?'locked':'unlocked'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(events,['locked','skeleton','late edits'])
  finish()
  assert.deepEqual(await done,{ok:true})
  assert.equal(events.at(-1),'unlocked')
})
test('no replacement, refused replacement and thrown errors never leave the grid locked',async()=>{
  const events=[]
  const notify=busy=>events.push(busy)
  const ctx={openLazyWorkbook:async()=>false}
  assert.equal(await saveWithReopen(ctx,async()=>5,notify),5)
  assert.deepEqual(events,[])
  assert.equal(await saveWithReopen(ctx,p=>p.openLazyWorkbook('a'),notify),false)
  await assert.rejects(saveWithReopen({openLazyWorkbook:async()=>{throw Error('failed')}},p=>p.openLazyWorkbook('b'),notify),/failed/)
  assert.deepEqual(events,[true,false,true,false])
})
test('two-phase save waits for the final sheet and keeps its existing callback',async()=>{
  const loaded=[]
  const events=[]
  const ctx={openLazyWorkbook:async(_,opts)=>{loaded.push(opts.onInitialRangeLoaded);return true}}
  const done=saveWithReopen(ctx,async p=>{
    await p.openLazyWorkbook('a')
    await p.openLazyWorkbook('b',{onInitialRangeLoaded:()=>events.push('loaded')})
    return true
  },busy=>events.push(busy))
  await new Promise(resolve=>setImmediate(resolve))
  loaded[0]()
  assert.deepEqual(events,[true])
  loaded[1]()
  assert.equal(await done,true)
  assert.deepEqual(events,[true,'loaded',false])
})
