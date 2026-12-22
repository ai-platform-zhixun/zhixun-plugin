import assert from 'node:assert/strict'
import { join } from 'node:path'
import { copyFile, rename, readFile } from 'node:fs/promises'
import { nativePicker } from './native-picker.mjs'

export async function verifyBatch({page,frame,editor,file,click,out}) {
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  const queue=async (start,end,text)=>{
    await editor.focus()
    await page.keyboard.press('Control+'+start)
    await page.keyboard.press('Shift+'+end)
    await frame.locator('.ai-ask-trigger').click()
    await frame.locator('.ai-ask-pop-input').fill(text)
    await frame.getByText('加入队列',{exact:true}).click()
  }
  await queue('Home','End','仅将数字 30 改为 60，保留其他文字和标点。')
  await queue('End','Home','仅将编号 KW-001 改为 KW-042，保留其他文字。')
  await frame.getByText('发送 2 条修改',{exact:true}).click()
  const writing=frame.locator('html[data-zx-writing]')
  await writing.waitFor({state:'attached'})
  await writing.waitFor({state:'detached',timeout:180000})
  await page.waitForTimeout(650)
  const text=await editor.innerText()
  console.log('Batch result',text.slice(0,110),(await frame.locator('.ai-dock').innerText()).slice(-160))
  assert.match(text,/60\s*天内付款。/)
  assert.match(text,/交付地点：上海/)
  assert.match(text,/签约编号 KW-042/)
  assert.doesNotMatch(text,/KW-001|30\s*天/)
  assert.equal(await page.locator('.zx-office [aria-label="版本历史"]').count(),0)
  await click('保存')
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  const original=await readFile(file)
  await copyFile(file,join(out,'batch-result.docx'))
  console.log('PASS selected two paragraphs, modified both without a version panel')
  const copy=join(out,'fork-'+Date.now()+'.docx')
  await Promise.all([click('另存为'),nativePicker(copy)])
  await page.locator('.zx-current').filter({hasText:'fork-'}).waitFor()
  await click('新建')
  await page.waitForTimeout(550)
  const reopen=async path=>{
    await Promise.all([click('打开'),nativePicker(path)])
    await editor.getByText(/KW-042/).first().waitFor()
    await frame.locator('.ai-msg-user').first().waitFor()
    console.log('PASS chat reloaded',(await frame.locator('.ai-msg-user').first().innerText()).slice(0,65))
  }
  await reopen(copy)
  assert.equal(await page.locator('.zx-office [aria-label="版本历史"]').count(),0)
  await click('新建')
  await page.waitForTimeout(550)
  const moved=copy.replace('fork-','moved-')
  await rename(copy,moved)
  await reopen(moved)
  assert.equal(await page.locator('.zx-office [aria-label="版本历史"]').count(),0)
  assert.deepEqual(await readFile(file),original)
  console.log('PASS independent Save As and renamed file chat')
}
