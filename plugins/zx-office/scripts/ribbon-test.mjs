import assert from 'node:assert/strict'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'

/** Verify the native band in the embedded Word editor, using real pointer clicks. */
export async function verifyRibbon({app, page, frame, editor, out}) {
  // A hidden Electron window suspends compositor-driven smooth scrolling.
  // Keep it active for painting without taking focus or showing a test window.
  await app.evaluate(({BrowserWindow})=>{
    const win = BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  const band = frame.locator('.ribbon [data-ribbon-body]')
  const left = frame.locator('.ribbon-edge-start')
  const right = frame.locator('.ribbon-edge-end')
  const measure = () => band.evaluate(el => ({
    width: el.clientWidth, total: el.scrollWidth, x: el.scrollLeft, height: el.clientHeight,
  }))
  const resize = async (width, theme) => {
    await app.evaluate(({BrowserWindow}, width) => {
      BrowserWindow.getAllWindows()[0].setContentSize(width, 800)
    }, width)
    await page.waitForFunction(w => Math.abs(innerWidth - w) < 3, width)
    await page.emulateMedia({ colorScheme:theme })
    await page.waitForTimeout(320)
  }
  const capture = async (name, edge) => {
    const {x,y,width,height} = await band.boundingBox()
    const rect = {x:Math.round(x + (edge === 'end' ? width - 245 : 0)), y:Math.round(y), width:245, height:Math.ceil(height)}
    const png = await app.evaluate(async ({BrowserWindow},r) => {
      const win = BrowserWindow.getAllWindows()[0]
      await win.webContents.capturePage(r)
      return (await win.webContents.capturePage(r)).toPNG().toString('base64')
    },rect)
    await writeFile(join(out,'ribbon-'+name+'.png'),Buffer.from(png,'base64'))
  }
  const check = async (start,end) => {
    await left.waitFor({state:start?'visible':'hidden', timeout:3500})
    await right.waitFor({state:end?'visible':'hidden', timeout:3500})
  }
  const scroll = async (button, direction) => {
    const before = await measure()
    await band.evaluate(el=>{
      el.removeAttribute('data-test-scroll-end')
      el.addEventListener('scrollend',()=>el.setAttribute('data-test-scroll-end',''),{once:true})
    })
    await button.click()
    await frame.locator('[data-ribbon-body][data-test-scroll-end]').waitFor({timeout:3500})
    const after = await measure()
    await check(after.x>1,after.x+after.width<after.total-1)
    console.log('Ribbon scrolled',before.x,after.x)
    assert.ok(direction*(after.x-before.x)>1, 'arrow must move the ribbon')
    assert.equal(after.height,before.height)
    assert.equal(after.total,before.total)
    return after
  }
  await resize(760,'light')
  const initial = await measure()
  const tabs=frame.locator('.ribbon-tabs').first()
  assert.ok(await tabs.evaluate(el=>el.scrollWidth<=el.clientWidth),'All tab actions fit')
  await tabs.screenshot({path:join(out,'070-ribbon-tabs.png')})
  console.log('Ribbon baseline',initial)
  assert.ok(initial.total > initial.width + 1)
  await check(false,true)
  await capture('light','end')
  const toggle=frame.locator('.zx-ribbon-toggle')
  const checkButton=async expanded=>{
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    assert.ok(await toggle.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.x>=0 && r.right<=window.innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }),'Collapse button must stay visible')
    await band.waitFor({state:expanded?'visible':'hidden',timeout:3000})
  }
  const fade=await right.evaluate(el=>getComputedStyle(el,'::before').backdropFilter)
  assert.match(fade,/blur/)
  await checkButton(true)
  const layout=async name=>{
    await toggle.click()
    await frame.getByRole('menuitemradio',{name,exact:true}).click()
  }
  await layout('紧凑工具栏')
  await frame.locator('.ribbon-compact').waitFor()
  await toggle.click()
  await frame.getByRole('menuitemradio',{name:'紧凑工具栏',checked:true}).waitFor()
  await page.keyboard.press('Escape')
  await frame.locator('.zx-ribbon-menu').waitFor({state:'hidden'})
  await layout('折叠工具栏')
  await checkButton(false)
  await check(false,false)
  await tabs.screenshot({path:join(out,'070-ribbon-collapsed.png')})
  await layout('标准工具栏')
  await checkButton(true)
  await check(false,true)
  console.log('PASS narrow toolbar button, fold, expand and edge blur',fade)
  await editor.focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+ArrowRight')
  const selection = () => editor.evaluate(el=>el.ownerDocument.getSelection().toString())
  assert.equal(await selection(),'3')
  let state = await scroll(right,1)
  assert.equal(await selection(),'3')
  assert.ok(await editor.evaluate(el=>el.contains(el.ownerDocument.activeElement)))
  await check(true,state.x+state.width<state.total-1)
  for(let i=0; i<6 && await right.isVisible(); i++) state=await scroll(right,1)
  await check(true,false)
  await resize(760,'dark')
  await capture('dark','start')
  await checkButton(true)
  for(let i=0; i<6 && await left.isVisible(); i++) state=await scroll(left,-1)
  await check(false,true)
  assert.ok(state.x<=1)
  await page.keyboard.press('Control+F1')
  await checkButton(false)
  await check(false,false)
  await page.keyboard.press('Control+F1')
  await checkButton(true)
  await check(false,true)
  await page.keyboard.press('Control+Alt+k')
  await frame.locator('.ribbon-compact').waitFor({timeout:3000})
  await page.waitForTimeout(180)
  const compact=await measure()
  assert.ok(compact.height<initial.height)
  await check(false,compact.total>compact.width+1)
  if(compact.total>compact.width+1){
    await capture('compact','end')
    await scroll(right,1)
    await scroll(left,-1)
    await check(false,true)
  }
  console.log('PASS compact ribbon',compact)
  await page.keyboard.press('Control+Alt+k')
  await frame.locator('.ribbon-compact').waitFor({state:'detached',timeout:3000})
  await resize(1024,'dark')
  await frame.locator('.ribbon-tab').filter({hasText:/^视图$/}).first().click({timeout:3000})
  await page.waitForTimeout(250)
  const other=await measure()
  await check(other.x>1,other.x+other.width<other.total-1)
  await resize(Math.max(1600,Math.ceil(other.total+50)),'light')
  await checkButton(true)
  const wide=await measure()
  assert.ok(wide.total<=wide.width+1)
  await check(false,false)
  console.log('PASS ribbon arrows, selection, collapse, tab switch and wide window',other,wide)
}
