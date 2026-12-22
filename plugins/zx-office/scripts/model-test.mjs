/** Model selection acceptance for the desktop pilot and the offline editor fixtures. */
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { glob, readFile } from 'node:fs/promises'
import { zstdDecompressSync } from 'node:zlib'
import { createFile, fileAction, goHome } from './office-actions.mjs'
import { historyExamples } from './history-test.mjs'

/** Run against the development pilot's actual model aliases and an isolated employee profile. */
export async function verifyDesktopModels({page,frame,live,select,recent,expandSidebar,out,profile}){
  const active=page.frameLocator('iframe.zx-office-frame:visible')
  const picker=active.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  const trigger=name=>active.locator('.zx-model button:enabled').filter({hasText:name}).first()
  const flash='MiMo-V2.6-Flash',pro='MiMo-V2.6-Pro'
  let expected
  let firstMenu=true
  const change=async name=>{
    const options=active.getByRole('menuitemradio')
    for(let attempt=0;attempt<2;attempt++){
      if(await picker.getAttribute('aria-expanded')!=='true')await picker.click()
      if(!await options.first().isVisible())await active.getByRole('menuitem',{name:/模型/}).click()
      await options.first().waitFor()
      // Focus can move back to a newly mounted grid and dismiss the first popup.
      if(await options.filter({hasText:name}).first().isVisible())break
    }
    const available=(await options.allTextContents()).map(t=>t.trim()).sort()
    assert.ok(available.includes(flash)&&available.includes(pro))
    expected??=available
    assert.deepEqual(available,expected)
    if(firstMenu){
      const menu=await active.locator('[data-menu-material]:visible').first().boundingBox()
      const footer=await active.locator('.ai-input-footer:visible').first().boundingBox()
      const x=Math.max(0,Math.min(menu.x,footer.x)-4),y=Math.max(0,menu.y-4)
      await page.screenshot({path:join(out,'models-word-desktop.png'),clip:{x,y,
        width:Math.max(menu.x+menu.width,footer.x+footer.width)-x+4,height:footer.y+footer.height-y+4}})
      firstMenu=false
    }
    await active.getByRole('menuitemradio',{name,exact:true}).click()
    // A just-finished Word turn can still be settling. Use the model bridge's own deadline.
    await trigger(name).waitFor({timeout:35000})
    assert.equal(await picker.getAttribute('aria-expanded'),'false')
    console.log('PASS switched',name)
  }
  await trigger(flash).waitFor()
  await change(pro)
  const history=frame.getByRole('button',{name:'历史会话'})
  const list=frame.getByRole('dialog',{name:'本文历史'})
  await history.click()
  await list.waitFor()
  assert.equal(await list.locator('[data-session]').count(),0)
  await page.keyboard.press('Escape')
  const marker='模型复核样本'
  if(live){
    const prompt=frame.locator('.ai-dock textarea:visible').first()
    const settlement=()=>page.waitForResponse(response=>response.url().endsWith('/api/zx-office')&&
      response.request().postDataJSON()?.op==='finish',{timeout:100000}).catch(()=>null)
    const saved=settlement()
    await prompt.fill(marker+'。请只回答“收到”，不要修改文件。')
    await prompt.press('Enter')
    await frame.locator('.ai-stop-btn:enabled').first().waitFor()
    const editor=await (await picker.elementHandle()).ownerFrame()
    await editor.waitForFunction(()=>!!window.zxWordRun,null,{timeout:35000})
    assert.ok(await picker.isDisabled())
    assert.equal((await picker.innerText()).trim(),pro)
    await frame.locator('.ai-input-footer:visible').first().screenshot({path:join(out,'word-model-live.png')})
    await frame.locator('.ai-msg-assistant').filter({hasText:'收到'}).last().waitFor({timeout:90000})
    await trigger(pro).waitFor()
    if(process.argv.includes('--after-save'))assert.ok((await saved)?.ok())
    // By default select as soon as the editor unlocks, before waiting for host persistence.
    await change(flash)
    assert.ok((await saved)?.ok())
    const confirmed=settlement()
    await prompt.fill('第二轮只回答“已核对”，不要修改文件。')
    await prompt.press('Enter')
    await frame.locator('.ai-msg-assistant').filter({hasText:'已核对'}).last().waitFor({timeout:90000})
    assert.ok((await confirmed)?.ok())
    const cwd=join(profile,'local-data')
    const models=[]
    for await(const file of glob('**/session*.jsonl*',{cwd})){
      if(!/(?:^|[/\\])session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(file))continue
      const bytes=await readFile(join(cwd,file))
      const log=(file.endsWith('.zstd')?zstdDecompressSync(bytes):bytes).toString('utf8')
      if(!log.includes(marker))continue
      for(const row of log.split('\n')){
        if(!row.includes('request/header'))continue
        const event=JSON.parse(row)
        if(event.type==='request/header')models.push(event.data.header.config.model)
      }
    }
    assert.equal(models[0],'mimo-v2.6-pro')
    assert.equal(models.at(-1),'mimo-v2.6-flash')
    console.log('PASS real Word turn headers changed from Pro to Flash')
  }
  await select('Excel')
  await trigger(flash).waitFor()
  await change(pro)
  await select('PPT')
  await trigger(flash).waitFor()
  await change(pro)
  await select('Word')
  await page.locator('.zx-actions nav').getByText('办公首页',{exact:true}).click()
  await recent.click()
  await trigger(live?flash:pro).waitFor()
  const examples=await historyExamples(join(profile,'local-data/profile/zx-office/word-preview'),out)
  if(live){
    await frame.locator('.ai-msg-historic,.ai-msg-user').filter({hasText:marker}).first().waitFor()
    await fileAction(page)('新建')
    await frame.getByText(/30 天内付款/).first().waitFor({state:'detached'})
  }
  const search=page.getByRole('button',{name:'搜索会话',exact:true}).first()
  const back=async()=>{
    await goHome(page)
    await page.getByRole('button',{name:'返回智询',exact:true}).click()
    if(await expandSidebar.isVisible())await expandSidebar.click()
    await search.waitFor()
    const area=page.locator('[data-sidebar-list-area]:visible').first()
    await area.waitFor()
    assert.doesNotMatch(await area.innerText(),/模型复核样本|复核青松库存|汇报海棠进展/)
    if(live)assert.doesNotMatch(await area.innerText(),/文档工作区/)
  }
  const find=async(query,context)=>{
    if(await search.getAttribute('aria-expanded')!=='true')await search.click()
    const input=page.getByPlaceholder('搜索会话名称').first()
    await input.fill(query)
    const row=page.getByRole('treeitem').filter({hasText:context})
    await row.first().waitFor()
    assert.equal(await row.count(),1)
    return row.first()
  }
  await back()
  if(live){
    const main=page.locator('[data-composer-card] button[aria-haspopup=menu]').filter({hasText:/MiMo-V2\.6/}).first()
    await main.filter({hasText:flash}).waitFor()
    console.log('PASS Excel and PPT switched independently, host default remained Flash')
    await main.click()
    await page.getByRole('menuitem',{name:/模型/}).first().click()
    const catalog=page.getByRole('menu',{name:'模型',exact:true})
    await catalog.waitFor()
    assert.deepEqual((await catalog.getByRole('menuitemradio').allTextContents()).map(t=>t.trim()).sort(),expected)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    const row=await find(marker,'Word · contract.docx')
    await row.screenshot({path:join(out,'history-word-external.png')})
    await row.click()
    await frame.getByText(/30 天内付款/).first().waitFor()
    await frame.locator('.ai-msg-historic').filter({hasText:marker}).first().waitFor()
    await frame.locator('.ai-msg-historic').filter({hasText:'已核对'}).first().waitFor()
    await trigger(flash).waitFor()
    console.log('PASS Word absent in ordinary history, global result opened original file, both turns and Flash')
    await back()
  }
  for(const {kind,label,question,answer,name} of examples){
    await page.emulateMedia({colorScheme:kind==='sheets'?'light':'dark'})
    const row=await find(answer,label+' · '+name)
    assert.ok((await row.innerText()).includes(question))
    await row.screenshot({path:join(out,'history-'+kind+'-external.png')})
    await row.click()
    const editor=page.frameLocator('.zx-'+kind+'-frame:visible')
    await editor.getByText(question,{exact:true}).first().waitFor()
    await editor.getByText(answer,{exact:true}).first().waitFor()
    await page.locator('.zx-book-title').filter({hasText:name}).waitFor()
    console.log('PASS',label,'hidden in normal history, search by answer opened the correct file and native messages')
    if(live){
      const sheet=kind==='sheets'
      const compose=editor.locator(sheet?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
      await trigger(pro).waitFor()
      await compose.click()
      const prompt='我在上一条用户消息中提到的植物名称是什么？仅回答这两个汉字，不要打开工具，不修改文件。'
      await compose.fill(prompt)
      const send=editor.locator('.ai-input-footer .ai-send-btn:visible:enabled').first()
      await send.waitFor()
      assert.equal(await compose.inputValue(),prompt)
      await send.click()
      await editor.getByText(prompt,{exact:true}).first().waitFor()
      const expectedName=sheet?'青松':'海棠'
      await editor.getByText(expectedName,{exact:true}).last().waitFor({timeout:60000}).catch(async error=>{
        console.log('Synthetic recall',label,(await editor.locator(sheet?'.copilot':'.ai-dock').first().innerText()).slice(-300))
        throw error
      })
      await trigger(pro).waitFor({timeout:35000})
      console.log('PASS',label,'real follow-up recalled the previous user message without a hint')
    }
    await back()
  }
}

export async function verifyModels({page,app,out,kind}){
  await page.evaluate(()=>{
    const original=window.fetch
    let current={provider:'local',model:'a'}
    window.fetch=async(url,init)=>{
      const input=JSON.parse(init?.body||'{}')
      if(input.op!=='officeModels')return original(url,init)
      if(input.selection){
        if(input.selection.model==='reject')return Response.json({error:'模型不可用'},{status:409})
        current=input.selection
      }
      const groups=[
        {id:'local',name:'本地服务',models:[{id:'a',name:'MiMo'},{id:'reject',name:'失效模型'}]},
        {id:'gateway',name:'企业网关',models:[{id:'b',name:'内网推理模型'},{id:'c',name:'长文模型'},{id:'d',name:'办公助手'}]},
      ]
      return Response.json({value:{current,groups,failures:[]}})
    }
  })
  await createFile(page,kind)
  const frame=page.frameLocator('iframe:visible')
  const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  await picker.getByText('MiMo',{exact:true}).waitFor()
  for(const [theme,width] of [['light',1410],['dark',1024]]){
    await app.evaluate(({BrowserWindow},w)=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.showInactive()
      win.setContentSize(w,850)
    },width)
    await page.emulateMedia({colorScheme:theme})
    const search=frame.getByPlaceholder('搜索模型…')
    await picker.click()
    const models=frame.getByRole('menuitem',{name:/模型/})
    await models.or(search).first().waitFor()
    if(!await search.isVisible())await models.click()
    await search.waitFor()
    const menu=frame.locator('[data-menu-material]:visible').first()
    const footer=frame.locator('.ai-input-footer:visible').first()
    assert.ok(await footer.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await menu.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.x>=0 && r.right<=innerWidth && r.y>=0 && r.bottom<=innerHeight
    }))
    const m=await menu.boundingBox(), f=await footer.boundingBox()
    const x=Math.min(m.x,f.x),y=Math.min(m.y,f.y)
    await page.screenshot({path:join(out,'models-'+kind+'-'+theme+'.png'),clip:{
      x:x-4,y:y-4,width:Math.max(m.x+m.width,f.x+f.width)-x+8,height:f.y+f.height-y+8}})
    if(theme==='light'){
      await frame.getByRole('menuitemradio',{name:'失效模型'}).click()
      await frame.getByRole('alert').filter({hasText:'模型不可用'}).waitFor()
      assert.equal(await picker.getAttribute('title'),'MiMo')
      await search.fill('内推')
      await search.press('Enter')
      await picker.getByText('内网推理模型').waitFor()
    }else{
      assert.equal(await frame.getByRole('menuitemradio',{name:'内网推理模型'}).getAttribute('aria-checked'),'true')
      await search.press('Escape')
      if(await picker.getAttribute('aria-expanded')==='true')await frame.getByRole('menuitem').first().press('Escape')
      assert.equal(await picker.getAttribute('aria-expanded'),'false')
    }
  }
  console.log('PASS',kind,'model picker, selection, rejection, keyboard, both themes')
}

export async function selectWordTestModel(frame,name){
  const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  const selected=frame.locator('.zx-model button:enabled').filter({hasText:name}).first()
  await picker.waitFor()
  if(await selected.isVisible())return
  await picker.click()
  const option=frame.getByRole('menuitemradio',{name,exact:true})
  if(!await option.isVisible())await frame.getByRole('menuitem',{name:/模型/}).click()
  await option.click()
  await selected.waitFor({timeout:35000})
}
