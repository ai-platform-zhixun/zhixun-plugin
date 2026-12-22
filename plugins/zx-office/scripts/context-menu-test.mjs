import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Count the real Electron requests that apps/desktop/src/main.ts would turn
// into native menus. Do not display a second popup or collect clipboard data.
export async function observeDesktopMenus(app) {
  await app.evaluate(({BrowserWindow}) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
    globalThis.zxNativeMenus = 0
    win.webContents.on('context-menu', (_event, params) => {
      if (params.isEditable || params.selectionText.length) globalThis.zxNativeMenus++
    })
  })
  return () => app.evaluate(() => globalThis.zxNativeMenus)
}

async function observeFrameMenus(editor) {
  const records=await editor.evaluateHandle(el=>{
    const unhandled=[]
    el.ownerDocument.defaultView.addEventListener('contextmenu',event=>{
      if (!event.defaultPrevented) unhandled.push(event.timeStamp)
    })
    return unhandled
  })
  return () => records.evaluate(items=>items.length)
}

export async function verifyContextMenu({app,page,frame,editor,composer,out}) {
  // In the published client CDP only has renderer access. Observe the final
  // event after React has handled it. The native test counts webContents events.
  const count = app ? await observeDesktopMenus(app) : await observeFrameMenus(editor)
  const menu = frame.locator('.ctx-menu')
  const trigger = frame.locator('.ai-ask-trigger:visible')
  const paragraph = editor.getByText('交付地点：上海',{exact:true}).first()
  const textBox = async locator => {
    const box = await locator.boundingBox()
    const text = await locator.evaluate(el=>{
      const r=el.ownerDocument.createRange()
      r.selectNodeContents(el)
      const a=r.getBoundingClientRect(),b=el.getBoundingClientRect()
      return {x:a.left-b.left,y:a.top-b.top+a.height/2,w:a.width,h:a.height}
    })
    return {...text,x:box.x+text.x,y:box.y+text.y}
  }
  const selected = () => editor.evaluate(el => el.ownerDocument.getSelection()?.toString())
  const close = async () => {
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'detached'})
  }
  const inspect = async (state,hostBefore) => {
    await menu.first().waitFor({timeout:4000})
    await page.waitForTimeout(300)
    const stats = { word:await menu.count(), native:(await count())-hostBefore, ai:await trigger.count() }
    console.log(state, JSON.stringify(stats))
    return stats
  }
  for (const [theme,width] of [['light',1410],['dark',1080]]) {
    if (app) await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,840),width)
    else await page.setViewportSize({width,height:960})
    await page.emulateMedia({colorScheme:theme})
    await page.waitForTimeout(800)
    const text=await textBox(paragraph)
    const {x,y}=text
    await page.mouse.move(x+1,y)
    await page.mouse.down()
    await page.mouse.move(x+text.w-1,y,{steps:14})
    await page.mouse.up()
    await page.waitForTimeout(280)
    assert.equal(await selected(),'交付地点：上海')
    const initialTrigger=await trigger.count()
    assert.equal(initialTrigger,1)
    const before=await count()
    await page.mouse.click(x+text.w/2,y,{button:'right'})
    const stats=await inspect(theme+' selection',before)
    assert.equal(await selected(),'交付地点：上海')
    assert.ok(await menu.locator('.ctx-item').filter({hasText:'复制'}).first().isVisible())
    const bounds=await menu.first().boundingBox()
    const clip={x:Math.floor(Math.min(x,bounds.x)-20),y:Math.floor(Math.min(y-36,bounds.y-6)),
      width:Math.ceil(Math.max(bounds.x+bounds.width,x+text.w+80)-Math.min(x,bounds.x)+34),
      height:Math.ceil(bounds.y+bounds.height-Math.min(y-36,bounds.y-6)+20)}
    assert.deepEqual(stats,{word:1,native:0,ai:0})
    assert.ok(bounds.y >= y+text.h/2-1 || bounds.y+bounds.height <= y-text.h/2+1)
    await page.mouse.click(x+text.w/2,y,{button:'right'})
    assert.deepEqual(await inspect(theme+' repeated',before),{word:1,native:0,ai:0})
    const png=app ? await app.evaluate(async({BrowserWindow},clip)=>{
      const win=BrowserWindow.getAllWindows()[0]
      await win.webContents.capturePage()
      return (await win.webContents.capturePage(clip)).toPNG().toString('base64')
    },clip) : (await page.screenshot({clip})).toString('base64')
    await writeFile(join(out,(app?'':'desktop-')+'context-menu-'+theme+'.png'),Buffer.from(png,'base64'))
    await close()
    assert.equal(await selected(),'交付地点：上海')
    assert.equal(await trigger.count(),initialTrigger)
    const first=await textBox(editor.getByText('30 天内付款。',{exact:true}).first())
    await page.mouse.move(first.x+1,first.y)
    await page.mouse.down()
    await page.mouse.move(x+text.w-1,y,{steps:14})
    await page.mouse.up()
    const both=await selected()
    assert.match(both,/30 天内付款。[\s\S]*交付地点：上海/)
    await page.mouse.click(first.x+first.w/2,first.y,{button:'right'})
    assert.deepEqual(await inspect(theme+' multiline',before),{word:1,native:0,ai:0})
    assert.equal(await selected(),both)
    const multi=await menu.boundingBox()
    assert.ok(multi.y>=y+text.h/2-1 || multi.y+multi.height<=first.y-first.h/2+1 ||
      multi.x>=Math.max(x+text.w,first.x+first.w)-1 || multi.x+multi.width<=Math.min(x,first.x)+1,
      'menu covers the second line of a two-line selection')
    await page.mouse.click(x+4,y)
    await menu.waitFor({state:'detached'})
    const old=await count()
    await page.mouse.click(x+4,y,{button:'right'})
    assert.deepEqual(await inspect(theme+' caret',old),{word:1,native:0,ai:0})
    await close()
  }
  if (!app) {
    console.log('PASS published selection, repeat, multiline, caret and dismissal')
    return
  }
  const prev=await count()
  await composer.click({button:'right'})
  await page.waitForTimeout(400)
  assert.equal(await menu.count(),0)
  assert.equal(await count(),prev+1)
  console.log('PASS selected text, caret, dismissal, separate text input menu')
}
