import {kwSource} from '../scripts/dev-paths.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {modelEvents} from '../src/model.ts'

test('only a bound successful editor receipt can confirm a write without another model call',async()=>{
  const signal=new AbortController().signal
  const previous={role:'assistant',text:'',toolCalls:[{id:'a',name:'fill_assessment',input:{}}]}
  const receipt={id:'a',output:'已更新 2 处，尚未保存。'}
  const collect=(result,words)=>Array.fromAsync(modelEvents(undefined,{
    system:'',zxRun:'bound',zxNoHistory:true,tools:[],
    messages:[previous,{role:'tool',results:[result]}]
  },signal,words))
  const words={modelContext(run){assert.equal(run,'bound')}}
  const events=await collect(receipt,words)
  assert.deepEqual(events.map(e=>e.type),['delta','done'])
  assert.ok(events[0].text.startsWith(receipt.output))
  await assert.rejects(collect(receipt),/未绑定/)
  for(const change of [{id:'other'},{isError:true},{output:'已保存。'}]){
    assert.deepEqual((await collect({...receipt,...change},words)).map(e=>e.type),['error'])
  }
})
import {batchPrompt,generateAssessment} from '../src/skills/open-source-review/batch.ts'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {protectWriting} from '../scripts/writing.mjs'

async function transportFixture(t){
  const file='/packages/agent-core/src/electron-transport.ts'
  const source=readFileSync(kwSource(file),'utf8')
  const ts=protectWriting(file,source.replaceAll('\r\n','\n'),(text,from,to)=>text.replace(from,()=>to))
  const {createIpcTransport}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(ts)).toString('base64'))
  t.mock.timers.enable({apis:['setTimeout']})
  const events=[]
  let listener,id
  const transport=createIpcTransport({
    getSettings:()=>({}),unknownErrorText:()=>'unknown',timeoutErrorText:()=>'timeout',
    onStream(fn){listener=fn;return ()=>events.push('detach')},
    start({requestId}){id=requestId},cancel:()=>events.push('cancel')
  })
  return {events,transport,emit:chunk=>listener({...chunk,requestId:id})}
}

test('a progressing read-only assessment may pass 180 s but silence still cancels it',async t=>{
  const {events,transport,emit}=await transportFixture(t)
  globalThis.zxWordRun='assessment'
  globalThis.zxNoHistory=true
  try{
    transport.stream({system:skill,messages:[],tools:[]},{
      onError:error=>events.push(error),onDelta:()=>{},onDone:()=>events.push('done')
    })
    for(let i=0;i<5;i++){
      t.mock.timers.tick(40_000)
      emit({type:'delta',text:'审阅中'})
    }
    assert.deepEqual(events,[])
    t.mock.timers.tick(45_000)
    assert.deepEqual(events,['detach','timeout','cancel'])
  }finally{
    delete globalThis.zxWordRun
    delete globalThis.zxNoHistory
  }
})
const skill=readFileSync(new URL('../src/skills/open-source-review/SKILL.md',import.meta.url),'utf8')
const tool=(rows)=>({name:'fill_assessment',description:'评估',inputSchema:{properties:Object.fromEntries(rows.map(([k,d])=>[k,{description:d}]))}})

test('security columns carry the review rules without instructions for unrelated chapters',()=>{
  const prompt=batchPrompt(skill,tool([['T5R1C1','安全 安全审查']]))
  assert.match(prompt,/扫描不覆盖目标制品/)
  assert.doesNotMatch(prompt,/比选列将申请组件|封皮区分单位/)
  assert.ok(prompt.includes('原文')||prompt.includes('核定原句'))
})
test('register uses the component version and the material index must not restate totals',()=>{
  const register=batchPrompt(skill,tool([['T7R2C1','管理 组件台账']]))
  const index=batchPrompt(skill,tool([['T12R1C1','附录 材料查阅']]))
  assert.match(register,/绝不能用报告修订版本替代/)
  assert.doesNotMatch(index,/绝不能用报告修订版本替代/)
  assert.match(index,/材料索引每行只列/)
  assert.doesNotMatch(register,/材料索引每行只列/)
})
test('comparison safety cells belong to the requested comparison, not the separate security table',()=>{
  const compare=batchPrompt(skill,tool([['T4R5C1','选型 安全与许可 现有方案 当前限制']]))
  const security=batchPrompt(skill,tool([['T5R1C1','安全 安全审查']]))
  assert.match(compare,/比选表的“安全与许可”行/)
  assert.doesNotMatch(security,/比选表的“安全与许可”行/)
})
test('a transient failure retries only its own batch and dispatches once',async()=>{
  const command=tool(Array.from({length:26},(_,i)=>['P'+i,(i<13?'基本信息':'管理')+' 正文']))
  const calls=[]
  const events=await Array.fromAsync(generateAssessment(command,new AbortController().signal,async function*(part){
    const first=part.inputSchema.required[0]
    calls.push(first)
    if(first==='P0'&&calls.filter(k=>k===first).length===1){yield {type:'error',retryable:true};return}
    yield {type:'tool-call',toolCall:{name:part.name,input:Object.fromEntries(part.inputSchema.required.map(k=>[k,'完成']))}}
  }))
  assert.deepEqual(calls,['P0','P13','P0'])
  assert.equal(events.filter(e=>e.type==='tool-call').length,1)
  assert.equal(Object.keys(events.at(-2).toolCall.input).length,26)
})
test('concurrency is bounded and a failed branch cannot deliver a partial edit',async()=>{
  const groups=['基本信息','必要性','安全','风险','附录','选型']
  const command=tool(Array.from({length:40},(_,i)=>['P'+i,groups[i%groups.length]+' 正文']))
  let active=0,peak=0,id=0
  const events=[]
  for await(const e of generateAssessment(command,new AbortController().signal,async function*(part,signal){
    const index=++id
    active++
    peak=Math.max(peak,active)
    try{
      await new Promise(resolve=>setTimeout(resolve,2))
      if(signal.aborted)return
      if(index===3){yield {type:'error',error:'服务异常'};return}
      yield {type:'tool-call',toolCall:{name:part.name,input:Object.fromEntries(part.inputSchema.required.map(k=>[k,'草稿']))}}
    }finally{active--}
  }))events.push(e)
  assert.equal(peak,3)
  assert.equal(active,0)
  assert.equal(events.at(-1).type,'error')
  assert.ok(events.every(e=>e.type!=='tool-call'))
})

test('a missing cell is retried in isolation and an incomplete retry cannot dispatch',async()=>{
  const command=tool([['P1','基本信息'],['P2','基本信息']])
  for(const complete of [false,true]){
    const calls=[]
    const events=await Array.fromAsync(generateAssessment(command,new AbortController().signal,async function*(part){
      calls.push(Object.keys(part.inputSchema.properties))
      const input=calls.length===1?{P1:'已收'}:complete?{P2:'补齐',P1:'覆盖'}:{}
      yield {type:'tool-call',toolCall:{name:part.name,input}}
    }))
    assert.deepEqual(calls,[['P1','P2'],['P2']])
    if(complete)assert.deepEqual({...events.at(-2).toolCall.input},{P1:'已收',P2:'补齐'})
    else assert.equal(events.at(-1).type,'error')
    assert.equal(events.filter(e=>e.type==='tool-call').length,Number(complete))
  }
})
test('truncation splits only the affected calls, and a broken or cancelled response never commits',async()=>{
  const command=tool([['P1','基本信息'],['P2','基本信息']])
  for(const state of ['truncated','broken','aborted']){
    const cancel=new AbortController()
    const result=Array.fromAsync(generateAssessment(command,cancel.signal,async function*(part){
      const keys=Object.keys(part.inputSchema.properties)
      if(state==='truncated'&&keys.length>1){yield {type:'error',zxTruncated:true};return}
      yield {type:'tool-call',toolCall:{name:part.name,input:Object.fromEntries(keys.map(k=>[k,'写入']))}}
      if(state==='broken')yield {type:'error',retryable:true}
      if(state==='aborted')cancel.abort()
    }))
    if(state==='aborted')await assert.rejects(result,{name:'AbortError'})
    else assert.equal((await result).filter(e=>e.type==='tool-call').length,state==='truncated'?1:0)
  }
})

test('an idle minutes request expires at 45 seconds and ignores late tool output',async t=>{
  const {events,transport,emit}=await transportFixture(t)
  globalThis.zxWordRun='minutes'
  try{
    transport.stream({system:'',messages:[],tools:[{name:'draft_minutes'}]},{
      onError:error=>events.push(error),onDelta:()=>{},onToolCall:()=>events.push('tool'),onDone:()=>events.push('done')
    })
    t.mock.timers.tick(44_000)
    emit({type:'ping',zxActivity:'arguments'})
    t.mock.timers.tick(44_000)
    emit({type:'ping'})
    assert.deepEqual(events,[])
    t.mock.timers.tick(1000)
    emit({type:'tool-call',toolCall:{id:'late',name:'draft_minutes',input:{}}})
    assert.deepEqual(events,['detach','timeout','cancel'])
  }finally{delete globalThis.zxWordRun}
})
