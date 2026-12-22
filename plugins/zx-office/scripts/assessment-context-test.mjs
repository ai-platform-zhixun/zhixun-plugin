import assert from 'node:assert/strict'
import {files,question,verifyAnswer} from '../tests/word/evaluator/long-review.mjs'
import {mountOfficeTestHost} from './slides-actions-test.mjs'
import {modelEvents} from '../src/model.ts'

assert.ok(process.argv.includes('--live'),'Use --live only for the isolated synthetic acceptance run')
const request={
  zxRun:'synthetic',zxNoHistory:true,system:'只按证据回答。不要编造信息，150字以内。',maxTokens:2048,
  messages:[{role:'user',text:question}],tools:[],
  zxAssessment:{已填原文:[],本次附件:files}
}
const host=await mountOfficeTestHost()
try{
  const words={modelContext:()=>({session:'synthetic',lines:[],preferences:'',note:''})}
  let text=''
  for await(const event of modelEvents(host,request,AbortSignal.timeout(180000),words)){
    if(event.type==='error')throw Error(event.error)
    if(event.type==='delta')text+=event.text
  }
  console.log(JSON.stringify({chars:files[0][1].length,text}))
  verifyAnswer(text)
}finally{
  await host.close()
}
