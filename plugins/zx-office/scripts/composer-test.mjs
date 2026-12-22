import assert from 'node:assert/strict'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function verifyComposer({app, page, frame, out, click, recent, profile, sheets=false}) {
  assert.ok(!process.argv.includes('--live'))
  const kind = sheets ? 'excel' : 'word'
  const box = frame.locator('.ai-composer textarea:visible').first()
  const button = frame.locator('.ai-input-footer .ai-send-btn:visible').first()
  const shot = async name => {
    const area = await frame.locator('.ai-input-box:visible').first().boundingBox()
    const rect = Object.fromEntries(Object.entries(area).map(([k,v])=>[k,Math.round(v)]))
    const png = await app.evaluate(async ({BrowserWindow},clip)=>{
      const win=BrowserWindow.getAllWindows()[0]
      await win.webContents.capturePage()
      return (await win.webContents.capturePage(clip)).toPNG().toString('base64')
    },rect)
    await writeFile(join(out, 'composer-'+kind+'-'+name+'.png'), Buffer.from(png,'base64'))
  }
  await box.waitFor()
  assert.equal(await frame.locator('.ai-model-picker,.ai-model-pop,.ai-model-chip').count(),0)
  const picker=frame.locator('.zx-model button[aria-haspopup=menu]:visible').first()
  await picker.waitFor()
  await box.evaluate((el, sheets)=>{
    const listeners=new Set()
    Object.assign(sheets ? window.desktopApi : window.desktop, {
      onAiStream(listener){ listeners.add(listener); return ()=>listeners.delete(listener) },
      async aiStream({requestId}) {
        const send=chunk=>{ for(const fn of listeners) fn({requestId,...chunk}) }
        window.zxAnswer=()=>{send({type:'delta',text:'已收到测试消息。'});send({type:'done'})}
      },
      async aiStreamCancel(){window.zxStopped=true}
    })
  },sheets)
  const prompt = '请确认收到这条测试消息。'
  // A hidden window does not reliably advance CSS transitions between captures.
  await app.evaluate(({BrowserWindow})=>{
    const window=BrowserWindow.getAllWindows()[0]
    window.setSkipTaskbar(true)
    window.setOpacity(0)
    window.showInactive()
  })
  for(const [theme,width,color] of [['light',1410,'rgb(65, 118, 230)'],['dark',1100,'rgb(122, 170, 255)']]) {
    await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,850),width)
    await page.emulateMedia({colorScheme:theme})
    for(const enabled of [false,true]) {
      await box.fill(enabled?prompt:'')
      await page.mouse.move(1,1)
      await page.waitForTimeout(450)
      const state=await button.evaluate(el=>{
        const css=getComputedStyle(el)
        const footer=el.closest('.ai-input-footer')
        return [el.disabled,css.width,css.height,css.borderRadius,css.backgroundColor,css.color,css.opacity,
          el.querySelector('svg path')?.getAttribute('d')?.startsWith('M8.3125'),footer.scrollWidth<=footer.clientWidth+1]
      })
      console.log(kind, theme, JSON.stringify(state))
      assert.deepEqual(state,[!enabled,'34px','34px','999px',color,'rgb(255, 255, 255)',enabled?'1':'0.4',true,true])
      await shot(theme+(enabled?'-ready':'-empty'))
    }
  }
  await button.click()
  await frame.locator('.ai-stop-btn svg rect').first().waitFor()
  assert.ok(await picker.isDisabled())
  await page.waitForTimeout(400)
  await shot('stop')
  await box.evaluate(()=>window.zxAnswer())
  await frame.getByText('已收到测试消息。',{exact:true}).first().waitFor()
  await frame.locator('.ai-stop-btn').waitFor({state:'detached'})
  assert.ok(await picker.isEnabled())
  if(!sheets) {
    const chats=join(profile,'projects/default/chats')
    await page.waitForTimeout(550)
    const files=(await readdir(chats)).filter(n=>n.endsWith('.jsonl'))
    assert.equal(files.length,1)
    const rows=(await readFile(join(chats,files[0]),'utf8')).trim().split('\n').map(line=>JSON.parse(line))
    assert.deepEqual(rows.map(m=>m.role),['user','assistant'])
    await frame.getByRole('button',{name:'新对话',exact:true}).click()
    await frame.getByText(prompt,{exact:true}).waitFor({state:'hidden'})
    await click('新建')
    await page.locator('.zx-current').filter({hasText:'未命名'}).waitFor()
    assert.equal(await frame.getByText(prompt,{exact:true}).count(),0)
    await click('文档首页')
    await recent.click()
    await frame.getByText(prompt,{exact:true}).first().waitFor()
    await frame.getByText('已收到测试消息。',{exact:true}).first().waitFor()
    console.log('PASS stored JSONL, new chat, document isolation and reopen')
  }
  await box.fill('停止测试')
  await box.press('Enter')
  await frame.locator('.ai-stop-btn').first().click()
  await frame.locator('.ai-stop-btn').waitFor({state:'detached'})
  assert.ok(await box.evaluate(()=>window.zxStopped))
  console.log('PASS',kind,'desktop send and stop controls')
}
