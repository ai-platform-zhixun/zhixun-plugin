import {kwSource} from '../scripts/dev-paths.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { writerFragment, hasProtocol, retryWriter, joinDraft, continuationPrompt } from '../src/writing.ts'
import { protectWriting } from '../scripts/writing.mjs'

test('stream only complete blocks, including nested lists, formulas and tables', () => {
  const prefix = '<h2>标题</h2><ul><li>清单</li></ul>'
  const tail = '<table><tr><td>第一行</td></tr></table><p>合同<strong>45</strong>天</p>'
  assert.deepEqual(writerFragment(prefix + tail), {text: prefix + tail})
  assert.deepEqual(writerFragment('<formula>x+y</formula>'), {text:'<formula>x+y</formula>'})
  assert.deepEqual(writerFragment(prefix + '<p>中断'), {text:prefix, complete:false})
  assert.deepEqual(writerFragment('<p>   </p>'), {text:'', complete:false})
  assert.deepEqual(writerFragment('说明文字'), {text:'', complete:false})
  assert.deepEqual(writerFragment('```html\n' + prefix + '\n```'), {text:prefix})
})

test('no split of an invalid response can expose tool text in a draft or its final result', () => {
  const prefix = '<p>安全段落</p>'
  for (const attack of ['<tool call><p>坏</p></tool call>', '<p>&lt;tool_call&gt;坏</p>',
    '<p>{"name":"write_document","arguments":{}}</p>', '<invoke name="x">坏</invoke>',
    '<p><｜tool▁calls▁begin｜>坏</p>', '<p><think>坏</think></p>']) {
    const stream = prefix + attack + '<p>后文</p>'
    for (let i = prefix.length; i <= stream.length; i++)
      assert.equal(writerFragment(stream.slice(0,i)).text,prefix)
    assert.equal(writerFragment(attack).text,'')
  }
  assert.equal(hasProtocol('<p>这是一份工具调用说明</p>'),false)
  assert.equal(hasProtocol('<tool call name="insert_content">'),true)
})

test('retry transient empty streams only', () => {
  for (const msg of ['网络连接中断','empty reply','timeout']) assert.ok(retryWriter(msg))
  for (const msg of ['401','网络限流','额度不足','stopped']) assert.ok(!retryWriter(msg))
})

test('native IPC ends idle requests even with pings, cancels once and ignores late callbacks', async t => {
  const file = '/packages/agent-core/src/electron-transport.ts'
  const source = await readFile(kwSource(file),'utf8')
  const ts = protectWriting(file, source.replaceAll('\r\n','\n'), (text,from,to) => {
    assert.equal(text.split(from).length,2)
    return text.replace(from,()=>to)
  })
  const { createIpcTransport } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(ts)).toString('base64'))
  t.mock.timers.enable({apis:['setTimeout']})
  const events = []
  let emit
  const transport = createIpcTransport({
    getSettings:()=>({}), unknownErrorText:()=>'unknown', timeoutErrorText:()=>'timeout',
    onStream(listener) {
      emit = listener
      return () => events.push('detach')
    },
    start({requestId}) {
      const listener = emit
      emit = (type,text,zxActivity) => listener({requestId,type,text,zxActivity})
    },
    cancel:()=>events.push('cancel')
  })
  const start = (tools=[]) => transport.stream({system:'',messages:[],tools},{
    onError:error=>events.push(error), onDelta:text=>events.push(text), onDone:()=>events.push('done')
  })
  const first = start()
  t.mock.timers.tick(40_000)
  emit('ping')
  emit('reasoning','thinking')
  t.mock.timers.tick(5_000)
  emit('delta','late')
  first.cancel()
  assert.deepEqual(events.splice(0),['detach','timeout','cancel'])
  const second = start()
  t.mock.timers.tick(40_000)
  emit('delta','ok')
  t.mock.timers.tick(10_000)
  second.cancel()
  emit('done')
  t.mock.timers.tick(180_000)
  assert.deepEqual(events.splice(0),['ok','detach','cancel','done'])
  start()
  for (let i=0;i<4;i++) {
    t.mock.timers.tick(40_000)
    emit('delta','more')
  }
  t.mock.timers.tick(20_000)
  assert.deepEqual(events.slice(-3),['detach','timeout','cancel'])
  events.length=0
  globalThis.zxWordRun='fixture'
  try{
    start([{name:'write_document'}])
    t.mock.timers.tick(40_000)
    emit('reasoning','thinking')
    t.mock.timers.tick(40_000)
    emit('ping',undefined,'arguments')
    t.mock.timers.tick(40_000)
    assert.deepEqual(events,[])
    emit('reasoning',' ')
    emit('ping')
    t.mock.timers.tick(5_000)
    assert.deepEqual(events.splice(0),['detach','timeout','cancel'])
    start([{name:'draft_minutes'}])
    t.mock.timers.tick(40_000)
    emit('reasoning','reading the supplied material')
    t.mock.timers.tick(40_000)
    emit('ping',undefined,'arguments')
    t.mock.timers.tick(40_000)
    assert.deepEqual(events,[])
    emit('ping')
    t.mock.timers.tick(5_000)
    assert.deepEqual(events.splice(0),['detach','timeout','cancel'])
    start([{name:'draft_minutes'}])
    for(let i=0;i<4;i++){
      t.mock.timers.tick(40_000)
      emit('reasoning','still working')
    }
    t.mock.timers.tick(20_000)
    assert.deepEqual(events,['detach','timeout','cancel'])
  }finally{delete globalThis.zxWordRun}
})

test('resume accepts only complete new blocks, removing repeated prefix or tail',()=>{
  const first='<h1>经营情况</h1>'
  const part='<p>第一段</p>'
  const next='<p>第二段内容较长，用于核对段落衔接是否正确。</p>'
  const base=first+part
  for(const tail of [next,part+next,base+next])assert.equal(joinDraft(base,tail),base+next)
  for(const tail of ['',first,part,base])assert.equal(joinDraft(base,tail),base)
  const many=part.repeat(3000)
  assert.equal(joinDraft(first+many,many+next),first+many+next)
  const safe=writerFragment(base+'<p>残缺<tool_call>').text
  assert.equal(safe,base)
  assert.ok(!continuationPrompt('写通知',safe).includes('残缺'))
})
