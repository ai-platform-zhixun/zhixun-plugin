import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function visitHistory(shell,logs,phase){
  const page=shell.page()
  const wide=page.viewportSize()
  const field=shell.getByPlaceholder('搜索会话名称').first()
  const rows=shell.locator('.workbench-hits button')
  const open=async()=>{
    if(await field.isVisible()&&await field.getAttribute('tabindex')==='0'){await field.click();return}
    const button=shell.locator('.history button[aria-label*="搜索"]:visible').first()
    if(await button.isVisible())await button.click()
    else{
      await page.bringToFront()
      await shell.locator('body').evaluate(body=>{body.tabIndex=-1;body.focus();body.removeAttribute('tabindex')})
      await page.keyboard.press('Control+Alt+k')
    }
    await shell.waitForFunction(()=>document.querySelector('.history input')?.offsetWidth>100,null,{timeout:5000,polling:100})
    await field.click()
    await shell.waitForFunction(()=>document.activeElement?.placeholder==='搜索会话名称',null,{timeout:2500,polling:100})
  }
  const inspect=async(kind,query,label,answer)=>{
    await open()
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/history'&&r.request().postDataJSON()?.query===query,{timeout:8000}).catch(()=>null)
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(query)
    await shell.waitForFunction(query=>document.activeElement?.value===query,query,{timeout:3000})
    const searched=await response
    assert.ok(searched?.ok(),'No authorized history response '+kind+' '+searched?.status())
    const hits=await searched.json()
    console.log('history query',kind,hits.length)
    assert.ok(hits.length>0)
    assert.ok(hits.every(hit=>!hit.path&&!hit.session&&!hit.file&&!hit.chatId))
    const row=rows.filter({hasText:label}).first()
    await row.waitFor({timeout:5000})
    assert.ok(await row.evaluate(b=>b.getBoundingClientRect().width<=b.parentNode.getBoundingClientRect().width+1))
    if(phase!=='dirty')await shell.locator('.workbench-hits').screenshot({path:join(logs,'host-search-'+kind+'.png')})
    const loaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/history'&&!!r.request().postDataJSON()?.key,{timeout:6000}).catch(()=>null)
    await row.click()
    const opened=await loaded
    assert.ok(opened?.ok(),'History click failed '+kind)
    const target=await opened.json()
    assert.equal(target.file.kind,kind)
    if(phase==='dirty'){
      await shell.locator('.workbench-hits [role=alert]').filter({hasText:'请先保存当前文件'}).waitFor({timeout:5000})
      assert.equal(await shell.locator('.zx-file.zx-resume').filter({hasText:'未保存'}).count(),3)
      await field.focus()
      await page.keyboard.press('Escape')
      console.log('PASS history blocked replacement of dirty',kind)
      return
    }
    await shell.waitForFunction(id=>[...document.querySelectorAll('iframe.zx-office-frame:not([hidden])')].some(f=>new URL(f.src).searchParams.get('id')===id),target.file.key,{timeout:10000})
    const frame=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:15000})
    await shell.locator('.workbench-hits[aria-busy=true]').waitFor({state:'hidden',timeout:25000})
    assert.deepEqual(await shell.locator('.workbench-hits [role=alert]').allTextContents(),[])
    if(answer)await frame.getByText(answer,{exact:false}).first().waitFor({timeout:10000})
    await field.focus()
    await page.keyboard.press('Escape')
    console.log('PASS search, click and matching file conversation',kind)
  }
  try{
    if(phase==='dirty'){
      await inspect('docs','test.docx','Word')
      await inspect('sheets','SheetBatchCheck-compare','Excel')
      await inspect('slides','SlideSourceCheck','PPT')
    }else if(phase==='word'){
      await inspect('docs','test.docx','Word','OfficeResult-beta')
      // Returning from a search lands on the matching editor's start page.
      await shell.getByText('返回首页',{exact:true}).click()
      await shell.getByText('办公首页',{exact:true}).first().click()
      await shell.locator('.zx-file[data-kind=docs]').first().click()
      await shell.waitForSelector('.zx-status fieldset:enabled')
    }else{
      await page.emulateMedia({colorScheme:'dark'})
      await page.setViewportSize({width:1120,height:800})
      await inspect('sheets','SheetBatchCheck-compare','Excel','OfficeResult-beta')
      await page.emulateMedia({colorScheme:'light'})
      await page.setViewportSize({width:1366,height:850})
      await inspect('slides','SlideSourceCheck','PPT','OfficeResult-beta')
      await inspect('docs','test.docx','Word','OfficeResult-beta')
      console.log('PASS three restored conversations after server restart')
      await shell.getByText('返回首页',{exact:true}).click()
      await shell.getByText('办公首页',{exact:true}).first().click()
      await shell.locator('.zx-file[data-kind=docs]').first().click()
      await shell.waitForSelector('.zx-status fieldset:enabled')
    }
  }catch(error){
    console.log('search focus',await shell.evaluate(()=>[document.activeElement?.tagName,document.activeElement?.getAttribute('placeholder'),...Array.from(document.querySelectorAll('.history input')).map(el=>[el.getBoundingClientRect().width,el.getBoundingClientRect().height,el.checkVisibility(),el.value.length])]))
    console.log('history diagnostic',phase,await shell.locator('.history').count(),await field.count(),await rows.count(),
      await shell.locator('.history [role=alert]').allTextContents(),await shell.evaluate(()=>typeof window.__ZHIXUN_WORKBENCH__?.registerWorkbenchHistory))
    await page.screenshot({path:join(logs,'host-search-error.png'),clip:{x:0,y:0,width:315,height:600}})
    throw error
  }finally{
    await page.emulateMedia({colorScheme:'light'})
    if(wide)await page.setViewportSize(wide)
  }
}
