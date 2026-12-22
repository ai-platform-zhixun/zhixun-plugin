import assert from 'node:assert/strict'
import {join} from 'node:path'
import {fileAction} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

export async function verifyGroup({page,out,app}){
  await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setSkipTaskbar(true);w.setOpacity(0);w.showInactive()})
  const frame=page.frameLocator('.zx-slides-frame')
  const title=page.locator('.zx-slides .zx-book-title')
  const status=frame.locator('.zx-slide-activity')
  const input=frame.locator('.ai-dock textarea:visible').first()
  await title.filter({hasText:'1 / 1'}).waitFor({timeout:30000})
  const parallel=process.argv.includes('--parallel-progress')
  const emptyPage=process.argv.includes('--empty-page')
  await input.evaluate((_,{parallel,emptyPage})=>{
    const listeners=new Set()
    window.probe={started:0,cancelled:0}
    Object.assign(window.slidesApi,{
      onAiStream(listener){listeners.add(listener);return ()=>listeners.delete(listener)},
      async aiStream({requestId,tools,system,zxSlides}){
        if(!zxSlides||tools?.length||!system.includes('metrics'))throw Error('Not using group report')
        window.probe.started++
        const send=c=>{for(const f of listeners)f({...c,requestId})}
        send({type:'reasoning',text:'hidden'})
        if(emptyPage){
          const titles=['运营例会','经营概览','客流','转化','库存','门店活动','线上商城','预约取书','风险','行动安排']
          const i=Number(system.match(/仅撰写第 (\d+) 页/)?.[1])
          const calls=window.probe.calls??=[]
          calls.push(i||0)
          if(!i)send({type:'delta',text:JSON.stringify({titles})})
          else if(i!==5||calls.filter(n=>n===5).length===2){
            const text=[titles[i-1],'讨论后续安排','记录','核对原始材料','反馈','整理意见']
            send({type:'delta',text:JSON.stringify({pages:[{layout:'pair',text}]})})
          }
          send({type:'done'})
          return
        }
        if(parallel){
          if(window.probe.started===1){
            const titles=['运营例会','经营概览','客流','转化','库存','门店活动','线上商城','预约取书','风险','行动安排']
            send({type:'delta',text:JSON.stringify({titles})})
            send({type:'done'})
          }else if(window.probe.started===2)send({type:'delta',text:'{"pages":[{"text":["经营概览","到店人数逐周增长'})
          return
        }
        if(window.probe.started===2){
          send({type:'delta',text:'{"pages":[{"layout":"cover","text":["错误页数","项目组","合成样本"]}]}'})
          send({type:'done'})
          return
        }
        if(window.probe.started===3&&!system.includes('总页数必须为4'))throw Error('Missing validation feedback')
        window.probe.finish=()=>{
          const pages=[
            {layout:'cover',text:['项目试运行汇报','项目组','合成样本']},
            {layout:'metrics',text:['试运行数据','本周共登记四项指标','10','甲','登记结果','20','乙','登记结果','30','丙','登记结果','40','丁','登记结果']},
            {layout:'pair',text:['验证','两项结论','通过','第一项','复查','第二项']},
            {layout:'action',text:['下一步','按计划完成复查','分工','项目组负责','后续安排','汇总结果','完成报告']}
          ]
          send({type:'delta',text:JSON.stringify({pages})})
          send({type:'done'})
        }
      },
      async aiStreamCancel(){window.probe.cancelled++}
    })
  },{parallel,emptyPage})
  if(emptyPage){
    await input.fill('请从空白文稿生成10页PPT《运营例会》，供运营例会讨论。')
    await input.press('Enter')
    await title.filter({hasText:/\d+ \/ 10/}).waitFor({timeout:30000})
    assert.deepEqual(await input.evaluate(()=>window.probe.calls.sort((a,b)=>a-b)),[0,2,3,4,5,5,6,7,8,9,10])
    await frame.locator('.ai-msg-assistant').last().filter({hasText:'其中重试 1 次'}).waitFor()
    console.log('PASS local cover, only empty page five retried, ten pages written to editor')
    return
  }
  if(parallel){
    await input.fill('请从空白文稿生成10页PPT，主题为书店经营复盘。')
    await input.press('Enter')
    await status.filter({hasText:'已通过 1 / 10 页'}).filter({hasText:'撰写第 2 页'}).filter({hasText:'撰写第 3 页'}).waitFor({timeout:8000})
    assert.equal(await status.count(),1)
    assert.equal(await status.locator('.zx-slide-detail').count(),2)
    const outline=status.locator('.zx-slide-record').first()
    await outline.getByText('文稿大纲',{exact:true}).click()
    await outline.locator('.ai-md-h').filter({hasText:'第 10 页　行动安排'}).waitFor()
    await outline.locator('summary').click()
    assert.equal(await status.locator('.zx-slide-draft').count(),0)
    assert.doesNotMatch(await status.innerText(),/到店人数逐周增长/)
    const first=status.locator('.zx-slide-detail summary').first()
    await first.click()
    await status.locator('.zx-slide-draft').filter({hasText:'到店人数逐周增长'}).waitFor()
    assert.equal(await status.locator('.zx-slide-detail[open]').count(),1)
    await first.click()
    await status.locator('.zx-slide-draft').waitFor({state:'detached'})
    assert.ok(await status.evaluate(el=>el.matches('.ai-msg-assistant .deck-progress-card')))
    assert.doesNotMatch(await status.innerText(),/hidden|\{"pages"/)
    for(const [theme,width] of [['light',1024],['dark',760]]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,810),width)
      await page.emulateMedia({colorScheme:theme})
      await page.waitForTimeout(400)
      assert.ok(await status.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await status.screenshot({path:join(out,'ppt-chat-'+theme+'.png'),scale:'css'})
    }
    await frame.locator('.ai-stop-btn').click()
    await status.waitFor({state:'detached'})
    assert.equal(await input.evaluate(()=>window.probe.cancelled),2)
    console.log('PASS concurrent pages in a single native chat message, cancellation and both themes')
    return
  }
  const prompt='请从空白文稿生成4页PPT，主题为项目试运行汇报。本周登记甲10，乙20，丙30，丁40。'
  try{
    await input.fill(prompt)
    await input.press('Enter')
    await status.filter({hasText:'规划内容并选择版式'}).waitFor({timeout:5000})
    assert.ok(await status.evaluate(el=>el.matches('.ai-msg-assistant .deck-progress-card')))
    assert.equal(await status.count(),1)
    await status.screenshot({path:join(out,'group-live.png'),scale:'css'})
    await frame.locator('.ai-stop-btn').click()
    await status.waitFor({state:'hidden'})
    assert.equal(await input.evaluate(()=>window.probe.cancelled),1)
    await frame.locator('.ai-msg-assistant').last().getByText('已停止生成',{exact:true}).first().waitFor()
    await frame.getByRole('button',{name:'重新生成',exact:true}).last().click()
    await status.filter({hasText:'重新校验内容与版式'}).waitFor({timeout:5000})
    assert.equal(await input.evaluate(()=>window.probe.started),3)
    await title.filter({hasText:'1 / 1'}).waitFor()
    await input.evaluate(()=>window.probe.finish())
    await title.filter({hasText:/[1-4] \/ 4/}).waitFor()
    await title.locator('[data-zx-writing]').waitFor({state:'hidden'})
    await title.getByText('未保存').waitFor()
    assert.equal(await input.evaluate(()=>window.probe.started),3)
    await frame.locator('.deck-progress-card').last().filter({hasText:'四项概览'}).waitFor()
    for(const [theme,width] of [['light',1024],['dark',760]]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,810),width)
      await page.emulateMedia({colorScheme:theme})
      await page.waitForTimeout(350)
      const card=frame.locator('.deck-progress-card').last()
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await card.screenshot({path:join(out,'g15-'+theme+'.png'),scale:'css'})
    }
    const path=join(out,'slides-'+Date.now()+'.pptx')
    await Promise.all([fileAction(page)('另存为'),nativePicker(path)])
    await page.locator('.zx-slides').getByRole('status').filter({hasText:'已保存'}).waitFor()
    console.log('PASS group cancel, retry, page count repair, layout, dirty, themes, save',path)
  }catch(err){
    console.log('Panel', (await frame.locator('body').innerText()).slice(-380),await title.innerText())
    throw err
  }
}
