import test from 'node:test'
import assert from 'node:assert/strict'
import {saveCaches,checkpointOnce} from '../src/web/continuity.ts'

test('a transient grid result cannot replace the cached value of an unaffected cross-sheet product',()=>{
  const pins=new Map([['data',new Map([['2941:0',{v:2942}],['2941:3',{v:8826,f:"=A2942*'Tax rate'!$A$1"}]])],
    ['rate',new Map([['0:0',{v:3}]])]])
  const state={closure:{status:'active',pinned:pins},file:{sheets:[{id:'rate',name:'Tax rate'},{id:'data',name:'Data'}]},
    editJournal:{cells:new Map(),structuralOps:new Map(),bulkConstantFills:new Map(),sheets:{added:new Map(),renamed:new Map(),removed:new Set()}}}
  const bad={sheetId:'data',row:2941,column:3,value:87}
  const other={sheetId:'data',row:0,column:1,value:3648}
  assert.deepEqual(saveCaches(state,[other,bad]),[other])
  state.editJournal.cells.set('rate',new Map([['0:0',{hasValue:true,value:4}]]))
  assert.deepEqual(saveCaches(state,[]),[{...bad,value:11768}])
  state.editJournal.cells.set('data',new Map([['2941:3',{hasValue:true,value:1}]]))
  assert.deepEqual(saveCaches(state,[]),[])
  state.editJournal.structuralOps.set('rate',[{}])
  assert.deepEqual(saveCaches(state,[other]),[other])
})

test('checkpoints serialize writes, retry failed snapshots and skip acknowledged unchanged revisions',async()=>{
  const run=checkpointOnce()
  let count=0
  const save=async()=>++count>1
  await Promise.all([run(1,save),run(1,save)])
  assert.equal(count,1)
  await run(1,save)
  await run(1,save)
  assert.equal(count,2)
  await run(2,save)
  assert.equal(count,3)
})
