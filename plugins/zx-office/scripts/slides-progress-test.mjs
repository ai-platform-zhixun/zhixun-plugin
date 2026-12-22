import assert from 'node:assert/strict'
import {join} from 'node:path'

/** Hold a synthetic outline open until the isolated renderer has painted both themes. */
export async function verifySlideProgress({page,app,out}){
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  const frame=page.frameLocator('.zx-slides-frame')
  const title=page.locator('.zx-slides .zx-book-title')
  const composer=frame.locator('.ai-dock textarea:visible').first()
  const activity=frame.locator('.zx-slide-activity')
  const card=frame.locator('.deck-progress-card').last()
  await title.filter({hasText:'1 / 1'}).waitFor({timeout:30000})
  await composer.evaluate(()=>{
    const listeners=new Set()
    window.probe={started:0,cancelled:0}
    Object.assign(window.slidesApi,{
      onAiStream(listener){listeners.add(listener);return ()=>listeners.delete(listener)},
      async aiStream({requestId,tools,system,zxSlides}){
        if(!zxSlides)throw Error('Missing slide request flag')
        window.probe.started++
        const emit=chunk=>{for(const listener of listeners)listener({...chunk,requestId})}
        if(tools?.length){
          emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'generate_deck',input:{topic:'合成样本',approx_pages:4}}})
        }else if(system.includes('deck visual designer')){
          emit({type:'delta',text:'白底，墨绿色标题。'})
        }else{
          window.probe.delta=text=>emit({type:'delta',text})
          window.probe.fail=()=>emit({type:'error',error:'模型访问被拒绝，请检查账号权限。 (HTTP 403)',retryable:false})
          window.probe.outline=count=>{
            const pages=Array.from({length:count},(_,i)=>({title:'样本章节'+(i+1),content:'测试段落',image_queries:[]}))
            emit({type:'delta',text:JSON.stringify({core_hook:'合成样本',pages})})
            emit({type:'done'})
          }
          emit({type:'reasoning',text:'hidden-probe'})
          return
        }
        emit({type:'done'})
      },
      async aiStreamCancel(){window.probe.cancelled++}
    })
  })
  const send=async()=>{
    await composer.fill('请为合成样本自由设计四页演示文稿。')
    await composer.press('Enter')
    await activity.locator('.zx-slide-detail summary').filter({hasText:'正在安排每页主题和顺序'}).waitFor()
    await title.filter({hasText:'规划大纲'}).waitFor()
    await card.getByText('生成风格方案',{exact:true}).waitFor()
    assert.doesNotMatch(await frame.locator('body').innerText(),/hidden-probe/)
  }
  await send()
  assert.equal(await activity.count(),1)
  assert.ok(await activity.evaluate(el=>el.matches('.ai-msg-assistant .deck-progress-card')))
  assert.equal(await frame.locator('.ai-msg-assistant .deck-progress-head time').count(),1)
  assert.ok(await card.evaluate(el=>{
    const style=getComputedStyle(el)
    const icon=el.querySelector('.deck-progress-head svg').getBoundingClientRect()
    const branch=el.querySelector('.deck-progress-body-inner')
    const child=branch.querySelector('.zx-slide-line svg').getBoundingClientRect()
    const line=parseFloat(getComputedStyle(branch).borderInlineStartWidth)
    return style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.boxShadow==='none'&&style.borderWidth==='0px'&&
      line>0&&line<=1&&child.left>icon.right&&
      Math.abs(branch.getBoundingClientRect().left-icon.left-icon.width/2)<=1
  }),'Activity should be an unboxed tree aligned with the parent icon')
  const draft=card.locator('.zx-slide-draft')
  assert.doesNotMatch(await card.innerText(),/次更新|接收内容/)
  await composer.evaluate(()=>window.probe.delta('{"pages":[{"title":"会员'))
  const current=card.locator('.zx-slide-detail')
  await current.locator('summary time').waitFor()
  assert.equal(await draft.count(),0)
  assert.doesNotMatch(await card.innerText(),/会员/)
  await current.locator('summary').click()
  await draft.locator('.ai-md-h').filter({hasText:/会员$/}).waitFor()
  await composer.evaluate(()=>window.probe.delta('日复盘","content":"本周到店 320 人。'))
  await draft.filter({hasText:'会员日复盘'}).waitFor()
  assert.equal(await card.locator('.ai-typing').count(),0)
  assert.equal(await draft.locator('.ai-md-h').textContent(),'第 1 页　会员日复盘')
  assert.equal(await draft.locator('p').last().textContent(),'本周到店 320 人。')
  assert.doesNotMatch(await card.innerText(),/hidden-probe|正在接收内容|刚刚更新|次更新|pages|content/)
  for(const [scheme,width] of [['light',1024],['dark',760]]){
    await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,810),width)
    await page.emulateMedia({colorScheme:scheme})
    await page.waitForTimeout(400)
    for(const locator of [activity,card,title]){
      assert.ok(await locator.evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+1))
    }
    await card.screenshot({path:join(out,'ppt141-progress-'+scheme+'.png'),scale:'css'})
    const toggle=card.locator('.deck-progress-head')
    assert.equal(await toggle.getAttribute('aria-expanded'),'true')
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    assert.ok(await toggle.locator('time').isVisible())
    await toggle.click()
    assert.equal(await draft.locator('p').last().textContent(),'本周到店 320 人。')
  }
  // Force the card to grow past the available chat height, without scrolling
  // it into view via an interaction or a screenshot.
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(930,560))
  await page.waitForTimeout(450)
  const chat=frame.locator('.ai-chat')
  await chat.evaluate(el=>{el.scrollTop=el.scrollHeight})
  await page.waitForTimeout(100)
  await composer.evaluate(()=>window.probe.delta('第二行。'.repeat(130)))
  await draft.filter({hasText:'第二行。'}).waitFor()
  await page.waitForTimeout(400)
  const visible=await draft.locator('.ai-md').evaluate(el=>
    el.getBoundingClientRect().bottom<=el.closest('.ai-chat').getBoundingClientRect().bottom+1)
  assert.ok(visible,'Latest model update must stay above the composer')
  const viewport=card.locator('.zx-slide-log')
  await viewport.evaluate(el=>{el.scrollTop=0})
  await page.waitForTimeout(100)
  await composer.evaluate(()=>window.probe.delta('人工上翻时保持位置。'))
  await draft.filter({hasText:'保持位置'}).waitFor()
  assert.equal(await viewport.evaluate(el=>el.scrollTop),0)
  await composer.evaluate(()=>window.probe.fail())
  await frame.locator('.ai-msg-error').filter({hasText:'403'}).waitFor()
  await activity.waitFor({state:'hidden'})
  await card.locator('.zx-slide-record[data-state=error] summary').filter({hasText:'失败'}).waitFor()
  assert.equal(await frame.locator('.deck-progress-head time').count(),0)
  await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
  assert.equal(await composer.evaluate(()=>window.probe.started),3)
  await card.screenshot({path:join(out,'ppt141-failed.png'),scale:'css'})
  console.log('PASS outline error, no redundant requests, light/dark status and expansion')
  await send()
  await frame.getByRole('button',{name:'停止',exact:true}).last().click()
  await activity.waitFor({state:'hidden'})
  await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
  assert.ok(await composer.evaluate(()=>window.probe.cancelled)>0)
  await card.filter({hasText:'已停止'}).waitFor()
  console.log('PASS stopping the outline cancels the model and clears busy state')
  await send()
  const attempts=await composer.evaluate(()=>window.probe.started)
  await composer.evaluate(()=>window.probe.outline(3))
  await activity.filter({hasText:'重试大纲'}).waitFor()
  assert.equal(await card.locator('.zx-slide-record').count(),1)
  assert.equal(await composer.evaluate(()=>window.probe.started),attempts+1)
  await composer.evaluate(()=>window.probe.outline(4))
  await activity.filter({hasText:'已写入 0 / 4 页'}).filter({hasText:'第 2 页'}).waitFor()
  const received=card.locator('.zx-slide-record').last()
  assert.equal(await card.locator('.zx-slide-record').count(),2)
  assert.match(await received.locator('summary time').innerText(),/用时/)
  await received.getByText('文稿大纲 · 重试',{exact:true}).click()
  await received.locator('.ai-md-h').filter({hasText:'第 4 页　样本章节4'}).waitFor()
  await received.locator('summary').click()
  await frame.getByRole('button',{name:'停止',exact:true}).last().click()
  await activity.waitFor({state:'hidden'})
  await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
  await title.filter({hasText:'1 / 1'}).waitFor()
  assert.equal(await composer.evaluate(()=>window.probe.started),attempts+3)
  console.log('PASS short outline retried, four titles appeared, cancellation prevented further page requests')
}
