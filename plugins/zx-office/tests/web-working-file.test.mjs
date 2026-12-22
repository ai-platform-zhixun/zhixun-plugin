import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,readFile,writeFile,rm,readdir,rename,link} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {workingFile,recoverPublication,documentBytes} from '../src/web/working-file.ts'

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
  const edit=await workingFile(root,row.key,()=>valid,store)
  return {edit,file,dir,rows,revoke:()=>{valid=false},path:row=>join(root,row.key,row.key)}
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
