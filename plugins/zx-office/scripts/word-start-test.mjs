import assert from 'node:assert/strict'
import {copyFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {nativePicker} from './native-picker.mjs'
import {goHome} from './office-actions.mjs'

export async function verifyWordStart({page,out,home,click,body}){
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const panel=frame.locator('.ai-dock:visible').first()
  const input=panel.locator('textarea:visible').first()
  const starters=panel.locator('.ai-starter')
  await starters.first().waitFor()
  const typeface=()=>body.locator('p').first().evaluate(el=>{
    const css=getComputedStyle(el.querySelector('span')??el)
    return [css.fontFamily,css.fontSize]
  })
  for(const scheme of ['light','dark']){
    await page.emulateMedia({colorScheme:scheme})
    await page.waitForTimeout(300)
    await panel.screenshot({path:join(out,'word-start-'+scheme+'.png')})
  }
  assert.deepEqual(await starters.allTextContents(),['写工作汇报','起草通知','拟一份请示'])
  await input.fill('本周完成三项检查')
  await starters.first().click()
  assert.match(await input.inputValue(),/工作汇报.*[\s\S]*本周完成三项检查/)
  await starters.nth(1).click()
  assert.match(await input.inputValue(),/通知[\s\S]*本周完成三项检查/)
  assert.doesNotMatch(await input.inputValue(),/工作汇报/)
  assert.equal(await panel.locator('.ai-msg-user').count(),0)
  assert.equal(await input.evaluate(el=>document.activeElement===el),true)
  await input.fill('')
  await body.focus()
  await page.keyboard.insertText('本周完成三项检查。')
  await page.locator('.zx-status').getByText('未保存').waitFor()
  const [font,size]=await typeface()
  assert.match(font,/仿宋|FangSong/i)
  assert.ok(Math.abs(parseFloat(size)*.75-16)<.1)
  await body.evaluate(()=>{
    const save=window.desktop.saveDocxNew
    window.desktop.saveDocxNew=async()=>{
      window.desktop.saveDocxNew=save
      return {ok:false,error:'写入失败'}
    }
  })
  await goHome(page)
  await click('空白文档')
  await home.getByRole('alert').filter({hasText:'保存失败'}).waitFor({timeout:5500})
  await home.locator('.wh-resume').click()
  assert.match(await body.innerText(),/本周完成三项检查/)
  await goHome(page)
  await home.locator('.wh-quick').getByRole('button',{name:'技术架构委员会会议纪要',exact:true}).click()
  await body.getByText(/【会议日期】/).first().waitFor({timeout:6500})
  assert.doesNotMatch(await body.innerText(),/三项检查/)
  await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
  await goHome(page)
  await click('空白文档')
  await body.waitFor()
  assert.equal((await body.innerText()).trim(),'')
  await goHome(page)
  await click('最近文件')
  const drafts=home.locator('.zx-file').filter({hasText:'Word草稿'})
  await drafts.nth(1).waitFor()
  assert.equal(await drafts.count(),2)
  const first=drafts.last()
  const path=await first.getAttribute('title')
  await copyFile(path,join(out,'word-start-typed.docx'))
  const initial=await readFile(path)
  await first.click()
  await body.getByText(/本周完成三项检查/).first().waitFor()
  await body.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('仍需复核。')
  await page.locator('.zx-status').getByText('未保存').waitFor()
  await goHome(page)
  await click('空白文档')
  const dialog=page.getByRole('dialog',{name:'保存当前修改？'})
  await dialog.screenshot({path:join(out,'word-start-confirm.png')})
  await dialog.getByRole('button',{name:'取消'}).click()
  assert.deepEqual(await readFile(path),initial)
  await home.locator('.wh-resume').click()
  assert.match(await body.innerText(),/仍需复核/)
  await goHome(page)
  await click('空白文档')
  await dialog.getByRole('button',{name:'保存并新建',exact:true}).click()
  await body.waitFor()
  assert.equal((await body.innerText()).trim(),'')
  assert.notDeepEqual(await readFile(path),initial)
  await body.evaluate(()=>{
    const listeners=new Set()
    let first=true
    window.desktop.onAiStream=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
    window.desktop.aiStream=async({requestId})=>{
      const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
      if(first){
        first=false
        const html='<h1>检查工作汇报</h1><h2>一、进展</h2><h3>（一）检查范围</h3><p>本周完成三项检查。</p>'
        send({type:'tool-call',toolCall:{name:'insert_content',id:crypto.randomUUID(),input:{html,afterBlockIndex:-1}}})
        send({type:'done',stopReason:'tool_calls'})
      }else{
        send({type:'delta',text:'已起草。'})
        send({type:'done',stopReason:'stop'})
      }
    }
  })
  await input.fill('写一份检查工作汇报，本周完成三项检查，写入正文。')
  await input.press('Enter')
  await body.getByText(/检查范围/).first().waitFor({timeout:10000})
  await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
  // The host receives editor status independently. Match the employee's visible save state.
  await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
  await page.locator('.zx-status [data-zx-writing]').waitFor({state:'detached'})
  const rows=await body.evaluate(el=>Array.from(el.querySelectorAll('p,h1,h2,h3')).map(p=>{
    const css=getComputedStyle(p.querySelector('span')??p)
    return [css.fontFamily.split(',')[0],Math.round(parseFloat(css.fontSize)*.75)]
  }))
  assert.equal(rows.length,4)
  assert.deepEqual(rows.map(row=>row[1]),[22,16,16,16])
  assert.match(rows[0][0],/宋|XiaoBiao|SimSun/i)
  assert.match(rows[1][0],/黑体|SimHei/i)
  assert.match(rows[2][0],/楷体|KaiTi/i)
  assert.match(rows[3][0],/仿宋|FangSong/i)
  await goHome(page)
  await click('空白文档')
  await body.waitFor()
  await goHome(page)
  await click('最近文件')
  await drafts.nth(2).waitFor()
  await copyFile(await drafts.first().getAttribute('title'),join(out,'word-start-generated.docx'))
  const generated=await drafts.first().getAttribute('title')
  const original=await readFile(generated)
  await drafts.first().click()
  await body.getByText(/检查工作汇报/).first().waitFor()
  await body.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('复核完成。')
  await page.locator('.zx-status').getByText('未保存').waitFor()
  await goHome(page)
  await click('空白文档')
  const copy=join(out,'word-start-copy-'+randomUUID()+'.docx')
  await Promise.all([dialog.getByRole('button',{name:'另存为并新建'}).click(),nativePicker(copy)])
  await body.waitFor()
  assert.equal((await body.innerText()).trim(),'')
  assert.deepEqual(await readFile(generated),original)
  assert.notDeepEqual(await readFile(copy),original)
  console.log('Word copy',copy)
  console.log('PASS blank starters, draft failure, recent, cancel, save and save-as before new')
}
