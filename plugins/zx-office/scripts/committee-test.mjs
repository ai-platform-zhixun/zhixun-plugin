import assert from 'node:assert/strict'
import {join,basename} from 'node:path'
import {nativePicker} from './native-picker.mjs'
import {fileAction,goHome} from './office-actions.mjs'
import {skillName} from '../src/skills/committee-minutes/scripts/check.ts'
import {copyFile} from 'node:fs/promises'

// Only the neutral, synthetic fixture can exercise a development model.
export async function verifyMinutesLive({page,frame,editor,neutral,out}){
  const dock=frame.locator('.ai-dock:visible').first()
  await editor.getByText(/【单位】技术架构委员会/).first().waitFor()
  const original=await editor.innerText()
  assert.match(original,/【单位】技术架构委员会/)
  assert.equal(await dock.locator('.zx-minutes').count(),0)
  const input=frame.locator('.ai-dock textarea:visible').first()
  const ask=async text=>{
    const answers=frame.locator('.ai-msg-assistant')
    const count=await answers.count()
    await input.fill(text)
    await input.press('Enter')
    await answers.nth(count).waitFor({timeout:45000})
    await frame.locator('html:not([data-zx-writing])').waitFor({timeout:125000})
    return answers.last().innerText()
  }
  const answer=await ask('只讨论，不改正文。合成样本中项目组建议试用甲方案，记录没有会议结论。可否直接写会议同意？仅回答一句并说明原因。')
  assert.match(answer,/不能|不可|不宜|没有|不应|缺少|未|不可以/)
  assert.equal(await editor.innerText(),original)
  await ask('已确认会议结论。请直接调用局部编辑工具，只把【会议结论及意见】替换为“会议决定补充验证材料后再议。”，保留原格式和其他占位符，不要重写全文。')
  await editor.getByText(/会议决定补充验证材料后再议/).first().waitFor()
  const text=await editor.innerText()
  assert.match(text,/【议题】/)
  assert.match(text,/【参会人员】/)
  assert.match(text,/【单位】技术架构委员会/)
  const click=fileAction(page)
  await click('保存')
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await copyFile(neutral,join(out,'synthetic-committee-live.docx'))
  await click('新建')
  await editor.getByText(/【议题】/).first().waitFor({state:'detached'})
  await goHome(page)
  await page.locator('.zx-actions nav').getByText('办公首页',{exact:true}).click()
  await page.locator('.zx-docs button').filter({hasText:basename(neutral)}).first().click()
  await editor.getByText(/会议决定补充验证材料后再议/).first().waitFor()
  assert.equal(await dock.locator('.zx-minutes').count(),0)
  console.log('PASS live neutral minutes discussion, edit, save and reopen')
}

export async function verifyMinutes({page,out,app}){
  const click=fileAction(page)
  await page.locator('.zx-actions nav').getByText('文字',{exact:true}).click()
  const home=page.locator('.wh-home')
  assert.equal(await home.locator('.wh-preview').count(),2)
  await home.locator('.wh-preview').filter({hasText:skillName}).click()
  const previews=home.locator('.wh-minutes-preview img')
  assert.equal(await previews.count(),2)
  await previews.evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
  assert.ok(await previews.evaluateAll(images=>images.every(image=>image.naturalWidth>900&&image.naturalHeight>1300)))
  if(app){
    for(const [width,colorScheme] of [[860,'dark'],[1250,'light']]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,850),width)
      await page.emulateMedia({colorScheme})
      await previews.nth(width===860?1:0).evaluate(image=>image.scrollIntoView({block:'start'}))
      await home.locator('dialog[open]').screenshot({path:join(out,'minutes-preview-'+width+'.png'),scale:'css'})
    }
  }
  await home.getByRole('button',{name:'使用模板'}).click()
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const ed=frame.locator('.ProseMirror').first()
  await ed.waitFor()
  assert.match(await ed.innerText(),/【议题】/)
  await page.locator('.zx-status').getByText('未保存').waitFor()
  const dock=frame.locator('.ai-dock:visible').first()
  await dock.waitFor()
  assert.equal(await dock.locator('.zx-minutes').count(),0)
  assert.match(await ed.innerText(),/【会议日期】/)
  const checkClosing=async()=>{
    const starts=await ed.evaluate(async el=>{
      await document.fonts.ready
      return ['记录：','分送：','打字：'].map(label=>{
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
        for(let node=walker.nextNode();node;node=walker.nextNode()){
          if(!node.data.startsWith(label))continue
          const range=document.createRange()
          range.setStart(node,0)
          range.setEnd(node,1)
          const rect=range.getBoundingClientRect()
          if(rect.width)return rect.left
        }
        throw Error('未找到末栏 '+label)
      })
    })
    assert.ok(Math.max(...starts)-Math.min(...starts)<=1,'纪要末栏起点不齐 '+starts)
    console.log('PASS closing labels aligned',starts)
  }
  await checkClosing()
  if(app){
    for(const [width,colorScheme] of [[860,'dark'],[1250,'light']]){
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,850),width)
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(220)
      await dock.screenshot({path:join(out,'minutes-'+width+'.png'),scale:'css'})
      assert.ok(await dock.evaluate(el=>{
        const rect=el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('.ai-chat,textarea,button')).every(node=>{
          const b=node.getBoundingClientRect()
          return !b.width||b.left>=rect.left-1&&b.right<=rect.right+1
        })
      }))
    }
  }
  // Ordinary manual editing must work without a model or a template form.
  const replaceChair=async value=>{
    await ed.evaluate(el=>{
      const text=Array.from(el.querySelectorAll('p')).find(p=>p.textContent.includes('【主持人】')&&p.textContent.includes('：'))
      if(!text)throw Error('缺少主持栏')
      const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT)
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        const offset=node.textContent.indexOf('【主持人】')
        if(offset<0)continue
        el.focus()
        window.getSelection().setBaseAndExtent(node,offset,node,offset+5)
        return
      }
      throw Error('未找到主持人占位符')
    })
    await page.keyboard.insertText(value)
    await ed.getByText(value,{exact:false}).first().waitFor()
  }
  await replaceChair('测试甲')
  await page.keyboard.press('Control+z')
  await ed.getByText('测试甲',{exact:false}).first().waitFor({state:'detached'})
  await replaceChair('测试甲')
  if(app){
    const input=frame.locator('.ai-dock textarea:visible').first()
    await input.evaluate(()=>{
      const listeners=new Set()
      window.testMinutes=[]
      Object.assign(window.desktop,{
        onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
        async aiStream({requestId,messages,system}){
          const marker='汇报材料仅能证明汇报内容'
          window.testMinutes.push([system.split(marker).length-1,JSON.stringify(messages).includes(marker)])
          const emit=c=>listeners.forEach(fn=>fn({...c,requestId}))
          emit({type:'delta',text:'本地模拟回执'+window.testMinutes.length})
          emit({type:'done'})
        }
      })
    })
    for(let turn=1;turn<=2;turn++){
      await input.fill((turn===2?'不使用技术架构委员会会议纪要技能。':'')+'只讨论会议意见，不写入。')
      await input.press('Enter')
      await frame.getByText('本地模拟回执'+turn,{exact:false}).first().waitFor()
    }
    assert.deepEqual(await input.evaluate(()=>window.testMinutes),[[1,false],[0,false]])
  }
  const target=join(out,'minutes-'+Date.now()+'.docx')
  await Promise.all([click('另存为'),nativePicker(target)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await click('新建')
  await ed.getByText(/测试甲/).first().waitFor({state:'detached'})
  await goHome(page)
  await home.getByRole('button',{name:'最近文件',exact:true}).click()
  await home.locator('.zx-file').filter({hasText:basename(target)}).click()
  await ed.getByText(/测试甲/).first().waitFor()
  await checkClosing()
  assert.match(await ed.innerText(),/【主持人】/)
  assert.equal(await dock.locator('.zx-minutes').count(),0)
  if(app){
    // Edit only the chair line by hand. The body occurrence must remain untouched.
    const selected=await ed.evaluate(el=>{
      el.focus()
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(node.textContent!=='测试甲')continue
        const range=document.createRange()
        range.selectNodeContents(node)
        const selection=window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        return selection.toString()
      }
    })
    assert.equal(selected,'测试甲')
    await page.keyboard.insertText('测试丁')
    await ed.getByText(/测试丁/).first().waitFor()
    assert.match(await ed.innerText(),/【主持人】/)
    await goHome(page)
    await home.locator('.wh-quick').getByRole('button',{name:skillName,exact:true}).click()
    await page.getByRole('dialog',{name:'保存当前修改？'}).getByRole('button',{name:'取消'}).click()
    await home.locator('.wh-resume').click()
    assert.match(await ed.innerText(),/测试丁/)
  }
  console.log('PASS native committee minutes save & reopen',basename(target))
}
