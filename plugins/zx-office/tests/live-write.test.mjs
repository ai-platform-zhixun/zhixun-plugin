import {test} from 'node:test'
import assert from 'node:assert/strict'
import {liveWriteStream,writePrompt} from './live-write.mjs'

import {sheetAuthority} from '../src/sheet-authority.ts'

test('synthetic sheet instruction explicitly authorizes C3 alone',()=>{
  assert.deepEqual(sheetAuthority(writePrompt('sheets')),{kind:'cell',address:'C3'})
})

function request(text,tool='insert_content'){
  return {provider:'mimo-token-plan',model:'mimo-v2.6-flash',signal:AbortSignal.timeout(5000),
    sessionId:'private-session',system:'private-system',
    messages:[{role:'user',content:[{type:'text',text}]}],
    tools:[{name:tool,description:'private-description',parameters:{private:true}}]}
}

test('live edits pass only the synthetic instruction and scoped fields to the model',async()=>{
  const result={type:'block-end',block:{type:'tool-call',name:'insert_content',id:'one',arguments:JSON.stringify({afterBlockIndex:0,html:"<p>OfficeToolWrite 周三</p>"})}}
  const calls=[]
  const run=liveWriteStream({async *stream(input){calls.push(input);yield result}},()=>{})
  const input=request('private-data\n'+writePrompt('docs')+'\nprivate-context')
  assert.deepEqual(await Array.fromAsync(run(input)),[result])
  assert.equal(calls.length,1)
  assert.ok(!JSON.stringify(calls[0]).includes('private'))
  assert.equal(calls[0].messages[0].content[0].text,writePrompt('docs'))
  assert.equal(calls[0].tools[0].name,'insert_content')
  await assert.rejects(Array.fromAsync(run(input)))
  assert.equal(calls.length,1)
})

test('live edit rejects unapproved prompts, extra media, non-test models and missing tools',async()=>{
  let calls=0
  const run=liveWriteStream({async *stream(){calls++}},()=>{})
  const valid=request(writePrompt('docs'))
  for(const input of [request('help'),request(writePrompt('docs'),'open_file'),
    {...valid,provider:'personal'}, {...valid,messages:[...valid.messages,...valid.messages]},
    {...valid,messages:[{role:'user',content:[...valid.messages[0].content,{type:'image'}]}]},
    request(writePrompt('docs')+writePrompt('slides')),request(writePrompt('sheets')+' [SheetId=file:///etc]','propose_operations')]){
    await assert.rejects(Array.fromAsync(run(input)))
  }
  assert.equal(calls,0)
})

test('live edit rejects wrong targets, excess writes and invalid responses before delivery',async()=>{
  for(const [kind,tool,data] of [
    ['docs','insert_content',{afterBlockIndex:1,html:'<p>OfficeToolWrite 周三</p>'}],
    ['docs','insert_content',{afterBlockIndex:0,html:'<p>OfficeToolWrite 周三<img src="file:///a"></p>'}],
    ['sheets','propose_operations',{operations:[{op:'set_cell',address:'C3',sheetId:'other',value:79}]}],
    ['slides','apply_ops',{ops:[{op:'setNotes',target:{slide:0},text:'OfficeToolWrite 周四'},{}]}],
    ['slides','apply_ops',null]
  ]){
    const result={type:'block-end',block:{type:'tool-call',name:tool,id:'one',arguments:JSON.stringify(data)}}
    const run=liveWriteStream({async *stream(){yield result}},()=>{})
    await assert.rejects(Array.fromAsync(run(request(writePrompt(kind)+(kind==='sheets'?' [SheetId=test]':''),tool))))
  }
})

test('editor may retry before writing, but a receipt failure cannot unlock another write',async()=>{
  const call={type:'block-end',block:{type:'tool-call',name:'insert_content',id:'one',
    arguments:JSON.stringify({afterBlockIndex:0,html:'<p>OfficeToolWrite 周三</p>'})}}
  const failure={type:'finish',reason:{kind:'error',failure:{status:503,code:'PROVIDER',message:'private'}}}
  const logs=[]
  let count=0
  const run=liveWriteStream({async *stream(){yield ++count===2?call:failure}},line=>logs.push(line))
  const input=request(writePrompt('docs'))
  assert.deepEqual(await Array.fromAsync(run(input)),[failure])
  assert.deepEqual(await Array.fromAsync(run(input)),[call])
  const receipt={...input,messages:[{role:'tool',toolCallId:'one',isError:false}]}
  assert.deepEqual(await Array.fromAsync(run(receipt)),[failure])
  await assert.rejects(Array.fromAsync(run(receipt)))
  await assert.rejects(Array.fromAsync(run(input)))
  assert.equal(count,3)
  assert.ok(logs.includes('LIVE error docs service'))
  assert.ok(!logs.join(' ').includes('private'))
})
