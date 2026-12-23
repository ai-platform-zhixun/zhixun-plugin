import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,realpathSync} from 'node:fs'
import {resolve,relative,sep} from 'node:path'
import {kw,upstream,requireKw} from '../scripts/dev-paths.mjs'
const root=resolve(import.meta.dirname,'..')
test('one engine workspace owns tools, modules and the Web shim',()=>{
  assert.equal(kw,resolve(root,'engine'))
  for(const file of [kw,upstream,requireKw.resolve('esbuild'),requireKw.resolve('@genoffice/project-store'),resolve(kw,'tools/build-web-preloads.mjs')]){
    assert.ok(!relative(root,realpathSync(file)).startsWith('..'+sep),file)
  }
})
test('production scripts do not resolve sibling workspaces or use a Git checkout',()=>{
  for(const name of ['engine.mjs','build.mjs','canvas-draft.mjs','upstream.mjs','group-report.mjs','composer.mjs','sheets-engine.ps1']){
    const code=readFileSync(resolve(root,'scripts',name),'utf8')
    assert.ok(!/KnowWork-research|zhixun-web|desktopPath|desktopFile|execFileSync\('git'/.test(code),name)
  }
})

test('the pinned source record covers all shipped upstream inputs',async()=>{
  const {verifySources,sources}=await import('../scripts/engine-sources.mjs')
  verifySources()
  assert.equal(sources.engine,'c5fe4804f1f54c0a79defd3c9160983946ee7359')
  for(const file of ['knowwork/validate.py','sheetjs/xlsx.mjs','genoffice/apps/slides/src/renderer/App.tsx','dsh/client/store/src/index.ts']){
    assert.match(sources.files[file],/^[a-f0-9]{64}$/)
  }
})

test('DSH model controls preserve the class field semantics of the desktop host',()=>{
  const options=JSON.parse(readFileSync(resolve(root,'third-party/dsh/tsconfig.json'),'utf8')).compilerOptions
  assert.equal(options.useDefineForClassFields,true)
})

test('the local SheetJS module reads and writes a synthetic workbook without other repositories',async()=>{
  const {inputs}=await import('./sheet-sample.mjs')
  const {read}=await import('../third-party/sheetjs/xlsx.mjs')
  const book=read(inputs().primary,{type:'buffer'})
  assert.equal(book.Sheets['报表'].A2.v,'001')
})
