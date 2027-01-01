import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {javaArea} from '../src/web/java-area.ts'
import * as entry from '../src/web/host.mjs'

test('enterprise file capability must exist and stay bound to the host',()=>{
  assert.throws(()=>entry.fileCapability({},true),/文件/)
  const files={request(){return this===files}}
  assert.equal(entry.fileCapability({workspaceFiles:files},true)(),true)
  assert.equal(entry.fileCapability({},false),undefined)
})
const sha=b=>createHash('sha256').update(b).digest('hex')
for (const mode of ['lost','conflict','unknown','revoked']) test('file commit '+mode,async()=>{
  const id=randomUUID(),bytes=Buffer.from('version two')
  const v1={id,version:1,digest:sha('one'),name:'demo.docx'}
  let allowed=true,writes=0,request
  const area=javaArea(async path=>{
    const url=new URL(path,'https://example.org/')
    if(url.pathname==='/area/commit'){
      writes++
      request=url.searchParams.get('requestId')
      assert.ok(request)
      if(mode==='revoked')allowed=false
      if(mode==='conflict')return {accepted:false,item:v1}
      throw Error('connection closed')
    }
    assert.equal(url.pathname,'/area/status')
    assert.ok(request)
    assert.equal(url.searchParams.get('requestId'),request)
    assert.equal(url.searchParams.get('id'),id)
    return {accepted:mode==='lost',item:{...v1,version:2,digest:sha(bytes)}}
  })
  area.bind('draft',v1)
  const save=()=>area.commit('draft',bytes,()=>allowed)
  if(mode==='lost'){await save();await save()}
  else await assert.rejects(save,mode==='conflict'?/冲突/:/确认|失效/)
  assert.equal(writes,1)
})
