import assert from 'node:assert/strict'
import {randomInt} from 'node:crypto'

export async function liveSample(frame,kind){
  const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  await picker.getByText(/MiMo-V2\.6-Flash/i).waitFor({timeout:18000})
  const expected='OfficeSample'+kind+randomInt(100000,1000000)
  const result=await frame.evaluate(async({kind,expected})=>{
    const api={docs:window.desktop,sheets:window.desktopApi,slides:window.slidesApi}[kind]
    const requestId=crypto.randomUUID(),chunks=[]
    const off=api.onAiStream(part=>{if(part.requestId===requestId)chunks.push(part)})
    try{
      await api.aiStream({requestId,system:'Return the exact string requested, nothing else.',
        messages:[{role:'user',text:'Reply with '+expected}],zxEditor:kind,zxSlides:kind==='slides',maxTokens:256})
      return {done:chunks.at(-1)?.type==='done',
        match:chunks.filter(part=>part.type==='delta').map(part=>part.text).join('').trim()===expected}
    }finally{off()}
  },{kind,expected})
  assert.deepEqual(result,{done:true,match:true})
  console.log('PASS live MiMo model menu and synthetic stream',kind)
}
