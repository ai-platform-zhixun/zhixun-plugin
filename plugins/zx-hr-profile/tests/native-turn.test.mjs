import test from 'node:test'
import assert from 'node:assert/strict'
import { generate } from '../src/generation.ts'
import { readAnswer, streamResponse } from '../src/stream.ts'

const route = { provider:'local', model:'test' }
const task = { ...route, op:'generate', scope:{path:[],tags:[]}, tab:0, focus:['status'],
  question:'模拟在册10人，其中在岗8人、出差2人。按人员状态统计人数占比，并给出一条简短建议。' }
const sample = { edition:'simulation', version:'V1.3-20261219', date:'2026-12-19', ...task.scope,
  org:[{},{},{},{}], count:10, status:{在岗:8,出差:2} }
const answer = { basis:'按快照日在册范围统计。', title:'人员状态', analysis:'这是当日快照。', advice:'核对交接安排。', sources:['status'] }
function fake(replies) {
  return { get(key) {
    if (key === 'modelController') return { catalog:async()=>({groups:[{id:'local',models:[{id:'test'}]}]}) }
    if (key === 'llm') return {
      resolveCallConfig:async()=>{},
      async *stream() {
        const reply = replies.shift()
        assert.ok(reply)
        yield {type:'reasoning-delta',index:1,text:'hidden'}
        const raw = JSON.stringify(reply)
        for (let n=0;n<raw.length;n+=5) yield {type:'text-delta',index:2,text:raw.slice(n,n+5)}
        yield {type:'usage',usage:{inputTokens:1,outputTokens:1,totalTokens:2}}
        yield {type:'usage',usage:{inputTokens:10,outputTokens:7,cacheReadTokens:4,totalTokens:21,private:'hidden'}}
        yield {type:'finish',reason:{kind:'stop'}}
      }
    }
  } }
}
async function run(replies, question=task.question) {
  const events=[]
  const response=streamResponse((signal,send)=>generate(fake(replies),{...task,question},signal,async()=>sample,send),
    new AbortController().signal,()=>{})
  const result=await readAnswer(response,e=>events.push(e))
  return {result,events}
}
test('one scoped turn computes counts and shares, streams public basis, preserves only final usage per attempt', async()=>{
  const {result,events}=await run([answer])
  assert.match(result.analysis,/在岗.*8.*80%.*出差.*2.*20%/s)
  assert.ok(events.filter(e=>e.kind==='text').length>1)
  assert.match(events.filter(e=>e.kind==='thinking').map(e=>e.delta).join(''),/按快照日在册范围统计/)
  assert.doesNotMatch(JSON.stringify(events),/hidden/)
  assert.deepEqual(events.at(-1),{kind:'attempts',attempts:[{...route,usage:{inputTokens:10,outputTokens:7,cacheReadTokens:4,totalTokens:21}}]})
})
test('automatic validation retry retains all billed attempts and removes rejected copy',async()=>{
  const {events,result}=await run([{...answer,analysis:'有999人'},answer])
  assert.ok(events.some(e=>e.kind==='retry'))
  assert.doesNotMatch(result.analysis,/999/)
  assert.equal(events.at(-1).attempts.length,2)
})
test('a multi-step question keeps planning and writing usage in one turn',async()=>{
  const {events,result}=await run([{cards:[{id:'status',mode:'table'}]},answer],'分析人员变化')
  assert.ok(result.sources)
  assert.equal(events.at(-1).attempts.length,2)
})

test('public plugin ignores model flags and only the isolated fixture can stream', async () => {
  const { registerProfile, apply } = await import('../dist/index.js')
  let api, stop, reads=0
  const host = {
    effect(fn) { stop=fn() },
    get(key) {
      if (key==='connection') return {fetch:{register(r){api=r;return async()=>{}}}}
      return fake([answer]).get(key)
    }
  }
  const post = (body,accept='application/x-ndjson')=>api.fetch(new Request('http://localhost'+api.path,{
    method:'POST',headers:{'content-type':'application/json',accept},body:JSON.stringify(body),
  }))
  const catalog={op:'models',scope:'portrait'}
  apply(host)
  assert.deepEqual(await (await post(catalog)).json(),[])
  assert.equal((await post(task)).status,403)
  await stop()
  apply(host,{scopedChat:true})
  assert.deepEqual(await (await post(catalog)).json(),[])
  assert.equal((await post(task)).status,403)
  await stop()
  registerProfile(host,true,async()=>{ reads++;return sample })
  assert.deepEqual(await (await post({op:'models'})).json(),[])
  assert.equal((await (await post(catalog)).json())[0].model,'test')
  assert.equal((await post(task,'application/json')).status,403)
  assert.equal((await post({...task,audience:'hr-full',revision:'a'.repeat(32)})).status,403)
  assert.equal(reads,0)
  const wrong=await readAnswer(await post({...task,scope:{path:[0],tags:[]}}),()=>{})
  assert.equal(wrong.error,'scope')
  const result=await readAnswer(await post(task),()=>{})
  assert.match(result.analysis,/80%/)
  await stop()
})

test('absence of usage and reasoning leaves those rows absent', async()=>{
  const ctx=fake([])
  const runtime=ctx.get('llm')
  runtime.stream=async function*(){
    yield {type:'text-delta',text:JSON.stringify(answer),index:0}
    yield {type:'finish',reason:{kind:'stop'}}
  }
  const events=[]
  const result=await generate({get:k=>k==='llm'?runtime:ctx.get(k)},task,new AbortController().signal,async()=>sample,e=>events.push(e))
  assert.match(result.analysis,/20%/)
  assert.ok(!events.some(e=>['thinking','usage','attempts'].includes(e.kind)))
})

test('status share comes from the authorized snapshot regardless of numbers in the question',async()=>{
  for (const prompt of ['按人员状态统计人数占比','模拟在册99人，其中在岗88人、出差11人。请按人员状态统计人数占比。']) {
    const {result,events}=await run([answer],prompt)
    assert.match(result.analysis,/在册 10 人，在岗 8 人（80%），出差 2 人（20%）/)
    assert.doesNotMatch(result.analysis,/99|88|11/)
    assert.equal(events.at(-1).attempts.length,1)
  }
})

test('a local-file edition cannot enter the model stream even when the host opted in',async()=>{
  const ctx=fake([answer])
  const runtime=ctx.get('llm')
  let calls=0
  runtime.stream=async function*(){calls++}
  await assert.rejects(generate({get:k=>k==='llm'?runtime:ctx.get(k)},task,new AbortController().signal,
    async()=>({...sample,edition:'local'})),/scope/)
  assert.equal(calls,0)
})

test('model restatements cannot repeat or swap verified percentages',async()=>{
  const {result,events}=await run([{...answer,analysis:'在岗20%，出差80%。'}])
  assert.match(result.analysis,/在岗 8 人（80%），出差 2 人（20%）/)
  assert.doesNotMatch(JSON.stringify([result,...events]),/在岗20%|出差80%/)
})
