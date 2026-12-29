import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {quarterly} from '../src/quarterly-files.mjs'
test('Quarterly validates the request before accessing local materials',async t=>{
 const root=await mkdtemp(join(tmpdir(),'hr-test-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 for(const payload of [{action:'query',path:'C:/unsafe'},{action:'open'}, {action:'download',id:'..'}, {action:'fill',name:'x'}]){
  await assert.rejects(quarterly({op:'quarterly',...payload},root),/请求/)
 }
 for(const action of ['query','fill','template'])await assert.rejects(quarterly({op:'quarterly',action},root),/本机/)
})
test('ID accepts no user path',async()=>{
 await assert.rejects(quarterly({op:'quarterly',action:'download',id:'a'.repeat(32)}),/重新/)
})
