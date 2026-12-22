import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {pages,titles,slideExamples,slideRequest} from '../src/home-tasks.ts'
import {delivery} from '../src/word-delivery.ts'
import {resolveFile} from '../src/catalog.ts'

test('Office navigation contains the home and three editors only',()=>{
  assert.deepEqual(pages.map(page=>titles[page]),['办公首页','文字','表格','演示'])
})

test('Presentation examples draft a request without adding defaults',()=>{
  assert.equal(slideExamples.length,4)
  for(const [index,[name]] of slideExamples.entries()){
    const body=slideRequest(index)
    assert.ok(body.includes(name))
    assert.doesNotMatch(body,/经营班子|4 页|参考材料/)
  }
})

test('Only the intended editor can open a one-time workbook or slides handoff',async()=>{
  const root=await mkdtemp(join(tmpdir(),'zx-office-files-'))
  try{
    for(const [kind,ext] of [['sheets','xlsx'],['slides','pptx']]){
      const file=join(root,'测试.'+ext)
      const bytes=Buffer.from([80,75,3,4,9])
      await writeFile(file,bytes)
      const services={sessionQuery:{readEvent:async()=>({target:{type:'deliverables/presented',data:{files:[{path:file}]}},session:{cwd:root}})},
        workspaceFiles:{stat:async()=>({absolutePath:file})}}
      const open=op=>delivery({get:id=>services[id]},root,{op,session:'s',seq:12,index:0},AbortSignal.timeout(3000))
      const grant=await open('delivery')
      assert.ok(!grant.path&&grant.kind===kind)
      assert.throws(()=>resolveFile(root,kind==='sheets'?'slides':'sheets',grant.key))
      const copy=resolveFile(root,kind,grant.key)
      assert.notEqual(copy,file)
      assert.throws(()=>resolveFile(root,kind,grant.key))
      await writeFile(copy,'edited')
      assert.deepEqual(await readFile(file),bytes)
      assert.equal((await open('delivery')).changed,true)
      assert.deepEqual(await readFile(resolveFile(root,kind,(await open('original')).key)),bytes)
    }
  }finally{await rm(root,{recursive:true,force:true})}
})

test('Markdown handoff uses the captured version and rejects malformed source data',async()=>{
  const root=await mkdtemp(join(tmpdir(),'zx-office-markdown-'))
  try{
    const file=join(root,'材料.md')
    const services={sessionQuery:{readEvent:async()=>({target:{type:'deliverables/presented',data:{files:[{path:file}]}},session:{cwd:root}})},
      workspaceFiles:{stat:async()=>({absolutePath:file})}}
    const open=(op,seq)=>delivery({get:id=>services[id]},root,{op,session:'s',seq,index:0},AbortSignal.timeout(3000))
    await writeFile(file,'# 经营情况\n- 汇总')
    await open('capture',5)
    await writeFile(file,Buffer.from([255]))
    assert.equal((await open('delivery',5)).text,'# 经营情况\n- 汇总')
    await assert.rejects(open('delivery',6))
  }finally{await rm(root,{recursive:true,force:true})}
})
