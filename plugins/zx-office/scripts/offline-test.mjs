import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

export async function verifyOffline({page,frame,editor,file}) {
  const original=await readFile(file)
  const api=await editor.evaluate(el=>{
    const api=el.ownerDocument.defaultView.desktop
    return ['zoteroCommand','respondToZotero','onZoteroRequest','aiGskStatus','aiGskLogin',
      'webSearch','imageSearch','analyzeMedia','fetchImage','aiGenerateImage','setAiSettings'].filter(k=>k in api)
  })
  assert.deepEqual(api,[])
  const links=await editor.evaluate(el=>{
    const results=[]
    for(const href of ['https://example.invalid/','#bookmark']){
      const anchor=document.createElement('a')
      anchor.href=href
      document.body.append(anchor)
      // Stop navigation in the fixture itself, after recording capture-phase handling.
      anchor.addEventListener('click',e=>{results.push(e.defaultPrevented);e.preventDefault()})
      anchor.click()
      anchor.remove()
    }
    return results
  })
  assert.deepEqual(links,[true,false])
  const refused=await editor.evaluate(async el=>{
    const api=el.ownerDocument.defaultView.desktop
    const result=await api.saveImageAs('https://example.invalid/image.png')
    return result?.ok===false
  })
  assert.equal(refused,true)
  for(const theme of ['light','dark']){
    await page.emulateMedia({colorScheme:theme})
    await frame.getByText('引用',{exact:true}).first().click()
    assert.doesNotMatch(await frame.locator('[data-ribbon-body]').innerText(),/Zotero/i)
    await frame.getByText('插入',{exact:true}).first().click()
    const ribbon=await frame.locator('[data-ribbon-body]').innerText()
    assert.doesNotMatch(ribbon,/超链接|^链接$/m)
    assert.match(ribbon,/书签/)
  }
  await editor.focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('LOCAL-')
  await frame.getByText('审阅',{exact:true}).first().click()
  const compare=frame.getByRole('button',{name:'比较',exact:true})
  const choose=async(buffer)=>{
    const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:6000}),compare.click()])
    await picker.setFiles({name:'read-only.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer})
  }
  await choose(Buffer.from('invalid'))
  await frame.getByText(/比较失败/).first().waitFor()
  await choose(original)
  const pane=frame.locator('.compare-pane')
  await pane.waitFor()
  assert.match(await pane.innerText(),/read-only\.docx/)
  assert.match(await pane.innerText(),/LOCAL-/)
  const out=new URL('../.evidence/',import.meta.url)
  await mkdir(out,{recursive:true})
  for(const colorScheme of ['light','dark']) {
    await page.emulateMedia({colorScheme})
    await page.waitForTimeout(300)
    await pane.screenshot({path:fileURLToPath(new URL('036-compare-'+colorScheme+'.png',out))})
  }
  assert.equal(await page.locator('.zx-current').count(),1)
  await pane.locator('.comments-pane-close').click()
  await page.locator('.zx-office').getByText('未保存',{exact:true}).waitFor()
  assert.deepEqual(await readFile(file),original)
  console.log('PASS isolated comparison of unsaved text, invalid DOCX, no write, one tab, no online APIs or Zotero')
  await editor.evaluate(el=>{
    const data=new DataTransfer()
    data.setData('text/html','<img src="https://images.invalid/offline.png">')
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
  })
  await frame.getByText(/已阻止下载网络图片/).first().waitFor()
  const count=await editor.locator('img').count()
  await editor.evaluate(el=>{
    const data=new DataTransfer()
    const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
    data.items.add(new File([bytes],'pixel.png',{type:'image/png'}))
    el.focus()
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
  })
  await editor.locator('img').nth(count).waitFor({state:'attached'})
  console.log('PASS remote paste blocked and clipboard bitmap inserted')
}
