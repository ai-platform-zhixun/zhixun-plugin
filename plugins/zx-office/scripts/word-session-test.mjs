/** Isolated synthetic Word document and host Session acceptance. */
import assert from 'node:assert/strict'
import { join } from 'node:path'

export async function verifyWordSessions({page,frame,editor,click,recent,live,out,fixture,memoryCode}){
  const contract=fixture?page.locator('.zx-docs button').filter({hasText:'contract.docx'}).first():recent
  const newDocument=async()=>{
    await click('新建')
    await page.locator('.zx-current').filter({hasText:'未命名'}).waitFor()
  }
  const bar=frame.locator('.zx-word-sessions')
  const header=frame.locator('.ai-panel-header')
  const history=header.getByRole('button',{name:'历史会话'})
  const fresh=header.getByRole('button',{name:'新对话',exact:true})
  const menu=frame.getByRole('dialog',{name:'本文历史'})
  const open=async()=>{
    await history.click()
    await menu.waitFor()
    assert.equal(await menu.getByText(/接续对话|确认任务摘要/).count(),0)
    assert.equal(await menu.getByText(/旧版记录/).count(),0)
  }
  const current=async()=>{
    await open()
    const id=await menu.locator('[data-session][aria-current=true]').evaluateAll(rows=>rows[0]?.dataset.session??'')
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'hidden'})
    return id
  }
  const choose=async id=>{
    await open()
    await menu.locator('[data-session="'+id+'"]').click()
    await menu.waitFor({state:'hidden'})
  }
  const prompt=frame.locator('.ai-dock textarea:visible').first()
  const waitReady=async()=>{
    await header.locator('[aria-label="历史会话"]:enabled').or(bar.getByRole('alert')).first().waitFor()
    const error=await bar.locator('[role=alert]').textContent({timeout:220}).catch(()=>null)
    if(error)throw Error(error)
  }
  const submit=async (text,expect=/收到/,checkFirst=false)=>{
    if(checkFirst)await prompt.evaluate(()=>{
      const api=window.desktop
      const stream=api.aiStream
      api.aiStream=async request=>{
        api.aiStream=stream
        await new Promise(resolve=>{window.zxResumeFirst=resolve})
        delete window.zxResumeFirst
        return stream.call(api,request)
      }
    })
    await prompt.fill(text)
    await prompt.press('Enter')
    if(checkFirst){
      const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
      try{
        const panel=await (await prompt.elementHandle()).ownerFrame()
        await panel.waitForFunction(()=>!!window.zxResumeFirst)
        await frame.locator('.ai-stop-btn:enabled').first().waitFor()
        for(const theme of ['dark','light']){
          await page.emulateMedia({colorScheme:theme})
          await frame.locator('.ai-input-footer:visible').first().screenshot({path:join(out,'word-first-model-'+theme+'.png')})
          assert.ok(await picker.isDisabled())
          assert.equal((await picker.innerText()).trim(),'备用模型')
        }
      }finally{await prompt.evaluate(()=>window.zxResumeFirst?.())}
    }
    try{
      await frame.locator('.ai-msg-assistant').last().or(bar.getByRole('alert')).first().waitFor({state:'attached',timeout:40000})
      await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:120000})
      if(await bar.getByRole('alert').count())throw Error(await bar.innerText())
      await frame.locator('.ai-msg-assistant').last().waitFor()
      assert.match(await frame.locator('.ai-msg-assistant').last().innerText(),expect)
    }catch(err){console.log('Word session state',await bar.innerText());throw err}
  }
  await waitReady()
  assert.equal(await bar.getByLabel('选择工作区').count(),0)
  assert.equal(await bar.getByText(/个人工作区|完整会话|文档工作区/).count(),0)
  const cdp=await page.context().newCDPSession(page)
  try{
    for(const [width,theme] of [[1024,'dark'],[1440,'light']]){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false})
      await page.emulateMedia({colorScheme:theme})
      await header.screenshot({path:join(out,'auto-session-'+theme+'.png'),timeout:5000})
      assert.ok(await header.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
  }finally{await cdp.send('Emulation.clearDeviceMetricsOverride');await cdp.detach()}
  assert.equal(await current(),'')
  await fresh.click()
  await waitReady()
  assert.equal(await current(),'')
  console.log('PASS no conversation created on open or new, 1024 dark and 1440 light')
  if(!live)return
  if(memoryCode){
    await submit('请仅回答个人偏好中记录的我的个人写作代号。没有记录请回答未知。不要修改文件。',new RegExp(memoryCode))
    await fresh.click()
    await waitReady()
    console.log('PASS real model recalled the random personal preference in Word')
  }
  if(fixture){
    await current()
    assert.equal(await frame.getByText('只读旧记录',{exact:true}).count(),0)
  }
  const one='第一项复核。付款期限按 45 天复核。请只回答“收到”，不要修改文件。'
  const two='第二项汇报。请只回答“收到”，不要修改文件。'
  const model=frame.locator('.zx-model button:enabled')
  const change=async name=>{
    await model.click()
    await frame.getByRole('menuitem',{name:/模型/}).click()
    await frame.getByRole('menuitemradio',{name,exact:true}).click()
    await model.getByText(name,{exact:true}).waitFor()
  }
  if(fixture){
    await model.getByText('初始模型').waitFor()
    await change('备用模型')
    assert.equal(await current(),'')
  }
  await submit(one,/收到/,!!fixture)
  if(fixture)await model.getByText('备用模型').waitFor()
  const id=await current()
  assert.ok(id)
  await open()
  assert.equal(await menu.locator('[data-session]').count(),1)
  for(const theme of ['dark','light']){
    await page.emulateMedia({colorScheme:theme})
    await menu.screenshot({path:join(out,'auto-history-'+theme+'.png')})
    assert.ok(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await submit(fixture?'请继续核对。只回答“收到”，不要修改文件。':'上次我要求按几天复核？只回复数字，不要修改文件。',fixture?/收到/:/45/)
  await waitReady()
  assert.equal(await current(),id)
  assert.equal(await bar.locator('textarea').count(),0)
  console.log('PASS follow-up stayed in the same conversation without manual summary')
  await fresh.click()
  await waitReady()
  await submit(two)
  const second=await current()
  assert.notEqual(id,second)
  if(fixture)await change('初始模型')
  if(fixture){
    const hits=await page.evaluate(()=>window.historyProvider.search('contract.docx',new AbortController().signal,20))
    assert.deepEqual(new Set(hits.map(hit=>hit.key)),new Set([id,second]))
    await page.locator('.zx-book-title [data-zx-writing]').waitFor({state:'hidden'})
    await prompt.fill('保留未发送的输入')
    await assert.rejects(page.evaluate(key=>window.historyProvider.open(key),id),/当前会话的输入/)
    assert.equal(await prompt.inputValue(),'保留未发送的输入')
    assert.equal(await current(),second)
    await prompt.fill('')
    await page.evaluate(key=>window.historyProvider.open(key),id)
    assert.equal(await current(),id)
    await frame.locator('.ai-msg-historic').filter({hasText:one}).first().waitFor()
    await newDocument()
    await editor.getByText(/30 天内付款/).first().waitFor({state:'detached'})
    await page.evaluate(key=>window.historyProvider.open(key),second)
    await editor.getByText(/30 天内付款/).first().waitFor()
    assert.equal(await current(),second)
    console.log('PASS global search restored the exact Word conversation in the same and a different document')
  }
  await newDocument()
  await editor.getByText(/30 天内付款/).first().waitFor({state:'detached'})
  await click('文档首页')
  if(fixture)await page.locator('.zx-actions nav').getByText('办公首页',{exact:true}).click()
  await contract.click()
  await editor.getByText(/30 天内付款/).first().waitFor()
  await waitReady()
  assert.equal(await current(),second)
  await open()
  await frame.locator('.ai-panel').first().screenshot({path:join(out,'0140-choose-session.png')})
  await editor.click()
  await menu.waitFor({state:'hidden'})
  await choose(id)
  if(fixture)await model.getByText('备用模型').waitFor()
  await frame.locator('.ai-msg-historic').filter({hasText:one}).first().waitFor()
  assert.equal(await frame.locator('.ai-msg-historic').filter({hasText:two}).count(),0)
  await newDocument()
  await editor.getByText(/30 天内付款/).first().waitFor({state:'detached'})
  await click('文档首页')
  await contract.click()
  await editor.getByText(/30 天内付款/).first().waitFor()
  await waitReady()
  assert.equal(await current(),id)
  await choose(second)
  if(fixture){
    await model.getByText('初始模型').waitFor()
    console.log('PASS Word model selection follows the linked conversation across reopen and history navigation')
  }
  await frame.locator('.ai-msg-historic').filter({hasText:two}).first().waitFor()
  assert.equal(await frame.locator('.ai-msg-historic').filter({hasText:one}).count(),0)
  assert.equal(await frame.locator('.ai-msg-historic').filter({hasText:'付款期限按 45 天复核'}).count(),0)
  console.log('PASS distinct host conversations, last viewed session restored on reopen, no mixed history')
  assert.ok(await editor.isVisible())
  assert.equal(await bar.locator('select').count(),0)
  await header.screenshot({path:join(out,'0140-switched.png')})
  console.log('PASS selected conversation displayed in Word without leaving the editor')
  if(fixture){
    await page.locator('.zx-word-open').click()
    await frame.locator('.ai-msg-historic').filter({hasText:'请保留环比口径。'}).first().waitFor({state:'attached'})
    assert.equal(await current(),fixture.source)
    console.log('PASS delivered DOCX opens a copy with the original host conversation')
    await prompt.evaluate(()=>{
      const listeners=new Set()
      Object.assign(window.desktop,{
        onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
        async aiStream({requestId,messages}){
          const emit=chunk=>listeners.forEach(fn=>fn({requestId,...chunk}))
          if(messages.at(-1).role==='tool')emit({type:'delta',text:'收到，已调整付款期限和交付地点。'})
          else emit({type:'tool-call',toolCall:{name:'apply_ops',id:crypto.randomUUID(),input:{ops:[
            {op:'findReplace',find:'30 天',replace:'45 天',matchCase:true,target:{blockIndexes:[0]}},
            {op:'findReplace',find:'上海',replace:'苏州',matchCase:true,target:{blockIndexes:[1]}}
          ]}}})
          emit({type:'done'})
        }
      })
    })
    await prompt.fill('将付款期限改成 45 天，交付地点改为苏州。')
    await prompt.press('Enter')
    await editor.getByText(/苏州/).first().waitFor({timeout:8000}).catch(async()=>{
      console.log('Edit status',await bar.innerText(),await frame.locator('.ai-msg-assistant').allInnerTexts())
      throw Error('两段修改没有应用')
    })
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
    assert.match(await editor.innerText(),/45 天/)
    await page.getByText('未保存',{exact:true}).waitFor()
    await click('保存')
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await fixture.saved()
    await newDocument()
    await editor.getByText(/苏州/).first().waitFor({state:'detached'})
    await click('文档首页')
    await page.getByRole('group',{name:'文档导航'}).getByRole('button',{name:'最近文件',exact:true}).click()
    await page.locator('.zx-docs button').filter({hasText:'工作副本'}).first().click()
    await editor.getByText(/苏州/).first().waitFor()
    await waitReady()
    assert.equal(await current(),fixture.source)
    await frame.locator('.ai-msg-historic').filter({hasText:'已保存。'}).first().waitFor()
    await page.locator('.zx-word-open').click()
    await page.getByText('打开交付版',{exact:true}).click()
    await editor.getByText(/30 天/).first().waitFor()
    assert.doesNotMatch(await editor.innerText(),/苏州/)
    console.log('PASS two paragraphs changed and saved, working copy reopened, original delivery intact')
    await editor.click()
    await page.keyboard.type('KEEP')
    await page.getByText('未保存',{exact:true}).waitFor()
    await assert.rejects(page.evaluate(key=>window.historyProvider.open(key),second),/保存/)
    assert.match(await editor.innerText(),/KEEP/)
    console.log('PASS search refused to replace an edited document, original input retained')

  }
}

export function mockWordHost(){
  window.fetch=async(_,options)=>{
    const input=JSON.parse(options.body)
    if(input.doc)window.zxDoc=input.doc
    if(!input.op)return Response.json({url:window.zxTestUrl})
    const {body,status}=await window.zxWordRequest(input)
    return Response.json(body,{status})
  }
  window.zxMock={
    get:key=>key==='uiWorkspace'?{registerWorkbenchHistory(provider){
      window.historyProvider=provider
      return ()=>{if(window.historyProvider===provider)delete window.historyProvider}
    }}:({list:{getSnapshot:()=>key==='sessions'
      ?{byId:{project:{id:'project',retainedBy:{mainView:1}}}}
      :{items:[{workspaceId:'b',title:'财务部',sessionIds:['project']},
        {workspaceId:'a',title:'默认',sessionIds:[window.zxSource]}],archivedSessionIds:[]},subscribe:()=>()=>{}}}),
    uiWorkspace:{openSession(){throw Error('Unexpected main chat navigation')}}
  }
}
