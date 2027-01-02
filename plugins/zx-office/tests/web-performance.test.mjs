import {withSheets} from '../scripts/sheets.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sheetBrowserHooks} from '../scripts/sheet-browser.mjs'
import {suiteWeb} from '../scripts/suite-web.mjs'

function transform(path,hook){
  const file='/apps/'+path
  return hook(file,readFileSync(new URL('../engine'+file,import.meta.url),'utf8').replaceAll('\r',''),(src,a,b)=>{
    assert.equal(src.split(a).length,2,a)
    return src.replace(a,()=>b)
  })
}

test('only Web skips the implicit full workbook load',()=>{
  const app=transform('sheets/src/renderer/App.tsx',(f,s,r)=>sheetBrowserHooks(f,suiteWeb(f,withSheets(f,s,r,''),r),r))
  assert.ok(app.includes('!sheetBrowser && autoFullLoadsAtOpen(cellCounts)'))
  assert.ok(app.includes('if(zxStreamSave)await'))
  assert.ok(app.includes('sheetBrowser\n        ? await zxSaveWithReopen'))
  assert.ok(app.includes('workbookOpeningRef.current=busy'))
  assert.ok(app.includes('if(!sheetBrowser)void activateFormulaClosure'))
  const start=app.indexOf('await zxEnsureClosure(state,()=>activateFormulaClosure')
  assert.ok(start>=0&&app.indexOf('opts?.onInitialRangeLoaded?.()',start)>start)
  assert.ok(app.includes('zxStreamSave && state.closure.status'))
  assert.ok(app.indexOf('if(zxStreamSave)await') < app.indexOf('await zxSaveWithReopen({...saveContext(),zxCheckCaches:runtime'))
  assert.ok(app.includes('!isManualCalculation(runtime)'))
})
test('protect pinned cells on both eviction paths and range refresh',async()=>{
  const result=transform('sheets/src/renderer/univer-sync.ts',sheetBrowserHooks)
  assert.equal(result.match(/setValues\(zxViewportValues\(/g)?.length,3)
  const {viewportValues}=await import('../src/web/viewport.ts')
  const values=[[{v:8},{}],[{f:null},{s:'x'}]]
  assert.equal(viewportValues(values,6,4),values)
  const out=viewportValues(values,6,4,new Set(['6:5','7:4']))
  assert.deepEqual(out,{6:{4:{v:8}},7:{5:{s:'x'}}})
  assert.deepEqual(values[0][1],{})
})
test('Word retains header, image, diagnostic and stale decoration paths',async()=>{
  assert.ok(transform('docs/src/renderer/editor/wrap-obstacles.ts',suiteWeb).includes('zxPlainFlow('))
  const {plainFlow}=await import('../src/web/viewport.ts')
  const pages=new Map([[{},2]])
  assert.equal(plainFlow(pages,()=>[]),true)
  for(const n of [0,2])assert.equal(plainFlow(pages,i=>i===n?[{}]:[]),false)
})

test('save joins initialization for this workbook, releasing failed work',async()=>{
  const {ensureClosure}=await import('../src/web/viewport.ts')
  const book={}
  let calls=0
  const run=async()=>{calls++}
  const first=ensureClosure(book,run)
  assert.equal(first,ensureClosure(book,run))
  await ensureClosure({},run)
  await first
  assert.equal(calls,2)
  await assert.rejects(ensureClosure(book,async()=>{throw Error('offline')}),/offline/)
  await ensureClosure(book,run)
  assert.equal(calls,3)
})

test('hosted editors install dirty guards and use acknowledged checkpoints',()=>{
  assert.match(transform('docs/src/renderer/App.tsx',suiteWeb),/beforeunload/)
  assert.match(transform('docs/src/renderer/file-actions.ts',suiteWeb),/writeRecoveryCopy.*ok===true/)
  assert.match(transform('sheets/src/renderer/save-actions.ts',sheetBrowserHooks),/zxSaveCaches\(state,zxLiveValues\)/)
})
test('reuse only the interior of an installed Web viewport, including clipped sheet edges',async()=>{
  const {canReuseWindow}=await import('../src/web/viewport.ts')
  const loaded={startRow:0,endRow:110,startColumn:0,endColumn:7}
  const view={...loaded,endRow:30}
  assert.equal(canReuseWindow(loaded,view,10000,8),true)
  assert.equal(canReuseWindow(loaded,{...view,endRow:108},10000,8),false)
  assert.equal(canReuseWindow(loaded,{...view,endRow:110},111,8),true)
  assert.equal(canReuseWindow(loaded,view,10000,24),false)
  assert.equal(canReuseWindow({...loaded,startRow:1},view,10000,8),false)
  assert.equal(canReuseWindow(loaded,{...view,startRow:600,endRow:630},10000,8),false)
  const sync=transform('sheets/src/renderer/univer-sync.ts',sheetBrowserHooks)
  assert.match(sync,/zxHostedGrid && viewportStart && loadedWindow/)
  for(const k of ['loadingKeys','retryTimers','decorationsPendingSheets'])assert.ok(sync.includes('!state.'+k+'.has(sheetId)'))
})

test('Web finishes a quiet import only once, and keeps the calculation barrier',async()=>{
  const {finishImport}=await import('../src/web/viewport.ts')
  let releases=0
  const hold={lastChunkAt:1,inProgress:false,timer:42,schedule:ms=>{assert.equal(ms,0);releases++}}
  await finishImport(hold)
  await finishImport(hold)
  assert.equal(releases,1)
  hold.lastChunkAt=Date.now()
  const pending=finishImport(hold)
  hold.lastChunkAt+=1
  await pending
  assert.equal(releases,1)
  hold.inProgress=true
  await finishImport(hold)
  assert.equal(releases,1)
  const file='sheets/src/renderer/formula-stream-hold.ts'
  const src=transform(file,(f,s,r)=>sheetBrowserHooks(f,withSheets(f,s,r,''),r))
  assert.ok(src.indexOf('await zxFinishImport(hold)')>=0)
  assert.ok(src.indexOf('await zxFinishImport(hold)')<src.indexOf('onCalculationResultApplied(remaining)'))
  const app=transform('sheets/src/renderer/App.tsx',(f,s,r)=>sheetBrowserHooks(f,withSheets(f,s,r,''),r))
  assert.equal(app.match(/await zxWaitForSaveCalculation\(runtime, true\)/g)?.length,1)
})
