import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {runInNewContext} from 'node:vm'
import {withWordPagination} from '../scripts/word-pagination.mjs'
import {withWordLayoutMetrics, zxChineseLift, zxBorderDelta, zxMeasureBorders, zxCellChildren} from '../scripts/word-layout-metrics.mjs'

test('column handles never add a trailing paragraph to split-cell geometry',()=>{
  const child=(type,bottom)=>({classList:{contains:v=>v===type},bottom})
  const text=child('paragraph',75.69)
  const empty=child('empty',100)
  const handle=child('column-resize-handle',98.5)
  const content=[text,empty]
  assert.equal(zxCellChildren(content),content)
  const live=[text,handle]
  assert.deepEqual(zxCellChildren(live),[text])
  assert.deepEqual(zxCellChildren([text,empty,handle]),content)
  assert.deepEqual(zxCellChildren([handle,text]),[handle,text])
  assert.deepEqual(live,[text,handle])
  assert.deepEqual(zxCellChildren([]),[])
})

test('Chinese fallback is gated by the source face, CJK coverage and automatic spacing',()=>{
  for (const face of ['ＭＳ 明朝','MS Mincho']) {
    assert.equal(zxChineseLift(face,'办公数据核对','auto'),true)
    for(const text of ['公数据核','東京の明朝体','中文','A123','한글']) assert.equal(zxChineseLift(face,text,null),false)
    for(const rule of ['exact','atLeast']) assert.equal(zxChineseLift(face,'办公',rule),false)
  }
  for(const face of [null,'宋体','SimSun','Microsoft YaHei','宋体-简','Arial']) assert.equal(zxChineseLift(face,'办公',null),false)
})
test('fractional edges use measured width with stable integer fallback and nil edges',()=>{
  assert.equal(zxBorderDelta(0,0),'0px')
  assert.equal(zxBorderDelta(2/3,1),'calc(0.666667px - var(--zx-border-1,1px))')
  assert.equal(zxBorderDelta(2,2),'calc(2px - var(--zx-border-2,2px))')
  const vars=new Map()
  let reads=0,removed=0
  const element=()=>({style:{},append(){},remove(){removed++}})
  const doc={createElement:element,documentElement:{append(){},style:{setProperty:(k,v)=>vars.set(k,v)}}}
  zxMeasureBorders(doc,e=>{reads++;return {borderTopWidth:parseInt(e.style.borderTop)*2/3+'px'}})
  assert.equal(vars.get('--zx-border-1'),2/3+'px')
  assert.equal(vars.get('--zx-border-2'),4/3+'px')
  assert.equal(removed,1)
  assert.ok(reads<=16)
})
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,()=>b)}
test('a new split must fit the first complete line and its bottom border',()=>{
  const path='/apps/docs/src/renderer/pagination-slices.ts'
  const src=readFileSync(new URL('../engine'+path,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const patched=withWordLayoutMetrics(path,src,replace)
  const part=patched.slice(patched.indexOf('const childAfter = (c:'),patched.indexOf('/**\n * Place a table (row-level'))
  const split=runInNewContext(stripTypeScriptTypes(part.replace('export function planRowSplit','function planRowSplit'))+'\nplanRowSplit')
  const cell={lines:[[5,19.667],[30.156,44.823]],childBox:[[0.333,50.646]],childOf:[0,0],paraOf:[0,0],alignDy:0,alignFrac:0}
  const plan=room=>split({height:50.979,cells:[cell]},room,864,()=>817,false)
  assert.equal(plan(25.729),'nofit')
  assert.ok(plan(26).rules.length>0)
  assert.equal(plan(50.9).rules.length,0)
})
test('pinned hooks are unique and missing hooks stop the build',()=>{
  for(const name of ['text-layout/open-document.ts','editor/extensions.ts','pagination-lines.ts','pagination-slices.ts','App.tsx']){
    const path='/apps/docs/src/renderer/'+name
    const src=readFileSync(new URL('../engine'+path,import.meta.url),'utf8').replaceAll('\r\n','\n')
    const result=withWordLayoutMetrics(path,withWordPagination(path,src,replace),replace)
    if(name==='App.tsx')assert.match(result,/setRowFills\(editor.view, \[\]\)/)
    assert.notEqual(result,src)
    if(name==='pagination-lines.ts')assert.match(result,/const childBox = Array.from\(zxCellChildren\(cell.children\)/)
    assert.throws(()=>withWordLayoutMetrics(path,'',replace))
    if(name==='editor/extensions.ts')assert.equal((result.match(/zxBorderDelta\(borderTruePx/g)||[]).length,4)
  }
  assert.equal(withWordLayoutMetrics('/apps/sheets/src/renderer/App.tsx','unchanged',replace),'unchanged')
})
