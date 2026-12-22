import assert from 'node:assert/strict'
import {checkRevisionDisplay,checkWordPaper} from './word-theme-test.mjs'
import {join} from 'node:path'

// The original IPC remains connected. Observe only booleans for this synthetic document.
export async function verifyLiveSelection({page,frame,editor,composer,busy}){
  const box=frame.getByLabel('本次参考范围')
  await editor.evaluate(el=>{
    el.focus()
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    let node
    while(node=w.nextNode()){
      const at=node.data.indexOf('上海')
      if(at<0)continue
      window.getSelection().setBaseAndExtent(node,at,node,at+2)
      break
    }
    const original=window.desktop.aiStream
    window.zxSelectionChecks=[]
    window.desktop.aiStream=request=>{
      const body=JSON.stringify(request.messages)
      window.zxSelectionChecks.push(!!request.zxSelectionOnly&&body.includes('上海')&&!/交付验收细则|付款|KW-001/.test(body))
      return original(request)
    }
    window.restoreStream=()=>{window.desktop.aiStream=original}
  })
  await page.waitForTimeout(350)
  await box.selectOption('selected')
  try{
    await composer.fill('请调用 replace_selection 将所选文字替换为南京，只写入这两个字。')
    await composer.press('Enter')
    await busy.waitFor({state:'attached'})
    await busy.waitFor({state:'detached',timeout:110000})
    const checks=await editor.evaluate(()=>window.zxSelectionChecks)
    assert.ok(checks.length&&checks.every(Boolean),'Selected scope contained incorrect context')
    assert.match(await editor.innerText(),/交付地点：南京/)
    console.log('PASS live scoped replacement after long turn with isolated request')
  }finally{
    await editor.evaluate(()=>window.restoreStream())
    if(await box.count())assert.equal(await box.inputValue(),'nearby')
  }
}

export async function verifyProof({page,frame,editor,composer,out}){
  const panel=frame.locator('.zx-proof')
  const proof=frame.getByRole('button',{name:'AI 校对',exact:true})
  const read=frame.getByLabel('本次参考范围')
  await proof.waitFor({timeout:4000})
  assert.equal(await frame.getByRole('button',{name:'AI 翻译',exact:true}).count(),1)
  assert.equal(await frame.getByRole('button',{name:'校对全文',exact:true}).count(),0)
  assert.equal(await panel.count(),0)
  assert.equal(await read.count(),0)
  await editor.evaluate(()=>{
    const listeners=new Set()
    window.sent=[]
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream(request){
        window.sent.push(request)
        const emit=event=>listeners.forEach(fn=>fn({...event,requestId:request.requestId}))
        if(window.holdSelection){
          window.holdSelection=false
          await new Promise(resolve=>{window.finishSelection=resolve})
        }
        if(window.interruptOnce){
          if(window.interruptOnce==='reply'){emit({type:'error',errorCode:'bad_request'});return}
          window.interruptOnce='reply'
          emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'insert_content',input:{afterBlockIndex:0,html:'<p>中断前已写入</p>'}}})
          emit({type:'done',stopReason:'tool_calls'})
          return
        }
        const lastUser=request.messages.findLastIndex(m=>m.role==='user')
        const replyOnly=window.replyOnly||request.messages.slice(lastUser+1).some(m=>m.role==='tool')||!request.tools.length
        if(replyOnly)emit({type:'delta',text:'完成修改'})
        else{
          const call=(name,input)=>emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name,input}})
          if(window.translateSelection)call('replace_selection',{html:'Shanghai'})
          else if(request.zxSelectionOnly||request.tools.some(t=>t.name==='replace_selection')&&!request.tools.some(t=>t.name==='insert_content')){
            call('replace_blocks',{startBlockIndex:0,endBlockIndex:0,html:'<p>越界</p>'})
            call('replace_selection',{html:'南京'})
          }else call('insert_content',{afterBlockIndex:0,html:'<div style="display:flex"><p>排版验收</p><p>检查并排内容</p></div>'})
        }
        emit({type:'done',stopReason:replyOnly?'stop':'tool_calls'})
      },
      async aiChat({user}){
        if(!user.startsWith('['))return {ok:true,content:'款项结清\n支付'}
        const rows=JSON.parse(user)
        window.zxProofInput=rows.map(row=>row.text)
        const items=['南京','付款'].filter(q=>rows.some(row=>row.text.includes(q))).map(quote=>({p:rows.find(r=>r.text.includes(quote)).p,quote,occurrence:0,message:'请复核',suggestions:['杭州']}))
        return {ok:true,content:JSON.stringify(items)}
      }
    })
  })
  const select=async phrase=>{
    await editor.focus()
    await page.waitForTimeout(140)
    await editor.evaluate((el,text)=>{
      el.focus()
      const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      let n
      while(n=w.nextNode()){
        const i=n.data.indexOf(text)
        if(i<0)continue
        window.getSelection().setBaseAndExtent(n,i,n,i+text.length)
        return
      }
      throw Error('未找到'+text)
    },phrase)
    await page.waitForTimeout(360)
  }
  await select('上海')
  assert.equal(await read.inputValue(),'nearby')
  const busy=frame.locator('html[data-zx-writing]')
  const send=async text=>{
    await composer.fill(text)
    await composer.press('Enter')
  }
  const dock=frame.locator('.ai-dock')
  const savedWidth=await dock.evaluate(el=>el.style.width)
  for(const [theme,width] of [['dark',300],['light',360]]){
    await dock.evaluate((el,w)=>el.style.setProperty('width',w+'px','important'),width)
    await page.emulateMedia({colorScheme:theme})
    await checkWordPaper(frame,theme)
    await checkRevisionDisplay(editor)
    await dock.screenshot({path:join(out,'scope-'+theme+'.png')})
    assert.ok(await read.evaluate(el=>el.getBoundingClientRect().right<=el.closest('.ai-dock').getBoundingClientRect().right))
  }
  await dock.evaluate((el,width)=>el.style.width=width,savedWidth)
  await dock.getByRole('button',{name:'润色选中文字',exact:true}).click()
  assert.equal(await editor.evaluate(()=>window.sent.length),0)
  await dock.locator('.ai-scope-clear').click()
  await read.waitFor({state:'hidden'})
  await composer.press('Enter')
  await panel.getByText(/请先选中/).waitFor({timeout:3000})
  assert.equal(await editor.evaluate(()=>window.sent.length),0)
  await select('上海')
  await read.waitFor({timeout:3000})
  await send('请润色全文')
  await panel.getByText(/取消选区再发送/).waitFor({timeout:3000})
  assert.equal(await editor.evaluate(()=>window.sent.length),0)
  await read.selectOption('document')
  await send('结合全文解释这句话是什么意思')
  await page.waitForTimeout(600)
  await busy.waitFor({state:'detached'})
  const question=await editor.evaluate(()=>window.sent[0])
  assert.equal(question.tools.length,0)
  assert.match(JSON.stringify(question.messages),/付款/)
  assert.equal(await read.inputValue(),'nearby')
  console.log('PASS full-document reference, read-only question, whole rewrite blocked')
  const original=await editor.innerText()
  await editor.evaluate(()=>{window.replyOnly=true})
  await send('把选区改为南京')
  await dock.getByText(/选区未修改/).last().waitFor()
  await busy.waitFor({state:'detached'})
  assert.deepEqual(await editor.evaluate(()=>window.sent.at(-1).tools.map(t=>t.name)),['replace_selection'])
  assert.equal(await editor.innerText(),original)
  assert.equal(await editor.evaluate(()=>window.sent.length),3,'one corrective request, no unbounded replays')
  for(const task of ['直接改到选区','继续']){
    const count=await editor.evaluate(()=>window.sent.length)
    await send(task)
    await page.waitForTimeout(500)
    await busy.waitFor({state:'detached'})
    const sent=await editor.evaluate(()=>window.sent)
    assert.equal(sent.length,count+2,task+' '+(await dock.innerText()).slice(-180))
    assert.match(JSON.stringify(sent[count].messages.findLast(m=>m.role==='user')),/把选区改为南京/)
    assert.equal(await editor.innerText(),original)
  }
  await editor.evaluate(()=>{delete window.replyOnly})
  console.log('PASS plain reply without a tool call explicitly marked as unapplied')
  const delayedEdit=async()=>{
    await editor.evaluate(()=>{window.sent=[];window.holdSelection=true;delete window.finishSelection})
    await send('替换为南京')
    await busy.waitFor({state:'attached'})
    await editor.evaluate(async()=>{
      for(let n=0;n<100&&!window.finishSelection;n++)await new Promise(resolve=>setTimeout(resolve,50))
    })
  }
  await delayedEdit()
  await send('润色下一句')
  await panel.getByText(/输入内容已保留/).waitFor({timeout:3000})
  assert.equal(await editor.evaluate(()=>window.sent.length),1)
  await select('付款')
  await editor.evaluate(()=>window.finishSelection())
  await busy.waitFor({state:'detached',timeout:8000})
  await frame.locator('.ai-chat').getByText(/未修改.*重新选择/).first().waitFor({timeout:3000})
  assert.equal(await editor.evaluate(()=>window.sent.length),1)
  assert.match(await editor.innerText(),/交付地点：上海/)
  assert.match(await editor.innerText(),/付款/)
  const first=await editor.evaluate(()=>window.sent[0])
  assert.deepEqual(first.tools.map(t=>t.name),['replace_selection'])
  assert.match(JSON.stringify(first.messages),/交付地点/)
  console.log('PASS automatic selection scope and moved target protection')
  await select('上海')
  await delayedEdit()
  await select('上海')
  await page.keyboard.insertText('北京')
  await editor.evaluate(()=>window.finishSelection())
  await busy.waitFor({state:'detached',timeout:8000})
  assert.match(await editor.innerText(),/交付地点：北京/)
  await page.keyboard.press('Control+z')
  await editor.getByText(/交付地点：上海/).first().waitFor({timeout:3000})
  console.log('PASS manual typing wins over a late edit and remains undoable')
  const track=dock.locator('.ai-track-btn')
  await editor.evaluate(()=>{window.translateSelection=true})
  for(const enabled of [false,true]){
    if(await track.getAttribute('aria-pressed')!==String(enabled))await track.click()
    await select('上海')
    await frame.getByRole('button',{name:'AI 翻译',exact:true}).click()
    await frame.locator('.layout-menu:visible button').filter({hasText:/英语|英文/}).first().click()
    await editor.getByText(/Shanghai/).first().waitFor({timeout:6000})
    await busy.waitFor({state:'detached',timeout:8000})
    if(enabled){
      assert.equal(await editor.locator('.doc-ins').first().innerText(),'Shanghai')
      assert.equal(await editor.locator('.doc-del').first().innerText(),'上海')
    }else{
      assert.equal(await editor.locator('.doc-ins,.doc-del').count(),0)
      assert.match(await editor.innerText(),/交付地点：Shanghai/)
    }
    await editor.focus()
    await page.keyboard.press('Control+z')
    await editor.getByText(/交付地点：上海/).first().waitFor({timeout:3000})
  }
  await track.click()
  await editor.evaluate(()=>{window.translateSelection=false;window.sent=[]})
  console.log('PASS translation selection, revision and undo')
  await editor.evaluate(()=>{window.sent=[]})
  await select('上海')
  await read.selectOption('selected')
  assert.ok(await proof.isVisible())
  await composer.fill('替换为南京')
  await composer.press('Enter')
  await page.waitForTimeout(1300)
  const calls=await editor.evaluate(()=>window.sent)
  assert.ok(calls.length&&calls.every(c=>c.zxSelectionOnly))
  assert.match(JSON.stringify(calls),/上海/)
  assert.doesNotMatch(JSON.stringify(calls),/付款|交付地点/)
  assert.deepEqual(calls[0].tools.map(t=>t.name),['replace_selection'])
  assert.doesNotMatch(await editor.innerText(),/越界/)
  if(!/南京/.test(await editor.innerText()))console.log('tool result',calls.at(-1).messages.slice(-2),await frame.locator('.ai-chat').innerText())
  assert.match(await editor.innerText(),/南京/)
  console.log('PASS selection isolation, forbidden tool, inline replacement')
  if(await read.count())assert.equal(await read.inputValue(),'nearby')
  await select('付款')
  await proof.click()
  await panel.locator('article').first().waitFor({timeout:5000})
  assert.deepEqual(await editor.evaluate(()=>window.zxProofInput),['付款'])
  await dock.locator('.ai-scope-clear').click()
  await read.waitFor({state:'hidden'})
  await page.keyboard.press('F7')
  await panel.locator('article').nth(1).waitFor({timeout:4000}).catch(async error=>{
    console.log('F7',await panel.innerText(),await editor.evaluate(()=>window.zxProofInput))
    throw error
  })
  assert.ok(await editor.evaluate(()=>CSS.highlights.get('docs-grammar')?.size>0))
  await panel.screenshot({path:join(out,'proof.png')})
  await panel.locator('article').filter({hasText:'付款'}).getByText('忽略').click()
  await panel.getByText('南京').click()
  await panel.getByText('杭州').click()
  assert.ok(await editor.locator('.doc-del').count())
  assert.ok(await editor.locator('.doc-ins').count())
  assert.match(await editor.innerText(),/杭州/)
  assert.equal(await panel.locator('article').count(),0)
  await frame.getByText('审阅',{exact:true}).first().click()
  await frame.locator('button.rb-big').filter({hasText:'拼写'}).first().waitFor({timeout:2500})
  assert.equal(await frame.locator('button.rb-big').filter({hasText:/^(编辑器|翻译)$/}).count(),0)
  await frame.getByText('开始',{exact:true}).first().click()
  await proof.waitFor()
  console.log('PASS proofreading highlights, ignore, locate and accept')
  await select('付款')
  const point=await editor.evaluate(el=>{
    const r=window.getSelection().getRangeAt(0).getBoundingClientRect()
    const box=el.getBoundingClientRect()
    return {x:r.left+r.width/2-box.left,y:r.top+r.height/2-box.top}
  })
  await editor.click({position:point,button:'right'})
  await frame.locator('.ctx-menu').getByText(/同义词|近义词/).first().click({timeout:3000})
  await frame.locator('.zx-synonyms').getByText('支付').click()
  assert.match(await editor.innerText(),/支付/)
  console.log('PASS right-click synonym replacement')
  if(await read.count())await frame.locator('.ai-scope-clear').click()
  await composer.fill('插入两列内容')
  await composer.press('Enter')
  await panel.getByText(/排版提示/).waitFor({timeout:5000})
  assert.ok(await editor.evaluate(()=>window.sent.some(r=>JSON.stringify(r.messages).includes('Layout check'))))
  console.log('PASS layout feedback in the UI and model follow-up')
  await busy.waitFor({state:'detached'})
  await editor.evaluate(()=>{window.interruptOnce='insert'})
  await send('插入中断测试段落')
  await dock.getByText(/正文已写入，后续回复中断/).waitFor({timeout:8000})
  assert.equal((await editor.innerText()).split('中断前已写入').length,2)
  console.log('PASS interrupted reply preserves the single confirmed edit')
}
