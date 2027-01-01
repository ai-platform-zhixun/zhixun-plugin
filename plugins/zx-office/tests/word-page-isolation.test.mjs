import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { withWordTableLayout } from '../scripts/word-table-layout.mjs'
import { withWordPageIsolation } from '../scripts/word-page-isolation.mjs'

const read = name => readFileSync(new URL('../engine/apps/docs/src/renderer/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
function patch(name, source=read(name)) {
  const path='/apps/docs/src/renderer/'+name
  const replace=(s,a,b)=>{
    assert.equal(s.split(a).length,2,'hook changed: '+a)
    return s.replace(a,()=>b)
  }
  return withWordPageIsolation(path,withWordTableLayout(path,source,replace),replace)
}
test('Word isolation requires both KW hooks and the table adapter',()=>{
  for(const [name,token] of [['App.tsx','const dirtyPage = pageOfY'],['pagination-measure.ts','const blockEls = new Set<HTMLElement>()']]){
    assert.match(patch(name),/zxPrefix/)
    assert.throws(()=>patch(name,read(name).replace(token,'lost')),/hook changed/)
  }
  assert.equal(withWordPageIsolation('/apps/sheets/src/renderer/App.tsx','no'),'no')
})

test('only the first pending same-table correction can share a zoom cycle within budget',()=>{
  const app=patch('App.tsx')
  const start=app.indexOf('const zxTry = zxPending')
  assert.ok(start>0)
  const code=app.slice(start,app.indexOf('// zx correction end',start))
  const invoke=runInNewContext(`(elapsed,corrections,same=true,dirtyFrom=4,timer=7)=>{
    let passes=0, cleared=0, fastEdits=null
    const dirty=4, selfScheduled=true, lastPassAt=0, zxBoundaryIndex=3, swapZoom=true
    const performance={now:()=>elapsed}, window={clearTimeout:id=>cleared=id}
    let zxPending={stats:{corrections}}, zxPublished={run:zxPending}
    const remeasurePass=()=>{passes++;if(!same)zxPending=null}
    ${code}
    return [passes,cleared].join(',')
  }`)
  assert.equal(invoke(33,1),'2,7')
  for(const args of [[40,1],[31,2],[32,1,false],[32,1,true,2],[32,1,true,4,null]])
    assert.equal(invoke(...args),'1,0')
})
test('prefix requires identical nodes, layout, font epoch and hard boundary, with independent raw copies',()=>{
  const code=patch('pagination-measure.ts').split('// zx prefix start')[1].split('// zx prefix end')[0]
  const {zxCanReuse,zxCopy}=runInNewContext(stripTypeScriptTypes(code.replaceAll('export ',''))+';({zxCanReuse,zxCopy})')
  const el={},heading={},node={}
  const snapshot={heading,epoch:1,width:700,top:321,items:[{el,node,style:'left'}]}
  const same={...snapshot,items:[{el,node,style:'left'}]}
  assert.equal(zxCanReuse(snapshot,same),true)
  for(const change of [{epoch:2},{heading:{}},{width:701},{top:320},{items:[]},
    ...[{el:{}},{node:{}},{style:'right'}].map(diff=>({items:[{...same.items[0],...diff}]}))]){
    assert.equal(zxCanReuse(snapshot,{...same,...change}),false)
  }
  const b={el,height:30,shadowScrape:{breakBefore:true}}
  const copy=zxCopy(b)
  copy.shadowScrape.breakBefore=false
  copy.height=60
  assert.equal(b.height,30)
  assert.equal(b.shadowScrape.breakBefore,true)
  assert.equal(copy.el,el)
})

test('only an exact return to a still live document can restore page cuts and split fills',()=>{
  const app=patch('App.tsx')
  // PM inserts an empty separator image next to non-editable content.
  // Treating it as document media disables history on plain tables.
  assert.ok(app.includes('img:not(.ProseMirror-separator)'))
  const code=app.split('// zx restore start')[1].split('// zx restore end')[0]
  const canRestore=runInNewContext(stripTypeScriptTypes(code)+';zxCanRestore')
  const table={},other={},doc={eq:d=>d===doc}
  const snap={table,doc,epoch:2,width:800,blocks:[{el:table},{el:other}],gaps:[{pos:4},{el:other}]}
  const pm={contains:e=>e===table||e===other,getBoundingClientRect:()=>({width:800})}
  assert.equal(canRestore(snap,pm,doc,2),true)
  for(const diff of [{width:799},{epoch:1},{blocks:[{el:{}}]},{gaps:[{el:{}}]},{gaps:undefined}]){
    assert.equal(canRestore({...snap,...diff},pm,doc,2),false)
  }
  assert.equal(canRestore(snap,pm,{},2),false)
})

test('restore exact cell gap positions only when the inverse document was verified',()=>{
  const app=patch('App.tsx')
  const code=app.slice(app.indexOf('if (prefixReuse.restored && prior?.gaps)'),app.indexOf('setPageGaps(editor.view, gaps,'))
  const apply=runInNewContext('(prefixReuse,prior,zxLatest,gaps)=>{'+code+'return gaps}')
  const prior={gaps:[{pos:12,kind:'cell',metrics:{marginBottom:48}}]}
  const changed={pos:13,kind:'cell',metrics:{marginBottom:245}}
  for (const restored of [true,false]){
    const latest={}
    const gaps=apply({restored},prior,latest,[changed])
    assert.deepEqual(gaps,restored?prior.gaps:[changed])
    assert.deepEqual(latest.gaps,gaps)
    assert.notEqual(latest.gaps,gaps)
  }
})

test('only an unchanged hard break can advance the normal KW lookback',()=>{
  const app=patch('App.tsx')
  const code=app.slice(app.indexOf('const hard = zxBoundaryIndex'),app.indexOf('for (let p = hard ? dirtyPage'))
  const eligible=runInNewContext('(zxBoundaryIndex,d,blocks,lastPre,dirtyPage)=>{'+code+'return !!hard}')
  const heading={breakBefore:true,top:1284.986666666667}
  const pages=[{}, {start:1284.9866666666667}]
  assert.ok(eligible(1,2,[{},heading],pages,1))
  assert.ok(!eligible(1,1,[{},heading],pages,1))
  for(const diff of [{breakBefore:false},{breakBeforeBr:true},{top:1285.1}]){
    assert.ok(!eligible(1,2,[{},{...heading,...diff}],pages,1))
  }
})
