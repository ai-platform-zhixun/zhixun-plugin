import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,readFile,writeFile,rm,readdir,rename,link} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {workingFile,recoverPublication,documentBytes,recoverEdits} from '../src/web/working-file.ts'

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'zx-work-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  let valid=true
  const rows=[]
  const store=async(bytes,name,allowed)=>{
    if(!allowed())throw Error('expired')
    const key=randomUUID()+'.docx'
    const row={key,name,kind:'docs'}
    await mkdir(join(root,key))
    await writeFile(join(root,key,key),bytes)
    await writeFile(join(root,key,'meta.json'),JSON.stringify(row))
    rows.push(row)
    return row
  }
  const row=await store('first','计划.docx',()=>true)
  const dir=join(root,row.key),file=join(dir,row.key)
  const restore=async(bytes,name)=>store(bytes,name,()=>true)
  const edit=await workingFile(root,row.key,()=>valid,store,restore)
  return {edit,file,dir,rows,restore,revoke:()=>{valid=false},path:row=>join(root,row.key,row.key)}
}

test('writes are private until approved and repeated saves advance the baseline',async t=>{
  const {edit,file,dir}=await fixture(t)
  assert.notEqual(file,edit.path)
  for(const text of ['second','third']){
    await writeFile(edit.path,text)
    assert.notEqual(await readFile(file,'utf8'),text)
    await edit.publish()
    assert.equal(await readFile(file,'utf8'),text)
    assert.equal(await edit.inspect(),null)
  }
  await edit.close()
  assert.equal((await readdir(dir)).length,2)
})

test('same size external change forks saves, subsequent saves follow that copy',async t=>{
  const {edit,file,rows,path}=await fixture(t)
  await writeFile(file,'other')
  assert.ok((await edit.inspect()).stamp)
  await writeFile(edit.path,'mine')
  await edit.publish()
  const state=await edit.inspect()
  assert.equal(state.copy.key,rows[1].key)
  await writeFile(edit.path,'mine again')
  await edit.publish()
  assert.equal(await readFile(file,'utf8'),'other')
  assert.equal(await readFile(path(rows[1]),'utf8'),'mine again')
  assert.equal(rows.length,2)
  await writeFile(path(rows[1]),'edited elsewhere')
  await writeFile(edit.path,'third')
  await edit.publish()
  assert.equal(await readFile(path(rows[1]),'utf8'),'edited elsewhere')
  assert.equal(await readFile(path(rows[2]),'utf8'),'third')
  await edit.close()
})

test('a vanished file can be saved as a separate item even without polling',async t=>{
  const {file,edit,rows,path}=await fixture(t)
  await rename(file,file+'.away')
  await writeFile(edit.path,'mine')
  await edit.publish()
  assert.equal(await readFile(path(rows[1]),'utf8'),'mine')
  assert.equal((await edit.inspect()).missing,true)
  await assert.rejects(readFile(file),{code:'ENOENT'})
  await edit.close()
})

test('revocation and closed sessions cannot publish or fork',async t=>{
  const {edit,file,revoke,rows}=await fixture(t)
  await writeFile(edit.path,'mine')
  revoke()
  await assert.rejects(edit.publish())
  await edit.close()
  await assert.rejects(edit.publish())
  assert.equal(await readFile(file,'utf8'),'first')
  assert.equal(rows.length,1)
})

test('recovery restores an interrupted replacement and recognizes a completed link',async t=>{
  const {dir,file,rows,edit}=await fixture(t)
  const prior=join(dir,'.prior'),next=join(dir,'.next')
  await rename(file,prior)
  await recoverPublication(dir,rows[0].key)
  assert.equal((await documentBytes(file)).toString(),'first')
  await rename(file,prior)
  await writeFile(next,'second')
  await link(next,file)
  await recoverPublication(dir,rows[0].key)
  assert.equal((await documentBytes(file)).toString(),'second')
  await edit.close()
  assert.equal((await readdir(dir)).length,2)
})

test('a linked replacement cannot expose or overwrite another file',async t=>{
  const {edit,file,rows,path}=await fixture(t)
  const other=file+'.other'
  await writeFile(other,'private')
  await rm(file)
  await link(other,file)
  await assert.rejects(documentBytes(file))
  await writeFile(edit.path,'mine')
  await edit.publish()
  assert.equal(await readFile(other,'utf8'),'private')
  assert.equal(await readFile(path(rows[1]),'utf8'),'mine')
  await edit.close()
})

test('failed copy publication does not acknowledge a save or discard the editor bytes',async t=>{
  const {edit,file,dir,rows}=await fixture(t)
  await edit.close()
  const retry=await workingFile(join(dir,'..'),rows[0].key,()=>true,async()=>{throw Error('storage unavailable')})
  await writeFile(retry.path,'my pending changes')
  await writeFile(file,'external')
  await assert.rejects(retry.publish(),/storage unavailable/)
  assert.equal(await readFile(retry.path,'utf8'),'my pending changes')
  assert.equal(await readFile(file,'utf8'),'external')
  assert.equal((await retry.inspect()).copy,undefined)
  await retry.close()
})

test('preview reads only the published copy within its own byte limit',async t=>{
  const {edit,file}=await fixture(t)
  await writeFile(edit.path,'pending')
  await assert.rejects(documentBytes(file,4),/文档不可用/)
  assert.equal((await documentBytes(file,5)).toString(),'first')
  await edit.close()
})

test('save as publishes one separate document, leaves the old one intact and redirects follow-up writes',async t=>{
  const {edit,file,rows,path}=await fixture(t)
  const request=randomUUID()
  await edit.saveAs({op:'begin',request,name:'第二版.docx'})
  assert.equal(rows.length,1)
  await assert.rejects(edit.saveAs({op:'begin',request:randomUUID(),name:'竞争.docx'}))
  await writeFile(edit.path,'updated')
  await edit.publish()
  await assert.rejects(edit.saveAs({op:'finish',request:randomUUID()}))
  const row=await edit.saveAs({op:'finish',request})
  assert.equal(row.name,'第二版.docx')
  assert.equal(await readFile(path(row),'utf8'),'updated')
  await writeFile(edit.path,'newer')
  await edit.publish()
  assert.equal(rows.length,2)
  assert.equal(await readFile(path(row),'utf8'),'newer')
  assert.equal(await readFile(file,'utf8'),'first')
  await edit.close()
})

test('cancel, invalid names, clean copy and revoked access',async t=>{
  const {edit,rows,path,revoke}=await fixture(t)
  const request=randomUUID()
  for(const name of ['../文.docx','wrong.xlsx','计划.docx','NUL.docx',' .docx','a'.repeat(165)+'.docx'])
    await assert.rejects(edit.saveAs({op:'begin',request,name}))
  await edit.saveAs({op:'begin',request,name:'副本.docx'})
  await edit.saveAs({op:'cancel',request})
  assert.equal(rows.length,1)
  await edit.saveAs({op:'begin',request,name:'副本.docx'})
  const copy=await edit.saveAs({op:'finish',request})
  assert.equal(await readFile(path(copy),'utf8'),'first')
  await edit.saveAs({op:'begin',request:randomUUID(),name:'再存.docx'})
  revoke()
  await assert.rejects(edit.publish())
  assert.equal(rows.length,2)
  await edit.close()
})

test('named save fails without publishing to the old file, cancellation allows a fresh retry',async t=>{
  const {edit,file,dir,rows}=await fixture(t)
  await edit.close()
  let fail=true
  const retry=await workingFile(join(dir,'..'),rows[0].key,()=>true,async(bytes,name)=>{
    if(fail)throw Error('full')
    const key=randomUUID()+'.docx'
    await mkdir(join(dir,'..',key))
    await writeFile(join(dir,'..',key,key),bytes)
    return {key,name,kind:'docs'}
  })
  t.after(()=>retry.close())
  await writeFile(retry.path,'my only unsaved copy')
  const request=randomUUID()
  await retry.saveAs({op:'begin',request,name:'保留稿.docx'})
  await assert.rejects(retry.publish(),/full/)
  await assert.rejects(retry.saveAs({op:'cancel',request:randomUUID()}))
  await retry.saveAs({op:'cancel',request})
  assert.equal(await retry.inspect(),null)
  assert.equal(await readFile(retry.path,'utf8'),'my only unsaved copy')
  assert.equal(await readFile(file,'utf8'),'first')
  fail=false
  const second=randomUUID()
  await retry.saveAs({op:'begin',request:second,name:'新副本.docx'})
  const [,copy]=await Promise.all([retry.publish(),retry.saveAs({op:'finish',request:second})])
  assert.equal(await readFile(join(dir,'..',copy.key,copy.key),'utf8'),'my only unsaved copy')
  assert.equal(await readFile(file,'utf8'),'first')
})

import {checkpoint} from '../scripts/linux-checkpoint.mjs'
import fs from 'node:fs'
import path from 'node:path'

const tick=(edit,bytes)=>checkpoint(fs,path,edit.path,out=>writeFile(out,bytes))

test('disconnect keeps the last completed checkpoint separate, even after session expiry',async t=>{
  const {edit,file,rows,revoke,path:rowPath}=await fixture(t)
  await tick(edit,'recover me')
  await assert.rejects(checkpoint(fs,path,edit.path,async out=>{
    await writeFile(out,'partial')
    throw Error('interrupted')
  }))
  revoke()
  await assert.rejects(edit.discard())
  await edit.close()
  assert.equal(rows.length,2)
  assert.match(rows[1].name,/计划-恢复-.*\.docx$/)
  assert.equal(await readFile(rowPath(rows[1]),'utf8'),'recover me')
  assert.equal(await readFile(file,'utf8'),'first')
})

test('restart consumes abandoned drafts once and leaves unrelated directories untouched',async t=>{
  const {edit,dir,rows,restore}=await fixture(t)
  await tick(edit,'draft')
  await mkdir(join(dir,'.editing-other'))
  await recoverEdits(dir,rows[0].key,restore)
  await recoverEdits(dir,rows[0].key,restore)
  assert.equal(rows.length,2)
  assert.deepEqual((await readdir(dir)).sort(),['.editing-other',rows[0].key,'meta.json'])
})

test('save and explicit discard invalidate late checkpoint writes',async t=>{
  for(const action of ['publish','discard']){
    const {edit,rows}=await fixture(t)
    await tick(edit,'stale')
    await checkpoint(fs,path,edit.path,async out=>{
      await writeFile(out,'raced')
      await edit[action]()
    })
    await edit.close()
    assert.equal(rows.length,1)
  }
})

test('new edits after save can be recovered and failed conversion can be retried',async t=>{
  const {edit,dir,rows,restore}=await fixture(t)
  await edit.publish()
  await tick(edit,'later')
  await assert.rejects(recoverEdits(dir,rows[0].key,async()=>{throw Error('disk full')}))
  await recoverEdits(dir,rows[0].key,restore)
  assert.equal(rows.length,2)
})
