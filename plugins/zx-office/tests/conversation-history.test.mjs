import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {mkdtemp,mkdir,writeFile,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {conversationHistory} from '../src/conversation-history.ts'
import {resolveFile} from '../src/catalog.ts'
import {WordHistory} from '../src/history-store.ts'

async function history(t){
  const profile=await mkdtemp(join(tmpdir(),'zx-lookup-'))
  t.after(()=>rm(profile,{recursive:true,force:true,maxRetries:5}))
  const owned=new Map()
  const host={get:key=>({
    workspaceRegistry:{resolveByPath:async()=>({id:'docs'})},
    sessionController:{list:async()=>({items:[...owned.keys()].map(sessionId=>({sessionId,projections:{values:{title:'复核合同'}}}))})},
  })[key]}
  const words={ownedDocuments:()=>owned,assertMember:(_,id)=>assert.ok(owned.has(id))}
  const call=(op,data={},signal=AbortSignal.timeout(5000))=>conversationHistory(profile,host,words,{op,...data},signal)
  const search=(query,extra)=>call('historySearch',{query,...extra})
  const open=(key,extra)=>call('historyOpen',{key,...extra})
  return {profile,owned,search,open,call}
}

test('Word resolves a specific session on a file outside recents, rejects stale identity, edits and revoked ownership',async t=>{
  const {profile,owned,search,open,call}=await history(t)
  const file=join(profile,'合成合同.docx')
  await writeFile(file,'test bytes')
  const info=await stat(file,{bigint:true})
  const identity=[info.dev,info.ino,info.birthtimeNs].join('-')
  const digest=createHash('sha256').update('test bytes').digest('hex')
  const store=new WordHistory(join(profile,'zx-versions.sqlite'))
  const doc=store.document(identity,digest)
  store.remember(identity,file,digest)
  store.close()
  const a=randomUUID(),b=randomUUID()
  for(const session of [a,b])owned.set(session,{workspace:'docs',session,doc})
  assert.deepEqual(await call('historyIds'),[a,b])
  assert.equal((await search('复核')).length,2)
  const hits=await search('合成合同.docx')
  assert.equal(hits.length,2)
  assert.ok(!JSON.stringify(hits).includes(profile))
  const target=await open(b,{path:'not-a-file.docx'})
  assert.equal(target.session,b)
  assert.equal(target.doc,doc)
  assert.equal(resolveFile(profile,'docs',target.key),file)
  assert.throws(()=>resolveFile(profile,'docs',target.key))
  owned.delete(a)
  await assert.rejects(open(a),/会话或原文件/)
  await writeFile(file,'external edit')
  await assert.rejects(open(b),/会话或原文件/)
})

test('Excel and PPT search matches only message text and file labels, rechecks bindings and rejects forged file paths',async t=>{
  const {profile,open,search,call}=await history(t)
  const dir=join(profile,'projects','default','chats')
  await mkdir(dir,{recursive:true})
  const sheet=join(profile,'月报.xlsx'),slides=join(profile,'汇报.pptx')
  await writeFile(sheet,'test workbook')
  await writeFile(slides,'test slides')
  const index=join(profile,'projects','index.json')
  const mapping={fileMap:{[sheet]:'default',[slides]:'default'},chatIdByPath:{[sheet]:'book',[slides]:'deck'}}
  await writeFile(index,JSON.stringify(mapping))
  for(const id of ['book','deck','unsaved-slides-123']){
    const rows=[{role:'user',text:'协作 '+id,scope:{text:'选区隐私'}},{role:'assistant',text:'处理完成 '+id,tools:[{output:'内部返回值'}]}]
    await writeFile(join(dir,id+'.jsonl'),rows.map(row=>JSON.stringify(row)).join('\n')+'\n{')
  }
  assert.equal((await search('协作')).length,2)
  assert.equal((await search('协作',{limit:1})).length,1)
  for(const q of ['选区隐私','内部返回值','unsaved-slides-123'])assert.deepEqual(await search(q),[])
  const [hit]=await search('完成 BOOK')
  assert.equal(hit.context,'Excel · 月报.xlsx')
  assert.equal(hit.title,'协作 book')
  assert.ok(!JSON.stringify(hit).includes(profile))
  const target=await open(hit.key,{path:slides})
  assert.equal(target.chatId,'book')
  assert.throws(()=>resolveFile(profile,'slides',target.key))
  assert.equal(resolveFile(profile,'sheets',target.key),sheet)
  assert.throws(()=>resolveFile(profile,'sheets',target.key))
  const [ppt]=await search('汇报.PPTX')
  assert.equal((await open(ppt.key)).chatId,'deck')
  const active={slides:'unsaved-slides-123'}
  const [draft]=await search('unsaved-slides-123',{active})
  assert.equal((await open(draft.key,{active})).path,'')
  await assert.rejects(open(draft.key))
  await assert.rejects(open('../../outside.xlsx'))
  await assert.rejects(call('historySearch',{query:'协作'},AbortSignal.abort()))
  await rm(slides)
  await assert.rejects(open(ppt.key),/会话或原文件/)
  mapping.chatIdByPath[sheet]='other'
  await writeFile(index,JSON.stringify(mapping))
  await assert.rejects(open(hit.key),/会话或原文件/)
})
