import assert from 'node:assert/strict'

// Exercise the released frame and its real preload API. Only the DSH services
// in the isolated Linux host use a synthetic adapter.
export async function verifyAssistant(frame,kind,hosted){
  assert.equal(new URL(frame.url()).searchParams.has('zxSessions'),hosted)
  if(!hosted)return
  const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  await picker.getByText('模型甲',{exact:true}).waitFor({timeout:7000})
  await picker.click()
  const search=frame.getByPlaceholder('搜索模型…')
  const menu=frame.getByRole('menuitem',{name:/模型/})
  await menu.or(search).first().waitFor()
  if(!await search.isVisible())await menu.click()
  await frame.getByRole('menuitemradio').filter({hasText:'模型乙'}).first().click()
  await picker.getByText('模型乙',{exact:true}).waitFor()
  console.log('PASS model menu',kind)
  const text='合成模型校验，请用一句话回答，不修改文件。'
  const composer=frame.locator(kind==='sheets'?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
  await composer.fill(text)
  const settled=kind==='docs'?frame.page().waitForResponse(response=>
    new URL(response.url()).pathname==='/assistant'&&response.request().postDataJSON()?.op==='finish',
    {timeout:25000}).catch(()=>null):undefined
  if(kind==='docs')await composer.press('Enter')
  else await frame.locator('.ai-input-footer .ai-send-btn:visible:enabled').first().click()
  await frame.getByText('OfficeResult-beta',{exact:true}).last().waitFor({timeout:20000})
  if(settled)assert.ok((await settled)?.ok(),'Word 对话未确认落盘')
  console.log('PASS assistant composer',kind)
  const result=await frame.evaluate(async kind=>{
    const api={docs:window.desktop,sheets:window.desktopApi,slides:window.slidesApi}[kind]
    const url=new URL(location.href)
    const path='/office/'+url.searchParams.get('id')
    const call=input=>new Promise((resolve,reject)=>{
      const id=crypto.randomUUID()
      const timer=setTimeout(()=>reject(Error('会话超时 '+input.op)),8000)
      const receive=e=>{
        if(e.source!==parent||e.origin!==url.searchParams.get('zxHost')||e.data?.type!=='zx-word:reply'||e.data.id!==id)return
        removeEventListener('message',receive)
        clearTimeout(timer)
        if(e.data.error)reject(Error(input.op+' '+e.data.error))
        else resolve(e.data.value)
      }
      addEventListener('message',receive)
      parent.postMessage({type:'zx-word:request',id,input},url.searchParams.get('zxHost'))
    })
    let scope,job
    if(kind==='docs'){
      const {workspace}=await call({op:'workspace'})
      const doc=await api.zxHistory({op:'document',file:path})
      scope={workspace,doc,path}
      const {rows}=await call({...scope,op:'list'})
      if(!rows[0]?.id)throw Error('未找到编辑器创建的 Word 会话')
      job=await call({...scope,session:rows[0].id,op:'start',name:'test.docx',text:'合成会话校验'})
    }
    async function run(cancel){
      const requestId=crypto.randomUUID()
      const chunks=[]
      const off=api.onAiStream(chunk=>{if(chunk.requestId===requestId)chunks.push(chunk)})
      try{
        const response=api.aiStream({requestId,system:cancel?'fixture-cancel':'fixture-answer',
          messages:[{role:'user',text:'合成输入'}],zxRun:job?.run,zxSlides:kind==='slides'})
        if(cancel){
          await new Promise(resolve=>setTimeout(resolve,300))
          await api.aiStreamCancel(requestId)
        }
        await response
        return chunks
      }finally{off()}
    }
    const chunks=await run(false)
    const answer=chunks.filter(chunk=>chunk.type==='delta').map(chunk=>chunk.text).join('')
    const result={answer,last:chunks.at(-1)?.type}
    if(job){
      await call({...scope,...job,op:'finish',text:answer})
      const {rows}=await call({...scope,op:'list'})
      const page=await call({...scope,op:'page',session:rows[0]?.id})
      result.history=rows[0]?.id===job.session&&page.items.some(item=>item.text.includes(answer))
      const next=await call({...scope,session:job.session,op:'start',name:'test.docx',text:'取消校验'})
      await call({...scope,...next,op:'cancel'})
    }else if(kind==='sheets'){
      const before=performance.now()
      const stopped=await run(true)
      result.cancelled=performance.now()-before<8000&&!stopped.some(chunk=>chunk.type==='delta')
    }
    return result
  },kind)
  assert.equal(result.last,'done')
  assert.equal(result.answer,'OfficeResult-beta')
  if(kind==='docs')assert.equal(result.history,true)
  if(kind==='sheets')assert.equal(result.cancelled,true)
  console.log('PASS offline model stream',kind,kind==='docs'?'Word session replay and cancel':kind==='sheets'?'stream cancel':'')
}
