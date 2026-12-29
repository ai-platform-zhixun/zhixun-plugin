import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,mkdir,rm,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {quarterlyRequest} from '../src/quarterly-report.ts'
import {resolveFile} from '../src/catalog.ts'

test('Word serves no library without local enrollment, rejects paths and expired grants',async t=>{
 const root=await mkdtemp(join(tmpdir(),'zx-quarter-office-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 const profile=join(root,'profile')
 await mkdir(profile)
 const ask=(op,id)=>quarterlyRequest(profile,{op,id},root)
 assert.equal(await ask('quarterlyTemplate'),null)
 await assert.rejects(ask('quarterlyBlank'))
 for(const id of ['../secret','C:\\test.docx',undefined,'','x'.repeat(32)])await assert.rejects(ask('quarterlyOpen',id))
 const id='a'.repeat(32)
 const folder=join(root,'Documents','智询','人力数据报送',id)
 await mkdir(folder,{recursive:true})
 await writeFile(join(folder,'notes.docx'),'unapproved')
 await assert.rejects(ask('quarterlyOpen',id))
 await rm(join(folder,'notes.docx'))
 const target=join(folder,'证券公司人力资源季度报告.docx')
 await writeFile(target,Buffer.from('PK\x03\x04some document'))
 const row=await ask('quarterlyOpen',id)
 assert.equal(row.kind,'docs')
 assert.equal(resolveFile(profile,'docs',row.key),target)
 assert.throws(()=>resolveFile(profile,'docs',row.key))
 assert.equal((await readFile(target)).length,17)
})
