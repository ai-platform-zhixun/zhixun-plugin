import {desktopPath} from "../scripts/dev-paths.mjs"
import { test } from 'node:test'
import { stripTypeScriptTypes } from 'node:module'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { historyProtection } from '../src/history-protection.ts'
import { WordHistory } from '../src/history-store.ts'
import { bindWriteCheck, guardDocumentTool } from '../src/write-guard.ts'

const protection={encryptString:key=>Buffer.from(key),decryptString:bytes=>bytes.toString()}
const bytes=Buffer.from('PK\x03\x04private-docx-data')
const session=randomUUID()
const version={session,file:'invoice.docx',name:'invoice.docx',kind:'draft',text:'private-preview',bytes}

test('Windows snapshots survive a fresh session, legacy reads and tamper detection',{skip:process.platform!=='win32'},()=>{
  const manifest=join(desktopPath,'apps/desktop/package.json')
  const create=()=>historyProtection(protection,manifest)
  const plaintext=randomUUID()
  const sealed=create().encryptString(plaintext)
  assert.ok(!sealed.includes(plaintext))
  assert.equal(create().decryptString(sealed),plaintext)
  assert.equal(create().decryptString(protection.encryptString(plaintext)),plaintext)
  const corrupt=Buffer.from(sealed)
  corrupt[corrupt.length-1]^=1
  assert.throws(()=>create().decryptString(corrupt))
})

test('rolling drafts are per session and version retention is per document',()=>{
  const store=new WordHistory(':memory:',protection)
  try{
    const initial=store.put(version)
    const other=store.put({...version,session:randomUUID()})
    const latest=store.put({...version,text:'latest'})
    assert.throws(()=>store.read(initial))
    assert.equal(store.read(latest).text,'latest')
    for(let i=0;i<23;i++)store.put({...version,kind:'before',text:String(i)})
    assert.equal(store.list().length,22)
    store.saved(session)
    assert.equal(store.list().length,21)
    assert.throws(()=>store.read(latest))
    assert.deepEqual(store.read(other).bytes,bytes)
    store.remember('drive/42','renamed.docx','abc','invoice.docx')
    assert.ok(store.list('RENAMED.docx').every(entry=>entry.selected))
    assert.equal(store.read(store.list().at(-1).id).text,'3')
    store.remove(other)
    assert.throws(()=>store.read(other))
  }finally{store.close()}
})

test('no plaintext in storage, failed replacement retains the previous draft, corruption rejected',()=>{
  const dir=mkdtempSync(join(tmpdir(),'zx-history-'))
  const path=join(dir,'versions.sqlite')
  const store=new WordHistory(path,protection)
  const db=new DatabaseSync(path)
  try{
    const id=store.put(version)
    const content=readFileSync(path)
    assert.equal(content.includes(version.text),false)
    assert.equal(content.includes(bytes),false)
    db.exec("CREATE TRIGGER block_insert BEFORE INSERT ON versions BEGIN SELECT RAISE(ABORT,'full'); END")
    assert.throws(()=>store.put(version),/full/)
    assert.deepEqual(store.read(id).bytes,bytes)
    const payload=db.prepare('SELECT payload FROM versions WHERE id=?').get(id).payload
    payload[payload.length-1]^=1
    db.prepare('UPDATE versions SET payload=? WHERE id=?').run(payload,id)
    assert.throws(()=>store.read(id))
  }finally{db.close();store.close();rmSync(dir,{recursive:true,maxRetries:5,retryDelay:200})}
})

test('two duplicate requests and repeated tool ids share only one actual write',async()=>{
  const editor={state:{doc:{}},isDestroyed:false}
  const signal=new AbortController().signal
  let saved=0,writes=0
  const unbind=bindWriteCheck(editor,async()=>{saved++})
  const call={id:'a',name:'replace_selection',input:{text:'one'}}
  const write=async()=>{writes++;await new Promise(resolve=>setTimeout(resolve,25));return {summary:'ok',output:'ok',mutated:true}}
  const send=change=>guardDocumentTool(editor,{...call,...change},signal,write)
  const results=await Promise.all([send(),send(),send({id:'b'})])
  assert.equal(results.filter(r=>r.mutated).length,1)
  assert.equal((await send({input:{text:'different'}})).isError,true)
  assert.equal(writes,1)
  assert.equal(saved,1)
  unbind()
})

test('stale, cancelled, or unprotected writes never reach the native tool',async()=>{
  const editor={state:{doc:{}},isDestroyed:false}
  const call={name:'write_document',id:'test',input:{}}
  const execute=()=>assert.fail('unexpected write')
  const run=controller=>guardDocumentTool(editor,call,controller.signal,execute)
  assert.ok((await run(new AbortController())).isError)
  bindWriteCheck(editor,async()=>{throw Error('disk full')})
  assert.ok((await run(new AbortController())).isError)
  bindWriteCheck(editor,async()=>{editor.state.doc={}})
  assert.ok((await run(new AbortController())).isError)
  const controller=new AbortController()
  bindWriteCheck(editor,async()=>controller.abort())
  assert.ok((await run(controller)).isError)
})

test('review turns are scoped to an exact file and saved content',()=>{
  const store=new WordHistory(':memory:',protection)
  const id=randomUUID()
  const spans=[[4,8,'del',id],[8,12,'ins',id]]
  try{
    store.reviewTurns('contract.docx','hash1',spans)
    assert.deepEqual(store.reviewTurns('contract.docx','hash1'),spans)
    assert.deepEqual(store.reviewTurns('contract.docx','hash2'),[])
    assert.deepEqual(store.reviewTurns('copy.docx','hash1'),[])
    for(const invalid of [[5,4,'ins',id],[0,2,'other',id],[0,2,'ins','text']]){
      assert.throws(()=>store.reviewTurns('contract.docx','hash1',[invalid]),/无效的修订分组/)
    }
    assert.deepEqual(store.reviewTurns('contract.docx','hash1'),spans)
    store.reviewTurns('contract.docx','hash2',[])
    assert.deepEqual(store.reviewTurns('contract.docx','hash1'),[])
  }finally{store.close()}
})

test('Word source links survive reopen, are sealed to a single document and removed independently',()=>{
  const dir=mkdtempSync(join(tmpdir(),'zx-word-source-'))
  const path=join(dir,'word.sqlite')
  const links=[{path:'synthetic-report.docx',identity:'file-a',digest:'a'.repeat(64)}]
  const seal={encryptString:s=>Buffer.from(s).reverse(),decryptString:bytes=>Buffer.from(bytes).reverse().toString()}
  let store=new WordHistory(path,seal)
  try{
    store.setSourceLinks('one',links)
    assert.throws(()=>store.setSourceLinks('one',Array(13).fill(links[0])))
    store.close()
    assert.ok(!readFileSync(path).includes(links[0].path))
    const db=new DatabaseSync(path)
    try{db.exec("INSERT INTO word_sources_v1 SELECT 'copy',links FROM word_sources_v1 WHERE doc='one'")}
    finally{db.close()}
    store=new WordHistory(path,seal)
    assert.deepEqual(store.sourceLinks('one'),links)
    assert.deepEqual(store.sourceLinks('two'),[])
    assert.throws(()=>store.sourceLinks('copy'))
    store.setSourceLinks('one',[])
    assert.deepEqual(store.sourceLinks('one'),[])
  }finally{store.close();rmSync(dir,{recursive:true,force:true})}
})

test('incompatible material storage cannot overwrite links or break draft recovery',()=>{
  const dir=mkdtempSync(join(tmpdir(),'zx-links-upgrade-'))
  const path=join(dir,'history.sqlite')
  try{
    const legacy=new DatabaseSync(path)
    try{
      legacy.exec("CREATE TABLE word_sources_v1(doc TEXT PRIMARY KEY, legacy TEXT); INSERT INTO word_sources_v1 VALUES('doc','preserve')")
    }finally{legacy.close()}
    const store=new WordHistory(path,protection)
    try{
      const snapshot=store.put(version)
      assert.throws(()=>store.sourceLinks('doc'))
      assert.throws(()=>store.setSourceLinks('doc',[{path:'a.txt',identity:'id',digest:'a'.repeat(64)}]))
      assert.throws(()=>store.setSourceLinks('doc',[]))
      assert.equal(store.read(snapshot).text,version.text)
      assert.equal(store.read(store.put({...version,text:'手工补写'})).text,'手工补写')
    }finally{store.close()}
    const db=new DatabaseSync(path,{readOnly:true})
    try{assert.equal(db.prepare('SELECT legacy FROM word_sources_v1').get()?.legacy,'preserve')}
    finally{db.close()}
  }finally{rmSync(dir,{recursive:true,force:true})}
})

test('changing saved links preserves unrelated pending attachment tickets without persisting them',async()=>{
  const src=readFileSync(new URL('../src/history-main.ts',import.meta.url),'utf8')
  const fixture=`
    import {randomUUID as zxTicket} from 'node:crypto'
    import {basename} from 'node:path'
    const zxLimits={files:12}
    const current={file:'draft.docx',hash:'ok',id:'doc'}
    const zxDocs=new Map([[7,current]])
    const docDiskStates=new Map([[7,new Map([[current.file,current]])]])
    let links=[]
    function zxHistory(){return {setSourceLinks:(key,next)=>links=next,sourceLinks:()=>links}}
    async function zxSourceBytes(path){return {identity:path,digest:path,bytes:Buffer.from(path)}}
    ${src.slice(src.indexOf('type ZxLink='),src.indexOf('async function zxIssueSources'))}
    ${src.slice(src.indexOf('async function zxSourceRequest'),src.indexOf('function zxRegisterHistory'))}
    export {zxGrant,zxSourceRequest}
  `
  const {zxGrant,zxSourceRequest}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(fixture)).toString('base64'))
  const draft=randomUUID()
  const request=(op,args={},workspace='one')=>zxSourceRequest(7,'draft.docx',{op:'sources-'+op,draft,workspace,...args})
  const pick=path=>zxGrant(7,{path,identity:path,digest:path})
  const sent=pick('sent'),keep=pick('keep'),drop=pick('drop')
  await request('read',{id:sent})
  await request('bind',{ids:[sent]})
  for(const id of [keep,drop])await request('read',{id})
  await request('bind',{ids:[sent]})
  await request('release',{id:drop})
  assert.deepEqual((await request('list')).map(m=>m.name),['sent'])
  await request('bind',{ids:[]})
  await assert.rejects(request('read',{id:sent}),/失效/)
  await assert.rejects(request('read',{id:drop}),/失效/)
  await assert.rejects(request('read',{id:keep},'other'),/失效/)
  assert.equal(await request('read',{id:keep}),Buffer.from('keep').toString('base64'))
  assert.deepEqual(await request('list'),[])
  await request('bind',{ids:[keep]})
  assert.deepEqual((await request('list')).map(m=>m.name),['keep'])
})
