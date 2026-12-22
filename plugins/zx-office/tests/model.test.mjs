import test from 'node:test'
import assert from 'node:assert/strict'
import { modelEvents, startModelBridge } from '../src/model.ts'
import { readFile } from 'node:fs/promises'
import { version } from '../scripts/version.mjs'
import { randomUUID } from 'node:crypto'

test('a multi-step workbook and deck each retain their initial host model until the next send',async t=>{
  let model='first'
  const selected={}
  const routes=[]
  const bridge=await startModelBridge({get:name=>name==='llm'?{async *stream(request){
    routes.push(request.model)
    yield {type:'finish',reason:{kind:'stop'}}
  }}:{currentSelection:()=>({provider:'host',model})}},{editorModel:kind=>selected[kind]})
  t.after(()=>bridge.close())
  const send=async(zxModelTurn,zxSlides=false,zxEditor)=>{
    const res=await fetch('http://127.0.0.1:'+bridge.port+'/model',{method:'POST',
      headers:{authorization:'Bearer '+bridge.secret},body:JSON.stringify({zxModelTurn,zxSlides,zxEditor,
        messages:[],system:'',model:'ignored',provider:'ignored'})})
    assert.equal(JSON.parse(await res.text()).type,'done')
  }
  const book=randomUUID(),deck=randomUUID()
  await send(book)
  model='second'
  await send(deck,true)
  model='third'
  await send(book)
  await send(deck,true)
  await send(randomUUID())
  selected.sheets={provider:'host',model:'book-only'}
  await send(randomUUID())
  await send(randomUUID(),true)
  selected.slides={provider:'host',model:'deck-only'}
  await send(randomUUID(),true)
  await send(undefined)
  selected.docs={provider:'host',model:'doc-only'}
  await send(undefined,false,'sheets')
  await send(undefined,false,'slides')
  await send(undefined,false,'docs')
  assert.deepEqual(routes,['first','second','first','second','third','book-only','third','deck-only','third','book-only','deck-only','doc-only'])
})

test('host resolves each selection, maps editor tools, does not share a session or provider credentials',async()=>{
  let model='first'
  const requests=[]
  const host={ get(name){
    if(name==='agentDefaultModel')return {currentSelection:()=>({provider:'host',model})}
    if(name==='llm')return {async *stream(req){
      requests.push(req)
      yield {type:'usage',usage:{inputTokens:272,outputTokens:388}}
      yield {type:'text-delta',text:'ok',index:0}
      yield {type:'usage',usage:{inputTokens:333,outputTokens:444}}
      yield {type:'block-end',index:0,block:{type:'text',text:'ok'}}
      yield {type:'block-end',index:1,block:{type:'tool-call',id:'call',name:'read_blocks',arguments:'{"start":1}'}}
      yield {type:'finish',reason:{kind:'tool-calls'}}
    }}
  }}
  const input={settings:{apiKey:'ignored'},sessionId:'ignored',system:'text',messages:[
    {role:'user',text:'test'},
    {role:'assistant',text:'',toolCalls:[{name:'read_blocks',id:'1',input:{}}]},
    {role:'tool',results:[{id:'1',output:'abc'}]}],
    tools:['web_search','generate_image','analyze_media','image_search','insert_image','read_blocks']
      .map(name=>({name,description:name,inputSchema:{type:'object'}}))}
  for(model of ['first','second']){
    const result=await Array.fromAsync(modelEvents(host,input,new AbortController().signal))
    assert.deepEqual(result.map(e=>e.type),['delta','tool-call','done'])
    assert.deepEqual(result[1].toolCall.input,{start:1})
    const req=requests.at(-1)
    assert.equal(req.model,model)
    assert.equal(req.provider,'host')
    assert.equal(req.sessionId,undefined)
    assert.equal(req.settings,undefined)
    assert.equal(req.messages[2].toolCallId,'1')
    assert.deepEqual(req.tools.map(t=>t.name),['read_blocks'])
  }
})
test('model relay rejects anonymous and browser requests, fails closed without host', async()=>{
  const bridge=await startModelBridge()
  try{
    const post=headers=>fetch('http://127.0.0.1:'+bridge.port+'/model',{method:'POST',headers,body:'{}'})
    assert.equal((await post({})).status,403)
    const auth={authorization:'Bearer '+bridge.secret}
    assert.equal((await post({...auth,origin:'http://127.0.0.1'})).status,403)
    assert.equal((await (await post(auth)).json()).type,'error')
  }finally{bridge.close()}
})
test('shared engine has no independent web search, cloud authentication or Zotero handlers',async()=>{
  const root=new URL('../runtime/native-brand-'+version+'/',import.meta.url)
  const manifest=JSON.parse(await readFile(new URL('shell/package.json',root),'utf8'))
  assert.equal(manifest.main,'out/main/local-only.cjs')
  for(const app of ['docs','sheets','slides','shell']){
    const code=await readFile(new URL(app+'/out/main/index.js',root),'utf8')
    const forbidden=code.match(/search\.parallel\.ai\/mcp|parallelMcpSearch|duckduckgo\.com|api\/office_addin_auth|ai:gsk-login|ai:web-search|ai:image-search|ai:fetch-image|ai:generate-image|ai:analyze-media|zotero:command|resolveProxy\("https:\/\/www\.genspark\.ai/)
    assert.equal(forbidden?.[0],undefined,app+' contains '+forbidden?.[0])
  }
})

for(const tool of ['draft_minutes','write_document'])test(tool+' signals live progress without exposing partial tool arguments',async()=>{
  const host={get(name){
    if(name==='agentDefaultModel')return {currentSelection:()=>({provider:'local',model:'mock'})}
    if(name==='llm')return {async *stream(){
      for(const argumentsDelta of ['{"topic":','  ','"测试"}']){
        yield {type:'tool-call-delta',index:0,id:'1',name:tool,argumentsDelta}
      }
      yield {type:'finish',reason:{kind:'tool-calls'}}
    }}
  }}
  const input={zxRun:'draft',zxNoHistory:true,system:'',messages:[{role:'user',text:'起草纪要'}],
    tools:[{name:tool,description:'填写纪要',inputSchema:{type:'object'}}]}
  const words={modelContext:()=>({session:'synthetic'})}
  const events=await Array.fromAsync(modelEvents(host,input,new AbortController().signal,words))
  assert.deepEqual(events,[
    {type:'ping',zxActivity:'arguments'},{type:'ping',zxActivity:'arguments'},
    {type:'tool-call',toolCall:{id:'1',name:tool,input:{topic:'测试'}}},
    {type:'done',stopReason:'tool_calls'}
  ])
})

test('a read-only model refusal exposes only its classification and terminates without a success event',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    yield {type:'finish',reason:{kind:'error',failure:{code:'forbidden',status:403,message:'private content'}}}
  }}:{currentSelection:()=>({provider:'host',model:'test'})}}
  const result=await Array.fromAsync(modelEvents(host,{system:'核对',messages:[],tools:[]},new AbortController().signal))
  assert.equal(result.length,1)
  assert.equal(result[0].type,'error')
  assert.match(result[0].error,/拒绝.*403/)
  assert.doesNotMatch(JSON.stringify(result),/private content/)
})

test('incomplete provider parameters explain that no tool ran without leaking the failed payload',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    yield {type:'tool-call-delta',index:0,id:'1',name:'insert_content',argumentsDelta:'{"text":"private'}
    yield {type:'finish',reason:{kind:'error',failure:{code:'MALFORMED_RESPONSE',message:'private details'}}}
  }}:{currentSelection:()=>({provider:'host',model:'test'})}}
  const result=await Array.fromAsync(modelEvents(host,{system:'起草',messages:[],tools:[]},new AbortController().signal))
  assert.equal(result.length,1)
  assert.match(result[0].error,/格式不完整/)
  assert.doesNotMatch(JSON.stringify(result),/private/)
})

test('a corrupt second call cannot dispatch the first call or expose arguments',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    for(const [index,args] of ['{}','{"private"'].entries())
      yield {type:'block-end',index,block:{type:'tool-call',name:'edit',id:String(index),arguments:args}}
    yield {type:'finish',reason:{kind:'tool-calls'}}
  }}:{currentSelection:()=>({provider:'host',model:'test'})}}
  const result=await Array.fromAsync(modelEvents(host,{system:'',messages:[],tools:[{name:'edit'}]},new AbortController().signal))
  assert.deepEqual(result.map(x=>x.type),['error'])
  assert.match(result[0].error,/格式不完整/)
  assert.doesNotMatch(result[0].error,/private|正文/)
})

test('a truncated batch is not executed, even if an earlier operation finished',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    yield {type:'block-end',index:0,block:{type:'tool-call',id:'1',name:'edit',arguments:'{}'}}
    yield {type:'tool-call-delta',index:1,id:'2',name:'edit',argumentsDelta:'{"private"'}
    yield {type:'finish',reason:{kind:'max-tokens'}}
  }}:{currentSelection:()=>({provider:'host',model:'test'})}}
  const result=await Array.fromAsync(modelEvents(host,{system:'',messages:[],tools:[{name:'edit'}]},new AbortController().signal))
  assert.deepEqual(result.map(x=>x.type),['error'])
  assert.match(result[0].error,/上限/)
})

test('Excel arguments count as activity without publishing model parameters',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    yield {type:'tool-call-delta',index:0,id:'1',name:'edit',argumentsDelta:'{"private":'}
    yield {type:'finish',reason:{kind:'error',failure:{code:'MALFORMED_RESPONSE'}}}
  }}:{currentSelection:()=>({provider:'host',model:'test'})}}
  const result=await Array.fromAsync(modelEvents(host,{zxModelTurn:randomUUID(),system:'',messages:[],tools:[{name:'edit'}]},new AbortController().signal))
  assert.deepEqual(result[0],{type:'ping',zxActivity:'arguments'})
  assert.equal(result[1].errorCode,'malformed')
  assert.doesNotMatch(JSON.stringify(result),/private/)
})

test('unknown model, access, idle connection and invalid response have distinct safe messages',async()=>{
  for(const [code,pattern] of [['UNKNOWN_MODEL',/重新选择/],['ACCOUNT_TOKEN_INVALID',/权限/],
    ['STREAM_CLOSED',/连接中断/],['MALFORMED_RESPONSE',/本批未执行/]]){
    const host={get:name=>name==='llm'?{async *stream(){
      yield {type:'finish',reason:{kind:'error',failure:{code,message:'private details'}}}
    }}:{currentSelection:()=>({provider:'host',model:'test'})}}
    const events=await Array.fromAsync(modelEvents(host,{messages:[],system:''},new AbortController().signal))
    assert.equal(events.length,1)
    assert.equal(events[0].type,'error')
    assert.match(events[0].error,pattern)
    assert.doesNotMatch(JSON.stringify(events),/private/)
    assert.equal(events[0].errorCode==='malformed',code==='MALFORMED_RESPONSE')
  }
})
