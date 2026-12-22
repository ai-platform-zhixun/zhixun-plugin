import {join} from 'node:path'
import {verifyWordStart} from './word-start-test.mjs'
import assert from 'node:assert/strict'
import {goHome} from './office-actions.mjs'

export async function professionalHomes(page,app,out){
  const activate=async label=>page.locator('.zx-actions nav').getByText(label,{exact:true}).click()
  await page.locator('.zx-create:enabled').waitFor()
  if(process.argv.includes('--word-home')){
    // Upgrades can leave obsolete sample ids in the employee's existing favorites.
    if(!process.argv.includes('--first-visit')){
      await page.evaluate(()=>localStorage.setItem('zx-office.word-templates.v1',JSON.stringify({stars:['notice','minutes','annual'],mine:[]})))
    }
    await activate('文字')
    const home=page.locator('.wh-home')
    const click=name=>home.getByRole('button',{name,exact:true}).click()
    if(process.argv.includes('--first-visit')){
      await home.locator('.wh-quick button:enabled').first().waitFor()
      assert.equal(await home.locator('.wh-resume').count(),0)
      assert.equal(await home.locator('.wh-quick button').count(),3)
      assert.ok(await home.locator('.wh-quick .wh-paper').first().evaluate(p=>p.offsetHeight<=p.offsetWidth*1.45))
      assert.deepEqual(await home.locator('.wh-preview>span:last-child').allTextContents(),['技术架构委员会会议纪要','技术管理委员-开源引入模板'])
      await home.screenshot({path:join(out,'word-first-real-templates.png'),scale:'css'})
      await click('空白文档')
      const body=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
      await body.waitFor()
      assert.equal((await body.innerText()).trim(),'')
      await verifyWordStart({page,out,home,click,body})
      return
    }
    for(const [width,scheme] of [[390,'light'],[610,'dark'],[1024,'dark'],[1440,'light']]){
      await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,880),width)
      await page.emulateMedia({colorScheme:scheme})
      await page.waitForTimeout(180)
      await home.screenshot({path:join(out,'word-home-'+width+'.png'),scale:'css'})
      assert.ok(await home.evaluate(el=>[el,...el.querySelectorAll('.zx-actions,.zx-scroll,.wh-quick button')].every(n=>n.scrollWidth<=n.clientWidth+1)),'overflow '+width)
      assert.equal(await home.locator('textarea').count(),0)
      if(width===390)assert.ok(await home.locator('.wh-preview>span:last-child').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    await click('我的收藏')
    assert.equal(await home.locator('.wh-preview').count(),0)
    await click('最近文件')
    await click('收藏 contract.docx')
    await click('模板中心')
    assert.equal(await home.locator('.wh-categories').count(),1)
    assert.deepEqual(await home.locator('.wh-preview>span:last-child').allTextContents(),['技术架构委员会会议纪要','技术管理委员-开源引入模板'])
    await home.getByLabel('搜索模板').fill('工作总结')
    await home.getByText('没有匹配的结果').waitFor()
    await home.getByLabel('搜索模板').fill('纪要')
    await click('收藏模板 技术架构委员会会议纪要')
    await click('我的收藏')
    assert.equal(await home.locator('.wh-preview').count(),1)
    assert.equal(await home.locator('.zx-file').count(),1)
    await click('我的模板')
    await click('新建个人模板')
    await home.getByLabel('模板名称').fill('合成周报')
    await home.getByLabel('正文与填写项').fill('# 合成周报\n本周工作')
    await click('保存模板')
    await activate('办公首页')
    await activate('文字')
    await click('我的模板')
    await click('合成周报')
    await click('删除模板')
    await click('确认删除')
    await home.locator('.wh-resume').click()
    await page.locator('.zx-filename').filter({hasText:'contract.docx'}).waitFor()
    await goHome(page)
    await home.locator('.wh-resume').getByText('刚刚').waitFor()
    await click('我的收藏')
    await home.locator('.wh-preview').click()
    await click('使用模板')
    const body=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
    await body.getByText('【会议结论及意见】').waitFor()
    await goHome(page)
    await home.locator('.wh-resume').getByText('未保存').waitFor()
    await home.locator('.wh-resume').click()
    await body.getByText('【会议结论及意见】').waitFor()
    console.log('PASS Word gallery, filters, favorites, personal templates, resume, timestamp and editable draft')
    return
  }
  if(!process.argv.includes('--draft')){
    for(const [width,scheme] of [[610,'dark'],[1024,'light'],[1440,'dark']]){
      await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,820),width)
      await page.emulateMedia({colorScheme:scheme})
      for(const [index,label] of ['办公首页','文字','表格','演示'].entries()){
        await activate(label)
        assert.deepEqual(await page.locator('.zx-actions nav button').allTextContents(),['办公首页','文字','表格','演示'])
        await page.waitForTimeout(130)
        assert.ok(await page.locator('.zx-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth),'overflow '+width+' '+label)
        await page.locator('.zx-start').screenshot({path:join(out,'tasks-'+width+'-'+index+'.png'),scale:'css'})
      }
    }
    await activate('文字')
    const gallery=page.locator('.wh-gallery')
    assert.equal(await gallery.locator('.wh-preview').count(),2)
    assert.equal(await gallery.locator('.wh-minutes').count(),2)
    await page.getByLabel('搜索模板').fill('会议纪要')
    await gallery.locator('.wh-preview').click()
    await page.getByRole('dialog',{name:'模板预览'}).getByText('技术架构委员会会议纪要',{exact:true}).waitFor()
    await page.getByRole('button',{name:'取消',exact:true}).click()
    await activate('办公首页')
    await page.locator('.zx-card-docs').click()
    await page.locator('.wh-gallery').waitFor()
    assert.equal(await page.locator('.zx-start textarea').count(),0)
    await activate('表格')
    const sheet=page.locator('.sh-home')
    await sheet.getByText('空白工作簿',{exact:true}).waitFor()
    assert.equal(await sheet.getByRole('button',{name:'最近文件'}).getAttribute('aria-pressed'),'true')
    assert.equal(await sheet.locator('.wh-preview,textarea').count(),0)
    await activate('演示')
    const slides=page.locator('.ph-home')
    assert.equal(await slides.locator('textarea').count(),0)
    assert.equal(await slides.locator('.wh-preview').count(),4)
    await slides.getByLabel('搜索起草示例').fill('立项')
    await slides.locator('.wh-preview').click()
    await slides.getByRole('button',{name:'取消'}).click()
    await slides.getByLabel('搜索起草示例').fill('阶段工作复盘')
    await slides.locator('.wh-preview').click()
    await page.getByRole('dialog',{name:'起草示例'}).getByText('带入助手',{exact:true}).click()
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    const composer=frame.locator('.ai-dock textarea:visible').first()
    await composer.waitFor({timeout:16000})
    assert.match(await composer.inputValue(),/阶段工作复盘/)
    assert.doesNotMatch(await composer.inputValue(),/经营班子|4 页/)
    await goHome(page)
    await activate('演示')
    await slides.locator('.wh-resume').click()
    assert.match(await composer.inputValue(),/阶段工作复盘/)
    await goHome(page)
    await activate('演示')
    await slides.getByText('空白演示文稿',{exact:true}).click()
    await composer.waitFor()
    assert.equal(await composer.inputValue(),'')
    await goHome(page)
    console.log('PASS unified file homes, real Word masters, empty Excel catalog and PPT request isolation')
  }
  if(process.argv.includes('--reply-options')){
    const {desktopReplies}=await import('../tests/reply-visit.mjs')
    await desktopReplies(page,goHome)
  }
  await page.getByTitle('转入文档工作台').click()
  await page.getByText('创建 Word 草稿',{exact:true}).click()
  try{
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    await frame.locator('.ProseMirror').first().getByText('月度会议纪要').waitFor()
    await frame.locator('.ProseMirror').first().getByText('• 汇总区域业绩').waitFor()
    await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
  }catch(error){
    console.log('draft error',await page.locator('.zx-reply-dialog [role=alert],.zx-status').allTextContents())
    const doc=page.frames().find(f=>f.url().includes('/docs/'))
    if(doc)console.log('draft blocks',await doc.locator('.ProseMirror').evaluateAll(nodes=>nodes.map(el=>[el.offsetWidth,el.innerText.slice(0,100)])))
    throw error
  }
}
