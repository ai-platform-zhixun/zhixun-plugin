import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Replay only the model IPC. All edits, decisions and DOCX saves go through the native editor. */
export async function verifyRecovery({app, page, frame, editor, composer, click, recent, out}) {
  const html = frame.locator('html')
  const capture = async (locator,name) => {
    await locator.evaluate(el => el.scrollIntoView({block:'nearest'}))
    await app.evaluate(async ({BrowserWindow})=>{
      const win = BrowserWindow.getAllWindows()[0]
      const [w,h] = win.getContentSize()
      win.setContentSize(w+1,h)
      await win.webContents.capturePage()
      win.setContentSize(w,h)
    })
    await page.waitForTimeout(800)
    const box = await locator.boundingBox()
    if (name.startsWith('busy-')) {
      box.x -= 90
      box.width += 100
      box.y -= 8
      box.height += 60
    }
    if (name.startsWith('partial')) {
      box.y = Math.max(0,box.y - 50)
      box.height += 100
    }
    const clip = Object.fromEntries(Object.entries(box).map(([k,v]) => [k,Math.round(v)]))
    const png = await app.evaluate(async ({BrowserWindow},rect) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage(rect)).toPNG().toString('base64'),clip)
    await writeFile(join(out,name+'.png'),Buffer.from(png,'base64'))
  }
  const running = frame.locator('html[data-zx-writing]')
  const panel = frame.locator('.ai-dock')
  const partial = frame.locator('.ai-partial-card')
  await html.evaluate(() => {
    const listeners = new Set()
    const mock = window.writerTest = {
      attempts: 0, cancelled: 0, followupTools: 0, requestId: '', mode: '',
      send(chunk, requestId = mock.requestId) {
        for (const listener of listeners) listener({requestId, ...chunk})
      },
    }
    Object.assign(window.desktop, {
      onAiStream(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      async aiStreamCancel() { mock.cancelled++ },
      async aiStream({requestId, messages, tools}) {
        mock.requestId = requestId
        const send = chunk => mock.send(chunk, requestId)
        // A stale selection may stop the loop immediately. No later request may have tools.
        if (mock.mode === 'changed-selection') {
          if (!document.documentElement.hasAttribute('data-test-await-tool')) {
            if (tools.some(tool=>tool.name==='replace_selection')) document.documentElement.setAttribute('data-test-await-tool','')
            return
          }
          mock.followupTools+=tools?.length??0
          send({type:'delta',text:'未执行修改。'})
          send({type:'done'})
          return
        }
        if (tools.length) {
          send({type:'usage',usage:{inputTokens:272,outputTokens:388}})
          if (messages.at(-1).role === 'tool') {
            send({type:'delta', text:'已续写。'})
          } else {
            const target = mock.mode === 'whole' ? {replaceDocument:true} : {afterBlockIndex:mock.mode === 'pending' ? 4 : 2}
            send({type:'tool-call', toolCall:{id:crypto.randomUUID(), name:'write_document', input:{plan:'起草测试', ...target}}})
          }
          send({type:'done'})
          return
        }
        mock.attempts++
        if(mock.mode==='denied'||mock.mode==='disconnected'){
          send({type:'error',error:mock.mode==='denied'?'模型访问被拒绝，请检查账号权限。 (HTTP 403)':'模型响应提前中断，未收到结束标记。'})
          return
        }
        if (mock.mode === 'resume') {
          if (mock.attempts === 1) {
            send({type:'delta',text:'<p>前半段落</p><p>未完成'})
            send({type:'error',errorCode:'network'})
          } else if(mock.attempts === 2) {
            send({type:'error',errorCode:'network'})
          } else {
            send({type:'delta',text:'<p>前半段落</p><p>续写末段</p>'})
            send({type:'done'})
          }
          return
        }
        if (mock.mode === 'invalid' || (mock.mode === 'retry' && mock.attempts === 1)) {
          send({type:'delta', text:'<tool ca'})
          send({type:'delta', text:'ll><p>异常指令</p></tool call>'})
          send({type:'done'})
          return
        }
        send({type:'delta', text:'<p>' + mock.mode + '草稿</p>'})
        if (mock.mode === 'retry') send({type:'done'})
        if (mock.mode === 'discard' || mock.mode === 'pending') {
          send({type:'delta', text:'<p>坏尾部<tool_call>异常指令</tool_call></p>'})
          send({type:'error',errorCode:'network'})
        }
      }
    })
  })
  const send = async mode => {
    await html.evaluate((_,mode) => Object.assign(window.writerTest, {mode, attempts:0}) && true, mode)
    const count = await frame.locator('.ai-msg-user').count()
    await composer.fill(mode==='changed-selection'?'请润色选中文字':'文档验收 ' + mode)
    await composer.press('Enter')
    await frame.locator('.ai-msg-user').nth(count).waitFor()
  }
  const done = async () => {
    await running.waitFor({state:'detached'})
    assert.doesNotMatch(await editor.innerText(), /异常指令|<tool|坏尾部/)
  }
  const type = async (key, text) => {
    await editor.focus()
    await page.keyboard.press(key)
    await page.keyboard.type(text)
  }
  const attempts = () => html.evaluate(() => window.writerTest.attempts)
  const last = frame.locator('.ai-msg-assistant').last()
  const initial = await editor.innerText()
  if(process.argv.includes('--sessions')){
    await frame.locator('.ai-panel-header [aria-label="新对话"]:enabled').waitFor()
    await editor.focus()
    await page.keyboard.press('Control+Home')
    await page.keyboard.press('Shift+ArrowRight')
    await send('changed-selection')
    await frame.locator('html[data-test-await-tool]').waitFor({state:'attached'})
    const label=frame.locator('.ai-busy-label').filter({hasText:'智询处理中'}).first()
    for(const scheme of ['dark','light']){
      await page.emulateMedia({colorScheme:scheme})
      await frame.locator(scheme==='dark'?'.ai-busy-layer.dark':'.ai-busy-layer:not(.dark)').first().waitFor()
      await label.waitFor({timeout:4000})
      const colors=await label.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color])
      assert.deepEqual(colors,scheme==='dark'
        ? ['rgb(87, 40, 24)','rgb(255, 213, 185)']
        : ['rgb(255, 227, 209)','rgb(134, 45, 19)'],scheme+' Word busy label')
      await capture(label,'busy-'+scheme)
    }
    await editor.focus()
    await page.keyboard.press('Control+End')
    await html.evaluate(()=>{
      const mock=window.writerTest
      mock.send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'replace_selection',input:{html:'旧选区'}}})
      mock.send({type:'done'})
    })
    await done()
    await label.waitFor({state:'hidden',timeout:4000})
    assert.equal(await html.evaluate(()=>window.writerTest.followupTools),0)
    assert.equal(await attempts(),0)
    assert.equal(await editor.innerText(),initial)
    assert.match(await last.innerText(),/原文或选区已变化，未修改正文/)
    console.log('PASS changing a real selection before first write prevented the stale tool')
    await send('mapped')
    await editor.getByText('mapped草稿',{exact:true}).first().waitFor()
    await frame.locator('.ai-busy-frame').first().waitFor()
    await frame.locator('.ai-busy-label').filter({hasText:'智询草稿'}).first().waitFor()
    const checks=await page.evaluate(()=>window.checked||0)
    await editor.focus()
    await page.keyboard.press('Control+Home')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(n=>window.checked>n,checks,{timeout:6000})
    await page.waitForTimeout(150)
    assert.equal(await partial.count(),0)
    await type('Control+Home','手动保留')
    await page.keyboard.press('Control+Home')
    await page.keyboard.press('Shift+ArrowRight')
    await page.waitForFunction(n=>window.checked>n+1,checks,{timeout:6000})
    await html.evaluate(()=>{
      window.writerTest.send({type:'delta',text:'<p>映射后的内容</p>'})
      window.writerTest.send({type:'done'})
    })
    await done()
    assert.match(await editor.innerText(),/手动保留30/)
    assert.match(await editor.innerText(),/映射后的内容/)
    await frame.locator('.ai-busy-frame').first().waitFor({state:'hidden'})
    assert.equal(await panel.locator('.ai-usage-chip,.ai-message-usage,[role=alert]').count(),0)
    await page.keyboard.press('ArrowRight')
    console.log('PASS real host checks, preview, caret, unrelated paragraph and selection survived')
    await send('resume')
    await partial.waitFor()
    await partial.getByText('查看草稿',{exact:true}).click()
    await editor.getByText('前半段落',{exact:true}).first().waitFor()
    await page.getByText('等待确认',{exact:true}).waitFor()
    assert.equal(await composer.count(),0)
    assert.equal(await frame.locator('.ai-msg-streaming').count(),0)
    await capture(partial,'partial-resume')
    await partial.getByText('继续生成',{exact:true}).click()
    await partial.getByText('未能继续生成',{exact:true}).waitFor()
    assert.equal(await attempts(),2)
    await page.waitForTimeout(2300)
    await partial.getByText('继续生成',{exact:true}).click()
    await done()
    assert.equal(await attempts(),3)
    for(const part of ['前半段落','续写末段'])assert.equal((await editor.innerText()).split(part).length,2)
    assert.doesNotMatch(await editor.innerText(),/未完成/)
    console.log('PASS failed continuation retained prefix, retry applied exactly once')
    await send('conflict')
    await editor.getByText('conflict草稿',{exact:true}).first().waitFor()
    await editor.getByText('conflict草稿',{exact:true}).first().click()
    await type('End','-MINE')
    await done()
    assert.match(await last.innerText(),/已停写/)
    assert.match(await editor.innerText(),/conflict草稿-MINE/)
    assert.equal(await partial.count(),0)
    await click('保存')
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await click('新建')
    await editor.getByText(/手动保留/).first().waitFor({state:'detached'})
    await click('文档首页')
    await recent.click()
    await editor.getByText(/手动保留/).first().waitFor()
    const reopened=await editor.innerText()
    for(const part of ['手动保留','映射后的内容','前半段落','续写末段','conflict草稿-MINE'])
      assert.equal(reopened.split(part).length,2,part)
    console.log('PASS real host overlapping edit retained and all markers reopened once')
    if(process.argv.includes('--revoke')){
      await frame.locator('.ai-panel-header [aria-label="新对话"]:enabled').waitFor()
      await send('discard')
      await partial.waitFor()
      await page.evaluate(()=>{window.revokeSession=true})
      await partial.waitFor({state:'hidden',timeout:8000})
      await done()
      assert.equal(await editor.innerText(),reopened)
      assert.equal(await panel.locator('[role=alert]').count(),0)
      await composer.waitFor()
      console.log('PASS revoked session closed the pending decision and released the composer without writing')
    }
    return
  }
  for(const [mode,count,notice] of [['denied',1,/账号权限/],['disconnected',2,/连接中断/]]){
    await send(mode)
    await done()
    assert.equal(await attempts(),count)
    assert.equal(await editor.innerText(),initial)
    assert.match(await last.innerText(),notice)
    assert.equal(await partial.count(),0)
  }
  console.log('PASS Word permission denial without retry, one retry after interruption, original retained')
  await send('invalid')
  await done()
  assert.equal(await attempts(),2)
  assert.equal(await editor.innerText(),initial)
  assert.match(await last.innerText(), /异常格式/)
  await panel.getByRole('button',{name:'重新生成',exact:true}).waitFor()
  await send('discard')
  await partial.waitFor()
  await partial.getByText('放弃',{exact:true}).click()
  await done()
  assert.equal(await editor.innerText(),initial)
  assert.match(await last.innerText(), /已放弃/)
  console.log('PASS invalid stream capped, partial discard')
  await send('conflict')
  await editor.getByText('conflict草稿',{exact:true}).first().waitFor()
  await type('Control+End','-MINE')
  await done()
  assert.match(await last.innerText(),/已停写/)
  assert.equal(await html.evaluate(()=>window.writerTest.cancelled),1)
  await html.evaluate(() => {
    window.writerTest.send({type:'delta', text:'<p>迟到</p>'})
    window.writerTest.send({type:'done'})
  })
  assert.match(await editor.innerText(),/conflict草稿-MINE/)
  assert.doesNotMatch(await editor.innerText(),/迟到/)
  assert.equal(await panel.getByText('回滚',{exact:true}).count(),0)
  await capture(last,'conflict-message')
  console.log('PASS conflict, late callbacks ignored')
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setContentSize(1040,800))
  await page.emulateMedia({colorScheme:'dark'})
  await capture(last,'conflict-dark')
  await send('format')
  await editor.getByText('format草稿',{exact:true}).first().waitFor()
  await editor.getByText('format草稿',{exact:true}).first().click()
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+ArrowLeft')
  const selected = await editor.evaluate(el=>el.ownerDocument.getSelection().toString())
  assert.equal(selected,'稿')
  const markup = await editor.innerHTML()
  await frame.locator('button:visible').filter({hasText:/^B$/}).first().click()
  await page.waitForTimeout(350)
  assert.notEqual(markup,await editor.innerHTML())
  await done()
  assert.match(await last.innerText(),/已停写/)
  assert.match(await editor.innerText(),/format草稿/)
  console.log('PASS format-only edit')
  // Leave the one-character format selection before testing an append at the document end.
  await panel.locator('.ai-scope-clear').click()
  await panel.locator('.ai-scope-clear').waitFor({state:'hidden'})
  await send('pending')
  await partial.waitFor()
  await editor.getByText('pending草稿',{exact:true}).first().waitFor()
  await type('Control+End','-KEEP')
  await done()
  assert.equal(await partial.count(),0)
  assert.match(await editor.innerText(),/pending草稿-KEEP/)
  await send('whole')
  await editor.getByText('whole草稿',{exact:true}).first().waitFor()
  await type('Control+End','-WHOLE')
  await done()
  assert.match(await last.innerText(),/整篇改写/)
  assert.match(await editor.innerText(),/-KEEP-WHOLE/)
  assert.doesNotMatch(await editor.innerText(),/whole草稿/)
  console.log('PASS edit during pending choice and whole rewrite')
  await send('adopt')
  await editor.getByText('adopt草稿',{exact:true}).first().waitFor()
  await panel.getByRole('button',{name:'停止',exact:true}).click()
  await partial.waitFor()
  assert.ok(await partial.evaluate(el=>el.scrollWidth <= el.clientWidth))
  assert.equal(await running.count(),1)
  await capture(partial,'partial-message')
  await partial.getByText('采用',{exact:true}).click()
  await done()
  assert.match(await last.innerText(),/已采用/)
  assert.equal((await editor.innerText()).split('adopt草稿').length,2)
  await page.emulateMedia({colorScheme:'light'})
  await send('retry')
  await done()
  assert.equal(await attempts(),2)
  assert.equal((await editor.innerText()).split('retry草稿').length,2)
  await type('Control+Home','SAFE-')
  assert.equal(await panel.getByText('回滚',{exact:true}).count(),0)
  console.log('PASS manual stop, adopt once, retry once, stale rollback hidden')
  assert.match(await editor.innerText(),/SAFE-30/)
  await click('保存')
  await page.waitForTimeout(500)
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await click('新建')
  await editor.getByText(/SAFE-/).first().waitFor({state:'detached'})
  await click('文档首页')
  await recent.click()
  await editor.getByText(/SAFE-30/).first().waitFor({state:'attached'})
  const reopened = await editor.innerText()
  for (const marker of ['SAFE-30','conflict草稿-MINE','pending草稿-KEEP-WHOLE','retry草稿','adopt草稿','KW-001'])
    assert.equal(reopened.split(marker).length,2,marker)
  assert.doesNotMatch(reopened,/异常指令|坏尾部|迟到|discard草稿/)
  await panel.getByText(/文档验收 retry/).first().waitFor()
  assert.equal(await page.locator('.zx-office [aria-label="版本历史"]').count(),0)
  console.log('PASS recovery saved, reopened and restored conversation')
}
