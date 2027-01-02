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
