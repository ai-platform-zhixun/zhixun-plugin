import {kwSource} from '../scripts/dev-paths.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { elapsed, SlideProgress } from '../src/slides-progress.ts'
import { modelEvents, startModelBridge } from '../src/model.ts'
import { protectWriting } from '../scripts/writing.mjs'

test('PPT activity log appends real milestones, with one entry for each finished stream',()=>{
  const progress=new SlideProgress()
  progress.stage({stage:'style',status:'done',label:'集团汇报模板',summary:'集团汇报模板'})
  progress.begin('outline','大纲')
  const send=(type,text)=>progress.observe({type,text,requestId:'outline'})
  send('reasoning','private')
  send('delta','{"titles":["书店')
  send('delta','复盘","客流"]}')
  send('done')
  send('done')
  const earlier=progress.log
  progress.begin('page','第 2、5 页')
  progress.observe({requestId:'page',type:'delta',text:'{"pages":[{"text":["客流"]},{"text":["安排"]}]}'})
  progress.observe({requestId:'page',type:'done'})
  progress.stage({stage:'pages',status:'done',done:5,total:5,summary:'写入完成'})
  progress.stage({stage:'done',summary:'完成',total:5})
  assert.deepEqual(earlier.map(row=>row.label),['集团汇报模板','文稿大纲'])
  assert.match(earlier[1].duration,/秒|:/)
  assert.equal(earlier[1].text,'### 第 1 页　书店复盘\n### 第 2 页　客流')
  assert.deepEqual(progress.log.slice(2).map(row=>row.label),['第 2、5 页草稿','已写入 5 页'])
  assert.equal(progress.log[2].text,'### 第 2 页　客流\n### 第 5 页　安排')
  assert.doesNotMatch(JSON.stringify(progress.log),/private|titles|pages/)
  progress.reset()
  assert.deepEqual(progress.log,[])
  assert.equal(earlier.length,2)
})

test('rows keep start order and duration when a later request fails, retries and finishes first',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const p=new SlideProgress()
  p.begin('a','第 1 页')
  p.begin('b','第 2 页')
  const order=p.rows(Date.now()).map(row=>row.order)
  t.mock.timers.tick(11000)
  p.observe({requestId:'b',type:'error',text:'private failure'})
  p.begin('c','第 2 页 · 重试')
  p.observe({requestId:'c',type:'delta',text:'{"lead":"复盘"}'})
  p.observe({requestId:'c',type:'done'})
  const rows=p.rows(Date.now())
  assert.deepEqual(rows.slice(0,2).map(row=>row.order),order)
  assert.deepEqual(rows.map(row=>row.state),['running','error','done'])
  assert.deepEqual(rows.map(row=>row.duration),['0:11','11 秒','不到 1 秒'])
  assert.doesNotMatch(JSON.stringify(rows),/private/)
  p.stop()
  assert.deepEqual(p.log.map(row=>row.state),['stopped','error','done'])
})

test('PPT streams only visible outline text, even across split escapes and template fields',()=>{
  const progress=new SlideProgress()
  progress.begin('plan','大纲')
  const send=text=>progress.observe({requestId:'plan',type:'delta',text})
  const current=()=>progress.details(Date.now())[0].text
  send('重排说明\n'+'{"skills":[2],"titles":["书店')
  assert.equal(current(),'### 第 1 页　书店')
  send('经营","客\\u6')
  assert.equal(current(),'### 第 1 页　书店经营\n### 第 2 页　客')
  send('d41\\"分析\\""],"layouts":["cover"],"focus":["hidden"]}')
  assert.equal(current(),'### 第 1 页　书店经营\n### 第 2 页　客流"分析"')
  progress.reset()
  progress.begin('other','重试大纲')
  for(const text of '{"pages":[{"title":"新标题","image_queries":["hidden"],"content":"第一段\\n第二段"}]}'){
    progress.observe({requestId:'other',type:'delta',text})
  }
  assert.equal(current(),'### 第 1 页　新标题\n第一段\n第二段')
})

test('PPT keeps concurrent page drafts separate and clears replaced, ended and unrelated requests',()=>{
  const progress=new SlideProgress()
  progress.begin('a','第 2 页')
  progress.begin('b','第 3 页')
  const send=(requestId,text)=>progress.observe({requestId,type:'delta',text})
  send('a','{"pages":[{"layout":"cover","text":["青禾书')
  send('b','{"lead":"到店人数","insights":{"客流":"分时段分析"},"action":"复核')
  send('a','店","本周')
  assert.deepEqual(progress.details(Date.now()).map(row=>row.text),['青禾书店\n本周','到店人数\n分时段分析\n复核'])
  progress.end('a')
  assert.equal(send('a','late'),false)
  progress.begin('retry','第 2 页 · 重试')
  send('retry','{"elements":[{"paragraphs":[{"runs":[{"text":"销售"},{"text":"额"}]}]}]}')
  assert.equal(progress.details(Date.now())[1].text,'销售额')
  progress.reset()
  progress.begin('chat')
  send('chat','{"titles":["hidden"]}')
  assert.equal(progress.details(Date.now())[0].text,undefined)
})

test('live PPT actions identify outline, concurrent batches and only the pages being retried',()=>{
  const progress=new SlideProgress()
  progress.begin('outline','大纲')
  assert.equal(progress.details(Date.now())[0].action,'安排每页主题和顺序')
  progress.end('outline')
  progress.begin('first','第 1、2、3、4、5、6 页')
  progress.begin('second','第 7、9、10 页 · 第 2 次尝试')
  const [first,second]=progress.details(Date.now())
  assert.equal(first.action,'撰写第 1–6 页')
  assert.equal(second.action,'修订第 7、9、10 页 · 第 2 次尝试')
  progress.reset()
  assert.deepEqual(progress.details(Date.now()),[])
})

test('PPT tracks only its own active pages, hides reasoning and ignores late arrivals',t=>{
  t.mock.timers.enable({apis:['Date'],now:5000})
  const progress=new SlideProgress()
  progress.begin('a','第 1 页')
  progress.begin('b','第 2 页')
  t.mock.timers.tick(60000)
  assert.ok(!progress.observe({requestId:'b',type:'ping'}))
  assert.ok(progress.observe({requestId:'a',type:'reasoning',text:'sensitive'}))
  assert.deepEqual(progress.details(Date.now()),[
    {action:'撰写第 1 页',status:'正在撰写第 1 页'},
    {action:'撰写第 2 页',status:'正在等待模型回复'}
  ])
  progress.end('b')
  assert.ok(!progress.observe({requestId:'b',type:'delta',text:'late'}))
  t.mock.timers.tick(35000)
  assert.deepEqual(progress.details(Date.now()),[{action:'撰写第 1 页',status:'正在等待模型回复'}])
  progress.stage({stage:'pages',done:1,total:4,summary:'pages'})
  assert.equal(progress.written,'已写入 1 / 4 页')
  progress.reset()
  assert.deepEqual(progress.details(Date.now()),[])
  assert.equal(progress.written,'')
})

test('the typing hint gives way to the assistant draft without showing transport counters',t=>{
  t.mock.timers.enable({apis:['Date'],now:5000})
  const progress=new SlideProgress()
  progress.begin('a','大纲')
  const send=(type,text)=>progress.observe({requestId:'a',type,text})
  const row=()=>progress.details(Date.now())[0]
  send('reasoning','hidden')
  for(let i=0;i<426;i++)send('reasoning','more hidden')
  send('ping')
  send('usage')
  send('delta',' ')
  assert.equal(row().status,'正在安排每页主题和顺序')
  assert.doesNotMatch(JSON.stringify(row()),/hidden|427|次更新/)
  assert.equal(row().text,undefined)
  t.mock.timers.tick(5000)
  send('ping')
  assert.equal(row().status,'正在等待模型回复')
  send('delta','{"titles":["运营')
  assert.equal(row().text,'### 第 1 页　运营')
  assert.equal(row().status,'')
  send('delta','复盘"]}')
  assert.equal(row().status,'')
  assert.equal(row().text,'### 第 1 页　运营复盘')
  t.mock.timers.tick(30000)
  assert.equal(row().status,'正在等待下一段内容')
})

test('PPT excludes clarification time and separates the number written from the page in progress',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const progress=new SlideProgress()
  t.mock.timers.tick(2000)
  progress.pause(true)
  t.mock.timers.tick(240000)
  progress.pause(false)
  t.mock.timers.tick(61000)
  assert.equal(elapsed(Date.now()-progress.started),'1:03')
  progress.stage({stage:'pages',summary:'正在生成第 4/4 页',done:2,total:4})
  assert.equal(progress.written,'已写入 2 / 4 页')
  progress.stage({stage:'done',summary:'完成'})
  assert.equal(progress.written,'')
})

test('PPT continues past three minutes on model activity, expires on silence and cancels once',async t=>{
  const file='/packages/agent-core/src/electron-transport.ts'
  const source=await readFile(kwSource(file),'utf8')
  const code=protectWriting(file,source.replaceAll('\r\n','\n'),(text,from,to)=>{
    assert.equal(text.split(from).length,2)
    return text.replace(from,()=>to)
  })
  const {createIpcTransport}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(code)).toString('base64'))
  t.mock.timers.enable({apis:['setTimeout']})
  let listener,id
  const events=[]
  const transport=createIpcTransport({
    zxSlides:true,getSettings:()=>({}),unknownErrorText:()=>'unknown',timeoutErrorText:()=>'idle',
    start:request=>{id=request.requestId},cancel:()=>events.push('cancel'),
    onStream:callback=>{listener=callback;return ()=>events.push('detach')}
  })
  const start=()=>transport.stream({system:'',tools:[],messages:[]},{
    onUsage:()=>events.push('usage'),onDone:()=>events.push('done'),onError:e=>events.push(e),onDelta:()=>events.push('text')
  })
  const first=start()
  for(const type of ['reasoning','delta','ping']){
    t.mock.timers.tick(150000)
    listener({requestId:id,type,text:'increment',zxActivity:type==='ping'?'arguments':undefined})
  }
  listener({requestId:id,type:'done'})
  first.cancel()
  assert.deepEqual(events.splice(0),['text','detach','done'])
  const second=start()
  t.mock.timers.tick(200000)
  listener({requestId:id,type:'ping'})
  listener({requestId:id,type:'usage',usage:{inputTokens:272,outputTokens:388}})
  listener({requestId:id,type:'reasoning',text:''})
  t.mock.timers.tick(40000)
  second.cancel()
  listener({requestId:id,type:'delta',text:'late'})
  assert.deepEqual(events,['detach','idle','cancel'])
})

test('PPT exposes tool activity and safe provider status without echoing arguments or failure details',async()=>{
  const host={get:name=>name==='llm'?{async *stream(){
    yield {type:'tool-call-delta',index:0,argumentsDelta:'sensitive'}
    yield {type:'finish',reason:{kind:'error',failure:{code:'http',message:'sensitive',status:403}}}
  }}:{currentSelection:()=>({provider:'host',model:'mock'})}}
  const results=await Array.fromAsync(modelEvents(host,{zxSlides:true,system:'',messages:[]},new AbortController().signal))
  assert.deepEqual(results[0],{type:'ping',zxActivity:'arguments'})
  assert.match(results[1].error,/权限.*403/)
  assert.equal(results[1].retryable,false)
  assert.doesNotMatch(JSON.stringify(results),/sensitive/)
})

test('PPT bridge refreshes the three-minute idle timer only on content, then aborts a stalled stream',{timeout:8000},async t=>{
  const ready=Promise.withResolvers()
  const stopped=Promise.withResolvers()
  const host={get:name=>name==='llm'?{async *stream({signal}){
    yield {type:'reasoning-delta',index:0,text:'thinking'}
    yield {type:'text-delta',index:1,text:'output'}
    yield {type:'tool-call-delta',index:2,argumentsDelta:'{'}
    yield {type:'text-delta',index:1,text:' '}
    yield {type:'usage',usage:{}}
    signal.addEventListener('abort',()=>stopped.resolve(),{once:true})
    ready.resolve()
    await stopped.promise
  }}:{currentSelection:()=>({provider:'host',model:'mock'})}}
  const bridge=await startModelBridge(host)
  t.after(()=>bridge.close())
  const schedule=globalThis.setTimeout
  const refresh=t.mock.fn()
  let expire
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{
    const timer=schedule(fn,ms,...args)
    if(ms===180000){
      expire=fn
      t.mock.method(timer,'refresh',refresh)
    }
    return timer
  })
  const response=await fetch('http://127.0.0.1:'+bridge.port+'/model',{
    method:'POST',headers:{Authorization:'Bearer '+bridge.secret},
    body:JSON.stringify({zxSlides:true,system:'',messages:[]}),signal:AbortSignal.timeout(5000)
  })
  await ready.promise
  assert.equal(refresh.mock.callCount(),3)
  expire()
  const events=(await response.text()).trim().split('\n').map(line=>JSON.parse(line))
  assert.ok(!events.some(event=>event.type==='usage'||'usage' in event))
  assert.equal(events.at(-1).type,'error')
  assert.match(events.at(-1).error,/连续 3 分钟/)
  await stopped.promise
})
