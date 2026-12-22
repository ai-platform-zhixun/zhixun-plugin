import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {sheetChanges,sheetMarks} from '../src/sheet-changes.ts'
import {slideChanges,slideLocation,slideMarks} from '../src/slide-changes.ts'
import {chooseSlideDraft} from '../src/slides-recovery.ts'
import {writingFailure,writingNotice} from '../src/writing.ts'

test('Only confirmed discard consumes a PPT draft, with both paths rechecked',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'zx-recovery-'))
  try{
    const source=join(dir,'source.pptx'),draft=join(dir,'draft.pptx')
    const original=Buffer.from('saved')
    await writeFile(source,original)
    await writeFile(draft,'new')
    const choose=ask=>chooseSlideDraft(source,draft,original,false,ask)
    for(const answer of [{canceled:true,response:1},{},{response:2}]){
      assert.equal(await choose(async()=>answer),null)
      assert.equal(await readFile(draft,'utf8'),'new')
    }
    const restored=await choose(async q=>{
      assert.equal(q.message,'source.pptx')
      return {response:0}
    })
    assert.equal(restored.bytes.toString(),'new')
    assert.ok(restored.recovered)
    await assert.rejects(choose(async()=>{await writeFile(draft,'newer');return {response:1}}),/副本已更新/)
    await assert.rejects(choose(async()=>{await writeFile(source,'external');return {response:0}}),/原文件已更新/)
    assert.equal(await readFile(draft,'utf8'),'newer')
    await writeFile(source,original)
    assert.deepEqual(await choose(async()=>({response:1})),{bytes:original,recovered:false})
    await assert.rejects(readFile(draft),{code:'ENOENT'})
    assert.deepEqual(await readFile(source),original)
  }finally{await rm(dir,{recursive:true,force:true})}
})

test('Slide insertion preserves identity, edits follow a reordered shape and deletion has no target',()=>{
  const page=(partPath,text,sourceId='x')=>({partPath,nodes:[{type:'shape',sourceId,durableId:'title',text:{lines:[{runs:[{text}]}]}}]})
  const head='前文'.repeat(80)
  const [late]=slideChanges([page('p',head+'甲')],[page('p',head+'乙')])
  assert.equal(late.before,head+'甲')
  assert.equal(late.after,head+'乙')
  const a=page('first','old'),b=page('second','two'),c=page('third','added')
  const changed=page('first','new','y')
  const edits=slideChanges([a,b],[c,changed,b])
  assert.deepEqual(edits.map(e=>e.kind),['新增页','修改对象'])
  assert.equal(edits[1].before,'old')
  assert.equal(edits[1].after,'new')
  assert.deepEqual(slideLocation([b,c,changed],edits[1]),{index:2,ids:['y']})
  assert.equal(slideLocation([b,c],edits[1]),null)
  assert.equal(slideLocation([a],slideChanges([a,b],[a])[0]),null)
  const pages=[{...a,partPath:'ppt/slides/slide3.xml'},b]
  const ops=[{target:{slide:'s_3',el:'title'}},{target:{slide:1,el:'x'}}]
  assert.deepEqual(slideMarks(pages,{ops}).map(m=>m.part),['ppt/slides/slide3.xml','second'])
  assert.deepEqual(slideMarks(pages,{ops,dry_run:true}),[])
})

test('Contiguous sheet marks coalesce before capping sparse regions',()=>{
  const group=addresses=>sheetMarks(addresses.map(address=>({sheet:'预算',address})))
  const rows=Array.from({length:150},(_,i)=>i+1)
  assert.deepEqual(group(rows.flatMap(n=>['Z'+n,'AA'+n])).map(m=>m.range),['Z1:AA150'])
  const sparse=group(rows.map(n=>'C'+2*n))
  assert.equal(sparse.length,100)
  assert.match(sparse[0].label,/150.*100/)
})

test('Spreadsheet details preserve 0, formula and sheet identity without marking gaps',()=>{
  const changes=sheetChanges({
    cellChanges:['A2','C2'].map(address=>({address,sheetId:'s',before:{value:0},after:{value:0,formula:'=B2*3'}})),
    formatChanges:[{sheetId:'s',range:'C2',label:'加粗'}],structuralChanges:[],sheetRenames:[]
  },()=> "Q1's")
  assert.deepEqual(changes[0],{sheetId:'s',sheet:"Q1's",label:'A2',address:'A2',before:'0',after:'=B2*3'})
  assert.deepEqual(sheetMarks(changes).map(m=>m.range),['A2','C2'])
})

test('Word errors identify the failure without printing provider details',()=>{
  assert.match(writingFailure('HTTP 403 secret'),/权限/)
  assert.match(writingFailure('模型响应提前中断'),/连接中断/)
  assert.match(writingFailure('HTTP 429'),/请求受限/)
  assert.match(writingFailure('timeout'),/超时/)
  assert.equal(writingFailure('error'),writingNotice.invalid)
  assert.doesNotMatch(writingFailure('timeout secret'),/secret/)
})
