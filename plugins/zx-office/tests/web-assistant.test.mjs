import {sessionHost} from './session-host.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {startAssistant,streamAllowed,slideActionAllowed} from '../src/web/assistant.ts'

test('Web uses DSH model selection, keeps editor scopes apart and refuses foreign sessions',async()=>{
  const root=await mkdtemp(join(tmpdir(),'office-assistant-'))
  const model={provider:'mock',model:'alpha'}
  const services={
    sessions:{flush:async()=>true},
    workspaceRegistry:{create:async()=>({id:'own'}),get:id=>id==='own'?{sessionIds:[]}:undefined,archivedSessionIds:[]},
    sessionController:{list:async()=>({items:[]})},modelController:{catalog:async()=>({default:model,groups:[{id:'mock',models:[{id:'alpha'},{id:'beta'}]}],failures:[]})},
    agentDefaultModel:{currentSelection:()=>model},
    llm:{resolveCallConfig:async()=>({}),async *stream(request){
      yield {type:'text-delta',index:0,text:request.model}
      yield {type:'finish',reason:{kind:'stop'}}
    }}
  }
  let app
  try{
    app=await startAssistant({get:name=>services[name],on(){}},root)
    const controller=new AbortController()
    assert.deepEqual(await app.owned(controller.signal),[])
    controller.abort()
    await assert.rejects(app.owned(controller.signal),{name:'AbortError'})
    const doc=randomUUID()
    const send=(input,kind='docs')=>app.request(kind,doc+'.'+(kind==='docs'?'docx':'xlsx'),input,new AbortController().signal)
    assert.deepEqual(await send({op:'workspace'}),{workspace:'own'})
    assert.deepEqual((await send({op:'list',workspace:'own',doc})).rows,[])
    await assert.rejects(send({op:'list',workspace:'other',doc}))
    await assert.rejects(send({op:'list',workspace:'own',doc:randomUUID()}))
    await assert.rejects(send({op:'page',workspace:'own',doc,session:randomUUID()}))
    await assert.rejects(send({op:'source',workspace:'own',doc}))
    await assert.rejects(send({op:'workspace'},'sheets'))
    const selected=await send({op:'officeModels',selection:{provider:'mock',model:'beta'}},'sheets')
    assert.equal(selected.current.model,'beta')
    assert.equal((await send({op:'officeModels'})).current.model,'alpha')
    assert.equal(model.model,'alpha')
    const url='http://127.0.0.1:'+app.bridge.port+'/model'
    const req={method:'POST',body:JSON.stringify({zxEditor:'sheets',system:'offline',messages:[{role:'user',text:'sample'}]})}
    assert.equal((await fetch(url,req)).status,403)
    const result=await fetch(url,{...req,headers:{authorization:'Bearer '+app.bridge.secret}})
    assert.match(await result.text(),/"text":"beta"/)
    app.close()
    await assert.rejects(send({op:'workspace'}))
  }finally{app?.close();await rm(root,{recursive:true,force:true})}
})

test('model IPC is limited to the permitted editor and bounded text requests',()=>{
  const input={requestId:'job',system:'system',messages:[{role:'user',text:'draft'}]}
  assert.ok(streamAllowed('sheets','ai:stream',[input]))
  assert.ok(streamAllowed('slides','ai:stream-cancel',['job']))
  assert.ok(!streamAllowed('docs','ai:stream',[{...input,zxEditor:'sheets'}]))
  assert.ok(!streamAllowed('slides','ai:stream',[{...input,zxRun:randomUUID()}]))
  assert.ok(!streamAllowed('docs','ai:stream',[{...input,messages:null}]))
  assert.ok(!streamAllowed('docs','ai:open-model-settings',[]))
  assert.ok(!streamAllowed('docs','ai:stream-cancel',['']))
})

test('Word run is restricted to its active file and is cancelled on disconnect',async t=>{
  const root=await mkdtemp(join(tmpdir(),'office-session-'))
  let app
  t.after(async()=>{app?.close();await rm(root,{recursive:true,force:true,maxRetries:3})})
  const {services,hooks}=sessionHost()
  services.llm={}
  services.modelController={catalog:async()=>({groups:[],failures:[]})}
  services.agentDefaultModel={currentSelection:()=>({provider:'test',model:'test'})}
  services.workspaceRegistry.create=async()=>({id:'finance'})
  app=await startAssistant({get:id=>services[id],on:(key,fn)=>{hooks[key]=fn}},root)
  const doc=randomUUID(),id=doc+'.docx',other=randomUUID()+'.docx'
  const call=(input,file=id)=>app.request('docs',file,{doc,workspace:'finance',...input},AbortSignal.timeout(3000))
  const first=await call({op:'start',name:'sample.docx',text:'合成回访'})
  assert.equal(app.run(id),first.run)
  assert.equal(app.run(other),undefined)
  const request={requestId:'run',system:'offline',messages:[{role:'user',text:'example'}],zxRun:first.run}
  assert.equal(streamAllowed('docs','ai:stream',[request],app.run(other)),false)
  assert.equal(streamAllowed('docs','ai:stream',[request],app.run(id)),true)
  await assert.rejects(call({op:'page',doc:other.slice(0,-5),session:first.session},other))
  await call({...first,op:'finish',text:'单文件会话'})
  assert.equal(app.run(id),undefined)
  const page=await call({op:'page',session:first.session})
  assert.ok(page.items.some(item=>item.text.includes('单文件会话')))
  const next=await call({op:'start',name:'sample.docx',text:'取消',session:first.session})
  app.disconnect(id)
  await assert.rejects(call({...next,op:'check'}))
  assert.equal(app.run(id),undefined)
})

test('PowerPoint accepts only current-deck, local transactions and numbered undo snapshots',()=>{
  const call=ops=>slideActionAllowed('slides:apply-txn',[{ops}])
  const note={op:'setNotes',target:{slide:0},text:'合成备注'}
  assert.ok(call([note]))
  assert.ok(call([{op:'setText',target:{slide:'s_1',el:'example'},paragraphs:[{runs:[{text:'标题'}]}]}]))
  assert.ok(!call([note,{op:'unlistedAction'}]))
  assert.ok(!call([note,{...note,path:'/other'}]))
  assert.ok(!call(Array(51).fill(note)))
  assert.ok(!call([]))
  assert.ok(!slideActionAllowed('slides:history-batch-begin',[1]))
  assert.ok(slideActionAllowed('slides:history-batch-end',[]))
  assert.ok(slideActionAllowed('slides:ai-snapshot-restore',[1]))
  assert.ok(!slideActionAllowed('slides:ai-snapshot-restore',['1']))
})
