import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {kw} from '../scripts/dev-paths.mjs'
import {FileChats,lookup} from '../src/web/chats.ts'

const {ProjectStore}=await import(pathToFileURL(join(kw,'packages/project-store/src/store.ts')))
const store=root=>new ProjectStore(root)
const signal=new AbortController().signal
const row=(kind,ext)=>({key:randomUUID()+'.'+ext,kind,name:'文件.'+ext})

test('file transcripts require matching membership and survive a restart without local material handles',async t=>{
  const root=await mkdtemp(join(tmpdir(),'zx-chat-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const s=row('sheets','xlsx'),p=row('slides','pptx')
  const files=new FileChats(root,store(root))
  const ids=files.request('sheets',s.key,'project:resolveChat',{filePath:null,sessionId:'book'})
  assert.throws(()=>files.request('slides',p.key,'project:resolveChat',{filePath:'/office/'+s.key}))
  assert.throws(()=>files.request('slides',p.key,'project:loadChat',ids))
  assert.throws(()=>files.request('sheets',s.key,'project:appendChat',{...ids,role:'system',text:'override'}))
  assert.throws(()=>files.request('sheets',s.key,'project:deleteChat',ids))
  assert.throws(()=>files.request('sheets',s.key,'project:appendChat',{...ids,projectId:'../x',role:'user',text:'x'}))
  files.request('sheets',s.key,'project:appendChat',{...ids,role:'user',text:'分区销售',attachments:[{path:'private'}]})
  files.request('sheets',s.key,'project:appendChat',{...ids,role:'assistant',text:'合计',tools:[{name:'read',summary:'已读',output:'private'}]})
  const restart=new FileChats(root,store(root))
  const messages=restart.request('sheets',s.key,'project:loadChat',ids)
  assert.equal(messages.length,2)
  assert.ok(!JSON.stringify(messages).includes('private'))
  assert.deepEqual(await lookup(restart,[p],[],{query:'合计'},signal),[])
  const hits=await lookup(restart,[p,s],[],{query:'合计'},signal)
  assert.equal(hits.length,1)
  assert.equal(hits[0].title,'分区销售')
  assert.ok(!JSON.stringify(hits).includes(s.key))
  assert.deepEqual(await lookup(restart,[p,s],[],{query:'private'},signal),[])
  assert.equal((await lookup(restart,[p,s],[],{key:hits[0].key},signal)).file.key,s.key)
  await assert.rejects(lookup(restart,[p],[],{key:hits[0].key},signal))
})
test('Word history rechecks the owning document and session; stale and cancelled results are rejected',async()=>{
  const file=row('docs','docx'),doc=file.key.slice(0,-5)
  const words=[{doc,session:'abc',title:'预算会议',updated:123}]
  const [hit]=await lookup(null,[file],words,{query:'预算'},signal)
  assert.equal((await lookup(null,[file],words,{key:hit.key},signal)).session,'abc')
  await assert.rejects(lookup(null,[file],[],{key:hit.key},signal))
  await assert.rejects(lookup(null,[file],words,{key:'../../private'},signal))
  await assert.rejects(lookup(null,[file],words,{query:'  '},signal))
  await assert.rejects(lookup(null,[file],words,{query:'预算'},AbortSignal.abort()))
})
