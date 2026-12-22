import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WordSessions } from '../src/word-sessions.ts'
import { WordHistory } from '../src/history-store.ts'
import { delivery } from '../src/word-delivery.ts'
import { modelEvents } from '../src/model.ts'
import { editorHistory, personalPreferences } from '../src/word-context.ts'

function fixture(path=':memory:'){
  const hooks={}, groups={finance:{sessionIds:[]},sales:{sessionIds:[]}}
  const agents=new Map(),titles=new Map()
  const services={
    workspaceRegistry:{get:id=>groups[id],archivedSessionIds:[]},
    sessions:{flush:async()=>true},
    sessionController:{
      async create({sessionId:id,workspaceId}){
        const log=[]
        const session={id,deriveMessages:()=>log}
        let abort
        let model
        const agent={session,status:'idle',model:{current:()=>model,select:value=>{model=value}},cancel(){abort.abort()},
          async followup(message){
            agent.status='running'
            abort=new AbortController()
            const signal=abort.signal
            await hooks['agent/pre-step']({agent,messages:[message],turn:1,signal,modelSelection:agent.model?.current()},async()=>({kind:'enter'}))
            log.push(message)
            hooks['session/event'](session,{type:'user/message',seq:log.length-1,data:message})
            try{
              const stream=hooks['llm/stream']({sessionId:id,signal},()=>assert.fail('duplicate model call'))
              for await(const chunk of stream)if(chunk.type==='block-end')log.push({role:'assistant',content:[chunk.block]})
            }catch(e){if(!signal.aborted)throw e}
            finally{agent.status='idle';hooks['session/event'](session,{type:'turn/end',data:{turn:1}})}
          }}
        agents.set(id,agent)
        groups[workspaceId].sessionIds.push(id)
        return {sessionId:id}
      },
      async rename({sessionId,title}){titles.set(sessionId,title)},
      async resolveAgent(id){return {agent:agents.get(id)}},
      async list(){return {items:[...agents.keys()].map(sessionId=>({sessionId,projections:{values:{title:titles.get(sessionId)}}}))}}
    }
  }
  const updates=[]
  const reopen=()=>new WordSessions({get:id=>services[id],on:(name,fn)=>{hooks[name]=fn},emit:(...args)=>updates.push(args)},path)
  const words=reopen()
  const doc=randomUUID()
  const send=(op,data={})=>words.request({workspace:'finance',doc,op,name:'月报.docx',text:'复核',...data},AbortSignal.timeout(2000))
  return {words,send,agents,groups,doc,hooks,services,reopen,updates}
}
test('workbench ownership excludes delivery sources, archives and removed members',async t=>{
  const {words,send,groups,doc,services}=fixture()
  t.after(()=>words.close())
  const {sessionId:source}=await services.sessionController.create({sessionId:randomUUID(),workspaceId:'sales'})
  words.link('sales',doc,source)
  const origin=await send('start',{workspace:'sales',session:source})
  await send('finish',{...origin,workspace:'sales'})
  const a=await send('start')
  await send('finish',a)
  const b=await send('start')
  await send('finish',b)
  assert.deepEqual(new Set(words.ownedDocuments('finance').keys()),new Set([a.session,b.session]))
  services.workspaceRegistry.archivedSessionIds.push(a.session)
  assert.deepEqual([...words.ownedDocuments('finance').keys()],[b.session])
  groups.finance.sessionIds=[]
  assert.equal(words.ownedDocuments('finance').size,0)
})

test('managed model switch is lazy, scoped to linked Word history and pinned to the running turn',async t=>{
  const {words,send,agents,groups,services,updates}=fixture()
  t.after(()=>words.close())
  const first={provider:'host',model:'a'},second={provider:'gateway',model:'b'}
  const idle=Promise.withResolvers()
  const controller=services.sessionController
  const groupsReady=[first,second].map(({provider,model})=>({id:provider,name:provider,models:[{id:model,name:model}]}))
  controller.modelCatalog=async()=>({managedSelection:true,default:first,groups:groupsReady,
    failures:[{id:'offline',name:'local',message:'private endpoint'}]})
  controller.setManagedModel=()=>assert.fail('must not update the host default')
  services.llm={resolveCallConfig:async()=>({})}
  const select=(selection,other={})=>send('officeModels',{kind:'docs',selection,...other})
  const snapshot=await select(second)
  assert.deepEqual(snapshot.current,second)
  assert.doesNotMatch(JSON.stringify(snapshot),/private endpoint/)
  assert.equal(agents.size,0)
  assert.deepEqual((await select(undefined,{kind:'sheets'})).current,first)
  await select(second,{kind:'sheets'})
  assert.deepEqual((await select(undefined,{kind:'slides'})).current,first)
  assert.deepEqual((await select(undefined,{kind:'sheets'})).current,second)
  assert.deepEqual((await select(undefined)).current,second)
  const job=await send('start')
  const {session}=job
  assert.deepEqual(words.modelContext(job.run).model,second)
  await send('finish',{...job,text:'收到'})
  agents.get(session).whenIdle=async()=>{if(agents.get(session).status!=='idle')await idle.promise}
  await assert.rejects(select(first,{session,doc:randomUUID()}))
  await assert.rejects(select(first,{session,kind:'sheets'}))
  await assert.rejects(select({provider:'host',model:'b'}))
  assert.deepEqual((await select(first,{session})).current,first)
  assert.deepEqual(updates,[])
  const active=await send('start',{session})
  await select(second,{kind:'slides'})
  const queued=select(second,{session})
  const streams=[]
  const host={get:name=>name==='llm'?{async *stream(options){
    streams.push([options.provider,options.model,options.sessionId])
    yield {type:'finish',reason:{kind:'stop'}}
  }}:{currentSelection:()=>first}}
  for(let i=0;i<2;i++)await Array.fromAsync(modelEvents(host,{system:'',messages:[],zxRun:active.run,zxNoHistory:true},AbortSignal.timeout(1500),words))
  assert.deepEqual(streams,[['host','a',session],['host','a',session]])
  assert.deepEqual((await select(undefined,{session})).current,first)
  await send('finish',{...active,text:'完毕'})
  idle.resolve()
  assert.deepEqual((await queued).current,second)
  assert.deepEqual((await select(undefined,{session})).current,second)
  assert.deepEqual((await select(undefined,{doc:randomUUID()})).current,first)
  assert.deepEqual((await select(undefined)).current,first)
  await select(second)
  groupsReady.pop()
  await assert.rejects(send('start'),/模型/)
  assert.equal(agents.size,1)
  groups.finance.sessionIds=[]
  await assert.rejects(select(second,{session}))
})
test('a draft keeps its model on first save, rejects a cancelled switch and never changes another document',async t=>{
  const {words,doc,send,agents,services}=fixture()
  t.after(()=>words.close())
  const pick=model=>({provider:'host',model})
  const saved=randomUUID()
  const abort=new AbortController()
  services.sessionController.modelCatalog=async()=>({managedSelection:true,default:pick('a'),failures:[],
    groups:[{id:'host',models:[{id:'a'},{id:'b'}]}]})
  services.llm={resolveCallConfig:async({model})=>{if(model==='a')abort.abort()}}
  await send('officeModels',{kind:'docs',selection:pick('b')})
  await send('bind',{previous:doc,doc:saved,firstSave:true})
  await assert.rejects(words.request({workspace:'finance',op:'officeModels',kind:'docs',doc:saved,
    selection:pick('a')},abort.signal),{name:'AbortError'})
  assert.deepEqual((await send('officeModels',{kind:'docs'})).current,pick('a'))
  assert.deepEqual((await send('officeModels',{kind:'docs',doc:saved})).current,pick('b'))
  assert.equal(agents.size,0)
  const job=await send('start',{doc:saved})
  assert.deepEqual(words.modelContext(job.run).model,pick('b'))
  await send('finish',{...job,doc:saved,text:'已核对'})
})

test('an unmanaged host model catalog keeps its default and reasoning selection',async t=>{
  const {words,send,agents,services}=fixture()
  t.after(()=>words.close())
  const plain={provider:'host',model:'plain'}
  const detailed={provider:'host',model:'thinking',reasoningEffort:'high'}
  services.sessionController.modelCatalog=async()=>({default:plain,failures:[],
    groups:[{id:'host',name:'Host',models:[
      {id:'plain',name:'Plain'},
      {id:'thinking',name:'Thinking',reasoning:{efforts:[{id:'low',name:'Low'},{id:'high',name:'High'}],defaultEffort:'low'}},
    ]}]})
  const resolved=[]
  services.llm={resolveCallConfig:async selection=>{resolved.push(selection);return {}}}
  assert.deepEqual((await send('officeModels',{kind:'docs'})).current,plain)
  const selected=await send('officeModels',{kind:'docs',selection:detailed})
  assert.deepEqual(selected.current,detailed)
  assert.deepEqual(resolved.at(-1),detailed)
  assert.deepEqual((await send('officeModels',{kind:'docs'})).current,detailed)
  assert.deepEqual((await send('officeModels',{kind:'slides'})).current,plain)
  await assert.rejects(send('officeModels',{kind:'docs',selection:{...detailed,reasoningEffort:'fast'}}),/模型已不可用/)
  assert.equal(agents.size,0)
})

test('only the active assessment run can refresh the session timer and completion revokes it',async t=>{
  const {words,send}=fixture()
  t.after(()=>words.close())
  const first=await send('start')
  const timer=words.jobs.get(first.session).timer
  const refresh=t.mock.method(timer,'refresh')
  assert.throws(()=>words.assessmentProgress(randomUUID()),/已结束/)
  words.assessmentProgress(first.run)
  assert.equal(refresh.mock.callCount(),1)
  await send('finish',{...first,text:'审阅完毕'})
  assert.throws(()=>words.assessmentProgress(first.run),/已结束/)
  assert.equal(refresh.mock.callCount(),1)
})
test('open is lazy, first send binds, switching by file and workspace isolates the single host log',async t=>{
  const {words,send,agents,doc,hooks}=fixture()
  t.after(()=>words.close())
  assert.deepEqual(await send('list'),[])
  assert.equal(agents.size,0)
  const first=await send('start')
  assert.equal(hooks['llm/stream']({sessionId:first.session,signal:AbortSignal.timeout(1000)},()=>42),42)
  await assert.rejects(send('start',{session:first.session}),/正在回复/)
  await send('finish',{...first,text:'按环比计算'})
  await assert.rejects(send('finish',first),/已结束/)
  const file=randomUUID()
  assert.deepEqual(await send('list',{doc:file}),[])
  await send('bind',{previous:doc,doc:file,session:first.session})
  const second=await send('start',{doc:file,text:'汇报'})
  assert.deepEqual(words.modelContext(second.run).lines,[])
  await send('finish',{...second,doc:file,text:'已复核'})
  assert.equal((await send('list',{doc:file})).length,2)
  assert.equal((await send('read',{session:first.session}))[1].text,'按环比计算')
  assert.deepEqual(await send('list',{workspace:'sales'}),[])
  await assert.rejects(send('read',{workspace:'sales',session:first.session}),/不属于/)
  const next=await send('start',{session:first.session})
  assert.equal(words.modelContext(next.run).lines.length,2)
  await send('cancel',next)
  await assert.rejects(send('check',next))
})
test('a document can retain its original conversation and continue in another workspace',async t=>{
  const {words,send,doc,services,groups}=fixture()
  t.after(()=>words.close())
  const list=id=>words.forDocument(id,AbortSignal.timeout(2000))
  const first=await send('start')
  await send('finish',{...first,text:'保留原会话'})
  const continuation={workspace:'sales',previous:first.session,previousWorkspace:'finance',note:'已确认任务'}
  await assert.rejects(send('start',{...continuation,doc:randomUUID()}))
  await assert.rejects(send('start',{...continuation,previousWorkspace:'sales'}))
  const second=await send('start',continuation)
  await send('finish',{...second,workspace:'sales',text:'新会话'})
  assert.deepEqual(await list(randomUUID()),[])
  assert.deepEqual(new Map((await list(doc)).map(row=>[row.id,row.workspace])),
    new Map([[first.session,'finance'],[second.session,'sales']]))
  const selected=async()=> (await list(doc)).filter(row=>row.lastUsed).map(row=>row.id)
  assert.deepEqual(await selected(),[second.session])
  await send('page',{session:first.session})
  assert.deepEqual(await selected(),[first.session])
  await send('page',{workspace:'sales',session:second.session,before:1})
  assert.deepEqual(await selected(),[first.session])
  services.workspaceRegistry.archivedSessionIds.push(first.session)
  assert.deepEqual(await selected(),[])
  assert.deepEqual((await list(doc)).map(row=>row.id),[second.session])
  const fetch=services.sessionController.list
  services.sessionController.list=async()=>{const result=await fetch();groups.sales.sessionIds=[];return result}
  assert.deepEqual(await list(doc),[])
})
test('first save preserves the last viewed conversation and independent files keep separate choices',async t=>{
  const {words,send,doc}=fixture()
  t.after(()=>words.close())
  const selected=async id=>(await words.forDocument(id,AbortSignal.timeout(2000))).filter(row=>row.lastUsed).map(row=>row.id)
  const first=await send('start')
  await send('finish',{...first,text:'初稿'})
  const second=await send('start')
  await send('finish',{...second,text:'审核'})
  await send('page',{session:first.session})
  const file=randomUUID()
  await send('bind',{previous:doc,doc:file,session:first.session,firstSave:true})
  assert.deepEqual(await selected(file),[first.session])
  const other=randomUUID()
  await send('bind',{previous:file,doc:other,session:second.session})
  assert.deepEqual(await selected(other),[])
  await send('page',{doc:other,session:second.session})
  assert.deepEqual(await selected(other),[second.session])
  assert.deepEqual(await selected(file),[first.session])
})
test('the last read survives closing the plugin and ignores a later background save',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'zx-word-selection-'))
  try{
    const {words,send,doc,reopen}=fixture(join(dir,'word-links.sqlite'))
    let viewed
    try{
      const first=await send('start')
      await send('finish',{...first,text:'第一条'})
      const recent=await send('start')
      await send('finish',{...recent,text:'第二条',mutated:true})
      await send('page',{session:first.session})
      viewed=first.session
      await send('saved',recent)
    }finally{words.close()}
    const restored=reopen()
    try{
      const rows=await restored.forDocument(doc,AbortSignal.timeout(2000))
      assert.equal(rows.length,2)
      assert.deepEqual(rows.filter(row=>row.lastUsed).map(row=>row.id),[viewed])
    }finally{restored.close()}
  }finally{await rm(dir,{recursive:true,force:true,maxRetries:5})}
})
test('older messages page back without gaps and each page checks ownership',async t=>{
  const {words,send,agents,services}=fixture()
  t.after(()=>words.close())
  const first=await send('start')
  await send('finish',{...first,text:'保留'})
  const {session}=first
  const log=agents.get(session).session.deriveMessages()
  for(let i=0;i<203;i++)log.push({role:'assistant',content:[{type:'text',text:String(i)}]})
  const page=await send('page',{session})
  assert.equal(page.items.length,200)
  assert.equal(page.earlier,5)
  const before=await send('page',{session,before:page.earlier})
  assert.equal(before.earlier,0)
  assert.deepEqual([...before.items,...page.items].map(line=>line.text),
    ['Word · 月报.docx\n复核','保留',...Array.from({length:203},(_,i)=>String(i))])
  services.workspaceRegistry.archivedSessionIds.push(session)
  await assert.rejects(send('page',{session,before:page.earlier}))
})
test('archive or removal revokes active write checks and history without touching files',async t=>{
  const {send,words,services}=fixture()
  t.after(()=>words.close())
  const run=await send('start')
  services.workspaceRegistry.archivedSessionIds.push(run.session)
  await assert.rejects(send('check',run),/归档/)
  assert.deepEqual(await send('list'),[])
  await assert.rejects(send('finish',run),/已结束/)
})
test('editor context stays bounded without splitting the first exchange or modifying history',()=>{
  const lines=Array.from({length:100},(_,i)=>({role:i%2?'assistant':'user',text:'x'.repeat(8)}))
  const retained=editorHistory({session:'a',lines,note:'',preferences:''},6000,3000,{})
  assert.equal(retained.at(-1).role,'assistant')
  assert.ok(retained.length<lines.length)
  assert.ok(retained.some(line=>line.role==='user'))
  assert.equal(lines.length,100)
})
test('continuation requires a live source in this file, saves the reviewed note once and survives compaction',async t=>{
  const {words,send,agents,services,doc}=fixture()
  t.after(()=>words.close())
  const source=await send('start',{text:'付款周期复核'})
  await send('finish',{...source,text:'待确认的建议'})
  assert.match(await send('summary',source),/待核对/)
  const note='以签字后45天为准'
  await assert.rejects(send('start',{previous:source.session,doc:randomUUID(),note}),/不属于/)
  assert.equal(agents.size,1)
  const branch=await send('start',{text:'核对第九条',previous:source.session,note})
  assert.notEqual(source.session,branch.session)
  assert.equal(words.modelContext(branch.run).note,note)
  await send('finish',{...branch,text:'已核对'})
  assert.throws(()=>words.modelContext(branch.run),/已结束/)
  const session=agents.get(branch.session).session
  const first=session.deriveMessages().shift()
  services.sessionQuery={readEvent:async({seq,sessionId})=>{
    assert.equal(sessionId,branch.session)
    assert.equal(seq,0)
    return {target:{type:'user/message',data:first}}
  }}
  assert.ok((await send('summary',branch)).startsWith(note))
  assert.doesNotMatch(await send('summary',source),/45天/)
  const other=randomUUID()
  words.link('finance',other,branch.session)
  assert.equal(await send('summary',{session:branch.session,doc:other}),'')
  const fresh=await send('start',{doc,text:'独立问题'})
  assert.equal(words.modelContext(fresh.run).note,'')
  await send('cancel',fresh)
  services.workspaceRegistry.archivedSessionIds.push(source.session)
  await assert.rejects(send('start',{previous:source.session,note}),/归档/)
})

test('Word scopes linked files by turn identity even if they have the same display name',async t=>{
  const {words,send,doc}=fixture()
  t.after(()=>words.close())
  const a=await send('start',{text:'文件甲的金额'})
  await send('finish',{...a,text:'甲文件答复'})
  const b=randomUUID()
  words.link('finance',b,a.session)
  assert.deepEqual(await send('read',{session:a.session,doc:b}),[])
  const request=await send('start',{session:a.session,doc:b,text:'文件乙的金额'})
  assert.deepEqual(words.modelContext(request.run).lines,[])
  await send('finish',{...request,doc:b,text:'乙文件答复'})
  assert.doesNotMatch(await send('summary',{session:a.session,doc}),/乙/)
  assert.doesNotMatch(await send('summary',{session:a.session,doc:b}),/甲/)
})

test('first save preserves the confirmed task and a replacement supersedes it without rewriting old history',async t=>{
  const {words,send,doc}=fixture()
  t.after(()=>words.close())
  const first=await send('start',{text:'复核付款条款'})
  await send('finish',{...first,text:'请确认付款期限'})
  const session=first.session
  const pin=await send('start',{session,previous:session,note:'30 天内付款',text:'继续审核'})
  await send('finish',{...pin,text:'已记录'})
  const saved=randomUUID()
  await send('bind',{doc:saved,previous:doc,firstSave:true,session})
  assert.match(await send('summary',{doc:saved,session}),/30 天内付款/)
  const updated=await send('start',{doc:saved,session,previous:session,note:'45 天内付款',text:'修订期限'})
  assert.equal(words.modelContext(updated.run).note,'45 天内付款')
  await send('finish',{...updated,doc:saved,text:'已更新'})
  const verify=await send('start',{doc:saved,session,text:'下一步'})
  assert.doesNotMatch(JSON.stringify(words.modelContext(verify.run)),/30 天内付款/)
  assert.match(JSON.stringify(await send('read',{doc:saved,session})),/30 天内付款/)
  await send('cancel',{...verify,doc:saved})
  assert.deepEqual(await send('list',{doc:randomUUID()}),[])
})

test('an inactive or empty personal snapshot cannot resurrect an earlier preference',()=>{
  const source={kind:'plugin',plugin:'dsh-mnemon',form:'memory-snapshot'}
  const snapshot=value=>({source,role:'user',content:[{type:'text',
    text:'MNEMON RUNTIME MEMORY SNAPSHOT\nheader\n<runtime-memory-file name="USER.md">\n'+value+'\n</runtime-memory-file>'}]})
  assert.equal(personalPreferences([snapshot('旧偏好'),snapshot('(empty)')]),'')
  assert.equal(personalPreferences([snapshot('旧偏好'),snapshot('新偏好')]),'新偏好')
  assert.equal(personalPreferences([snapshot('详'.repeat(2200))]).length,1500)
})

test('tight budget favors a confirmed note over optional profile text',()=>{
  const small=editorHistory({lines:[],note:'按合同原件复核',preferences:'个人习惯'.repeat(300)},5000,3500,{})
  assert.equal(small.length,1)
  assert.match(small[0].text,/按合同原件复核/)
  assert.doesNotMatch(small[0].text,/个人习惯/)
})

test('Word model sees only the active personal snapshot and actual run, never project memory or a forged prompt',async t=>{
  const {words,send,services,agents}=fixture()
  t.after(()=>words.close())
  services.mnemonMemory={}
  const job=await send('start')
  const profile={role:'user',source:{kind:'dsh-mnemon',form:'memory-snapshot'},content:[{type:'text',
    text:'MNEMON RUNTIME MEMORY SNAPSHOT\nheader\n<runtime-memory-file name="USER.md">\n简洁行文\n</runtime-memory-file>\n\n<runtime-memory-file name="MEMORY.md">\n项目编号不外传\n</runtime-memory-file>'}]}
  assert.equal(personalPreferences([{...profile,source:{kind:'user'}}]),'')
  const prefix='PINNED RUNTIME MEMORY (quoted memory; current instructions win)\nUSER.md pinned entries:\n固定偏好\n\nMEMORY.md pinned entries:\n项目私有\n\n'
  const personal=personalPreferences([{...profile,content:[{type:'text',text:prefix+profile.content[0].text}]}])
  assert.match(personal,/固定偏好/)
  assert.match(personal,/简洁行文/)
  assert.doesNotMatch(personal,/项目/)
  agents.get(job.session).session.deriveMessages().push(profile)
  let actual
  const host={get:name=>name==='llm'?{
    resolveModelInfo:async()=>({context:{contextWindow:32000}}),
    async *stream(input){actual=input;yield {type:'usage',usage:{inputTokens:272,outputTokens:388}};yield {type:'finish',reason:{kind:'stop'}}}
  }:{currentSelection:()=>({provider:'test',model:'local'})}}
  const input={system:'编辑',zxRun:job.run,sessionId:'fake',messages:[{role:'user',text:'复核'}]}
  const model=()=>Array.fromAsync(modelEvents(host,input,AbortSignal.timeout(1000),words))
  assert.deepEqual((await model()).map(event=>event.type),['done'])
  assert.equal(actual.sessionId,job.session)
  assert.match(JSON.stringify(actual.messages),/简洁行文/)
  assert.doesNotMatch(JSON.stringify(actual.messages),/项目编号/)
  await Array.fromAsync(modelEvents(host,{...input,zxNoHistory:true},AbortSignal.timeout(1000),words))
  assert.equal(actual.messages.length,1)
  assert.doesNotMatch(JSON.stringify(actual.messages),/简洁行文|项目编号/)
  await Array.fromAsync(modelEvents(host,{...input,zxSelectionOnly:true},AbortSignal.timeout(1000),words))
  assert.equal(actual.sessionId,job.session)
  assert.equal(actual.messages.length,1)
  assert.doesNotMatch(JSON.stringify(actual.messages),/简洁行文|项目编号/)
  delete services.mnemonMemory
  await model()
  assert.doesNotMatch(JSON.stringify(actual.messages),/简洁行文/)
  await send('cancel',job)
  await assert.rejects(model(),/已结束/)
})

test('the entire history is kept when it fits without reserving a needless excerpt',()=>{
  const lines=[{role:'user',text:'a'.repeat(310)},{role:'assistant',text:'b'.repeat(300)}]
  assert.deepEqual(editorHistory({lines,note:'',preferences:''},2400,1200,{}),lines)
})

test('long Word conversations carry requirements across turns without a new session or synthetic transcript entries',async t=>{
  const {words,send,agents}=fixture()
  t.after(()=>words.close())
  let session
  for(let i=0;i<22;i++){
    const text=i===0?'检查合同原件':i===4?'必须保留附表中的复核代号松柏':i===8?'交付期改为四十五天':'请继续检查措辞'
    const run=await send('start',{session:session??'',text})
    session=run.session
    await send('finish',{...run,text:'核对段落'.repeat(110)})
  }
  const before=await send('read',{session})
  const job=await send('start',{session,text:'接着处理'})
  const requests=[]
  const host={get:name=>name==='llm'?{
    resolveModelInfo:async()=>({context:{contextWindow:16000}}),
    async *stream(input){requests.push(input);yield {type:'finish',reason:{kind:'stop'}}}
  }:{currentSelection:()=>({provider:'test',model:'local'})}}
  await Array.fromAsync(modelEvents(host,{system:'编辑',zxRun:job.run,messages:[{role:'user',text:'接着处理'}]},AbortSignal.timeout(2000),words))
  assert.equal(requests.length,1)
  const messages=requests[0].messages
  assert.equal(requests[0].sessionId,session)
  assert.equal(agents.size,1)
  const brief=messages[0].content[0].text
  assert.match(brief,/早期对话自动摘录/)
  assert.match(brief,/检查合同原件[\s\S]*松柏[\s\S]*四十五天/)
  assert.doesNotMatch(brief,/员工已确认/)
  assert.equal(messages.at(-2).role,'assistant')
  assert.equal(messages.at(-1).content[0].text,'接着处理')
  await send('finish',{...job,text:'收到'})
  const after=await send('read',{session})
  assert.deepEqual(after.slice(0,-2),before)
  assert.equal(after.length,46)
  assert.doesNotMatch(JSON.stringify(after),/早期对话自动摘录/)
  const fresh=await send('start')
  assert.deepEqual(words.modelContext(fresh.run).lines,[])
  await send('cancel',fresh)
})

test('oversized exchanges stay within the byte allowance and keep assistant text unconfirmed',()=>{
  const lines=[{role:'user',text:'Word · 文档.docx\n保留开头'+'📄'.repeat(1500)+'保留末尾'},
    {role:'assistant',text:'仅为建议'+'例'.repeat(3000)}]
  const context={lines,note:'',preferences:''}
  const [brief]=editorHistory(context,6000,3000,{})
  assert.match(brief.text,/保留开头.*保留末尾/)
  assert.match(brief.text,/助手回复节选（待核对）.*仅为建议/)
  assert.equal(brief.text.isWellFormed(),true)
  assert.ok(Buffer.byteLength(brief.text)+128<=2098)
  assert.deepEqual(editorHistory(context,6000,3000,{document:'文'.repeat(1500)}),[])
})

test('larger model retains more complete exchanges and early instructions stay visible',()=>{
  const lines=Array.from({length:180},(_,n)=>({role:n%2?'assistant':'user',text:n===0?'原件不动':'条款'.repeat(60)}))
  const state={lines,note:'本轮范围',preferences:''}
  const large=editorHistory(state,64000,4000,{})
  const small=editorHistory(state,12000,4000,{})
  assert.ok(large.length>24&&large.length>small.length)
  assert.match(small[0].text,/原件不动/)
  assert.match(small[0].text,/本轮范围/)
  assert.equal(small[1].role,'user')
  assert.throws(()=>editorHistory(state,4096,4096,{}),/缩小选区/)
})

test('file replacement, Save As and a changed hash are not proof of identity',()=>{
  const store=new WordHistory(':memory:',{})
  try{
    const id=store.document('dev-a','hash')
    assert.equal(store.document('dev-a','hash'),id)
    assert.notEqual(store.document('dev-b','hash'),id)
    assert.notEqual(store.document('dev-a','other'),id)
    assert.equal(store.document('new-atomic-id','edited',id),id)
    assert.equal(store.document('new-atomic-id','edited'),id)
  }finally{store.close()}
})
test('the delivery coordinates choose the file, edits leave both the delivery and working version accessible',async()=>{
  const root=await mkdtemp(join(tmpdir(),'zx-session-'))
  try{
    const path=join(root,'报告.docx')
    const original=Buffer.from([80,75,3,4,1])
    await writeFile(path,original)
    const services={sessionQuery:{readEvent:async()=>({target:{type:'deliverables/presented',data:{files:[{path:'报告.docx'}]}},session:{cwd:root}})},
      workspaceFiles:{stat:async(_,file)=>{assert.equal(file,'报告.docx');return {absolutePath:path}}}}
    const open=(op,index=0)=>delivery({get:id=>services[id]},root,{op,session:'s',seq:1,index,path:'bad.docx'},AbortSignal.timeout(3000))
    assert.equal(await open('delivery',1),null)
    await open('capture')
    const copy=await open('delivery')
    await writeFile(copy.path,'edited')
    assert.deepEqual(await readFile(path),original)
    assert.equal((await open('delivery')).changed,true)
    assert.deepEqual(await readFile((await open('original')).path),original)
    assert.equal(await readFile(copy.path,'utf8'),'edited')
  }finally{await rm(root,{recursive:true,force:true,maxRetries:5})}
})

test('only the sending user message displays file metadata, never a capability or model context',async t=>{
  const {words,send}=fixture()
  t.after(()=>words.close())
  const key='word:'+'b'.repeat(64)
  const attachments=[{name:'上会报告.docx',sizeBytes:577,zxTicket:'private',path:'D:/secret'},
    {name:'记录.txt',sizeBytes:35,zxTicket:'private',path:key}]
  const first=await send('start',{attachments})
  await send('finish',first)
  const next=await send('start',{session:first.session})
  assert.doesNotMatch(JSON.stringify(words.modelContext(next.run)),/上会报告|private|secret|word:b{64}/)
  await send('finish',next)
  const {items}=await send('page',{session:first.session})
  assert.deepEqual(items.filter(item=>item.attachments).map(item=>item.attachments),[
    [{name:'上会报告.docx',sizeBytes:577,ext:'docx',path:'sent:0'},{name:'记录.txt',sizeBytes:35,ext:'txt',path:key}]
  ])
  await assert.rejects(send('start',{attachments:[{name:'D:/private.txt',sizeBytes:1}]}))
})

test('reopening a just-saved file waits for that binding across panel remounts only',async()=>{
  const {stripTypeScriptTypes}=await import('node:module')
  const panel=await readFile(new URL('../src/word-panel.tsx',import.meta.url),'utf8')
  const load=panel.slice(panel.indexOf('  async function zxLoad('),panel.indexOf('  useEffect(',panel.indexOf('  async function zxLoad(')))
  const mount=new Function('window','filePath','prior','zxCall',stripTypeScriptTypes(`
    const zxSeq={current:0},zxBound={current:prior},zxSaving={current:Promise.resolve()}
    const lastAttachmentsRef={},lastScopeRef={},lastInstructionRef={}
    const zxShowHistory=()=>{},zxReport=()=>{},zxLoadingChange=()=>{},zxSetEarlier=()=>{}
    const zxSelect=()=>{},zxSetRows=()=>{},newChat=()=>{},setInput=()=>{},zxSetSpace=()=>{}
    const zxRead=async()=>{},zxError=e=>{throw e}
    ${load}
  `)+'\nreturn zxLoad()')
  const window={desktop:{zxHistory:async({file})=>file}}
  const wait=Promise.withResolvers(),started=Promise.withResolvers(),listed=[]
  const call=async({op,doc})=>{
    if(op==='bind'){started.resolve();await wait.promise}
    if(op==='workspace')return {workspace:'one'}
    if(op==='list'){listed.push(doc);return {rows:[]}}
  }
  const saving=mount(window,'memo.docx',{doc:'draft',path:'',workspace:'one',session:''},call)
  await started.promise
  const reopening=mount(window,'memo.docx',null,call)
  await mount(window,'other.docx',null,call)
  assert.deepEqual(listed,['other.docx'])
  wait.resolve()
  await Promise.all([saving,reopening])
  assert.deepEqual(listed,['other.docx','memo.docx','memo.docx'])
  assert.equal(window.zxFirstSaves.size,0)
})
