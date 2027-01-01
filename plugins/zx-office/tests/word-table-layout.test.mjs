import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { withWordTableGrid } from '../scripts/word-table-grid.mjs'
import { withWordTableCursors } from '../scripts/word-table-cursors.mjs'
import { withWordTableLayout } from '../scripts/word-table-layout.mjs'

const read = name => readFileSync(new URL('../engine/apps/docs/src/renderer/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
function patch(name, source=read(name)) {
  const path='/apps/docs/src/renderer/'+name
  const replace=(s,a,b)=>{
    assert.equal(s.split(a).length,2,'hook changed: '+a)
    return s.replace(a,()=>b)
  }
  for(const adapter of [withWordTableCursors,withWordTableGrid,withWordTableLayout])
    source=adapter(path,source,replace)
  return source
}
test('only Word geometry commits arm layout, drift fails closed',()=>{
  for (const file of ['editor/table-sizing.ts','editor/table-row-drag.ts']) assert.match(patch(file),/zxTableResize/)
  const app=patch('App.tsx')
  assert.match(app,/zxTableResize/)
  assert.match(app,/rowFillsSig/)
  assert.match(app,/tableReuse/)
  for(const [file,token] of [['App.tsx','const measured = measureSingleFlow'],['pagination-lines.ts','const { cuts, contentBottom, cells, forcedCuts } = rowCutYs(']])
    assert.throws(()=>patch(file,read(file).replace(token,'lost')),/hook changed/)
  assert.equal(withWordTableLayout('/apps/sheets/src/renderer/App.tsx','no'),'no')
})

test('row measurements have a bounded lifetime and recheck geometry, spans and content',()=>{
  const src=patch('pagination-lines.ts').split('// zx row sampling start')[1].split('// zx row sampling end')[0]
  let calls=0
  const {scope,open,readRow}=runInNewContext(stripTypeScriptTypes(src.replaceAll('export ',''))+'\n({scope:zxWithRows,open:zxTableScope,readRow:zxRowCuts})',
    {lineSampleFontEpoch:1,rowCutYs:()=>({id:++calls})})
  const table={}
  let span=false
  const cell={rowSpan:1,getBoundingClientRect:()=>({width:100})}
  const tr={closest:()=>table,querySelector:()=>span?cell:null,children:[cell],textContent:'same',dataset:{}}
  const sample=(h=18)=>readRow(tr,0,h,0,()=>0,1)
  const session=open(table)
  const stats=session.stats
  const run=fn=>scope(session,fn)
  run(()=>{
    const a=sample()
    assert.equal(sample(),a)
    assert.notEqual(sample(19),a)
    tr.textContent='edit'
    const b=sample(19)
    assert.notEqual(b.id,2)
    cell.getBoundingClientRect=()=>({width:112})
    assert.notEqual(sample(19),b)
    span=true
    assert.notEqual(sample(),sample())
  })
  assert.equal(stats.hits,1)
  span=false
  assert.throws(()=>run(()=>{sample();throw Error('stop')}),/stop/)
  assert.notEqual(sample(),sample())
})

test('defer only invalid page cuts with an actual follow-up, at most twice',()=>{
  const app=patch('App.tsx')
  const start=app.indexOf('const run = zxPending')
  const end=app.indexOf('      const {\n        blocks,\n        secList,\n        hfHs,\n        floats,',start)
  assert.ok(start>0 && end>start)
  const code=stripTypeScriptTypes('(function trial(){'+app.slice(start,end)+'return "publish"})()')
  const table={querySelector:()=>null,querySelectorAll:()=>Array(101)}
  const row={}
  function simulate(options={}) {
    const pending={table,epoch:5,stats:{corrections:0}}
    const calls=[]
    const ctx={
      zxPending:pending,dirty:1,obstaclesChanged:false,isPhasedContentPending:()=>false,
      viewMode:'print',readMode:false,colMode:'none',hasVertical:false,hasVAlign:false,
      mirrorMargins:false,mixedPaper:false,retrigger:[],timer:null,selfScheduled:false,
      pm:{contains:()=>true,querySelectorAll:()=>[table],classList:{remove:()=>{}}},
      editor:{view:{}},factor:1,zxTableScopeEpoch:()=>5,zxWithRows:(_,fn)=>fn(),
      measureFlow:()=>({floats:[],oversizeClips:[],blocks:[{el:table}],rowFills:[{row:0,targetPx:40}]}),
      rowFillsSig:()=> 'new',rowFillSig:'old',lastOut:{},outerTableRows:()=>[row],
      BlockIndex:class {firstAtTop(){return 0}},
      followUpAt:(reason,dirty)=>{assert.equal(reason,'rowFills');assert.equal(dirty,1);ctx.selfScheduled=true;ctx.timer=1},
      setRowFills:(_,fills)=>{assert.equal(fills[0].el,row);calls.push(fills[0].targetPx)},
      ...options,
    }
    return {ctx,calls,pending,result:runInNewContext(code,ctx)}
  }
  const trial=simulate()
  assert.equal(trial.result,undefined)
  assert.deepEqual(trial.calls,[40])
  assert.equal(trial.ctx.zxPending,trial.pending)
  assert.equal(trial.ctx.lastOut,null)
  assert.equal(trial.pending.stats.corrections,1)
  for (const opts of [
    {rowFillSig:'new'},{dirty:null},{followUpAt:()=>{}},{zxTableScopeEpoch:()=>6},
    {readMode:true},{hasVertical:true},{isPhasedContentPending:()=>true},{retrigger:['width']},
    {pm:{contains:()=>true,querySelectorAll:()=>[table,table]}},{outerTableRows:()=>[]},
    {zxPending:{table,epoch:5,stats:{corrections:2}}},{zxPending:null}
  ]){
    const test=simulate(opts)
    assert.equal(test.result,'publish')
    assert.deepEqual(test.calls,[])
    assert.equal(test.ctx.zxPending,null)
  }
  assert.ok(app.includes('flushPaginationRef.current = (fresh = false) => {\n      zxPending = null'))
  assert.ok(app.includes('zxPending = null\n      if (fastIndex === null)'))
})
