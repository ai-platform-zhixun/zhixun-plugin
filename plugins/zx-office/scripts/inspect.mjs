import {requireKw as require} from './dev-paths.mjs'
import {createFile,fileAction,goHome} from './office-actions.mjs'
import { resolve,join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
const { chromium }=require('playwright')
const out=resolve(import.meta.dirname,'../.evidence')
await mkdir(out,{recursive:true})
const port=Number(process.env.DSH_PREVIEW_DEBUG_PORT)
const browser=await chromium.connectOverCDP('http://127.0.0.1:'+port)
const mode=process.argv[2] || 'start'
try {
  let page
  for (let i=0;i<80&&!page;i++) {
    for (const p of browser.contexts().flatMap(c=>c.pages())) {
      if(mode==='start' && await p.locator('#preview-skip,#skip-key').first().isVisible().catch(()=>false)) await p.locator('#preview-skip,#skip-key').first().click().catch(()=>{})
      if (await p.locator('.dsh-wt_publishedDrawer,.zx-office,button[aria-label="文档工作台"],button[aria-label="Document workbench"]').first().count().catch(()=>0)) page=p
    }
    if(!page) await sleep(350)
  }
  if (!page) {
    for(const p of browser.contexts().flatMap(c=>c.pages())) console.log('window',new URL(p.url()).protocol,(await p.title()).slice(0,50))
    throw Error('Missing drawer')
  }
  page.setDefaultTimeout(8000)
  const office=page.locator('.zx-office')
  const legacy=page.locator('.dsh-wt_publishedDrawer')
  const drawer=await legacy.count() ? legacy : page.getByRole('navigation',{name:/^(全局面板|Global panels)$/i})
  const enter=async()=>{
    const entry=drawer.getByRole('button',{name:/文档工作台|Document workbench/})
    const expand=page.getByRole('button',{name:/^(打开侧边栏|展开侧边栏|展开侧栏|Open sidebar|Expand sidebar)$/i}).first()
    if(await expand.isVisible())await expand.click()
    if(await legacy.count() && !await entry.isVisible()) await legacy.getByRole('button',{name:/^(工作台|Worktable)$/}).click()
    await entry.waitFor()
    await drawer.screenshot({path:join(out,'drawer.png')})
    await entry.click()
    await office.waitFor()
  }
  page.on('pageerror',err=>console.log('error',err.message.replace(/token=[^& ]+/g,'hidden').slice(0,140)))
  page.on('response',r=>{if(r.url().includes('api/zx-office')||r.url().includes('/docs/?')) console.log('reply',new URL(r.url()).pathname,r.status())})
  page.on('console',m=>{if(m.type()==='error'&&/frame|zx-office|GenOffice/i.test(m.text())) console.log(m.text().replace(/token=[^& ]+/g,'hidden').slice(0,160))})
  console.log('origin',await page.evaluate(()=>location.origin))
  if (!await office.isVisible()) await enter()
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  if(mode==='start'||mode==='state') {
    await sleep(mode==='start'?4500:100)
    console.log('bar',(await office.innerText()).slice(0,180))
    if(await page.locator('.zx-office-frame:visible').count()) console.log('frame',await frame.locator('body').innerText({ timeout:12000 }).then(t=>t.slice(0,165)))
    if(mode==='start') {
      await office.locator('.zx-start').waitFor({timeout:15000})
      await page.waitForFunction(()=>document.querySelector('.zx-actions button:enabled'),undefined,{timeout:18000})
      await office.screenshot({path:join(out,'homepage.png'),scale:'css'})
    }
  }
  const button=name=>office.getByRole('button',{name,exact:true})
  if(mode==='open'||mode==='new'){
    if(await office.locator('.zx-start').isVisible()){
      if(mode==='open')await button('打开本地文件').click()
      else await createFile(page,'docs')
    }else await fileAction(page)(mode==='open'?'打开':'新建')
  }
  if(mode==='home')await goHome(page)
  if(mode==='recent'){
    await office.getByLabel('搜索文档').fill('contract.docx')
    await office.locator('.zx-docs button').filter({hasText:'contract.docx'}).first().click()
    await editor.getByText('30 天内付款。',{exact:true}).first().waitFor()
    console.log('PASS: reopened recent document')
  }
  if(mode==='save') await button('保存').click()
  if(mode==='saveas') await button('另存为').click()
  if(mode==='capture'||mode==='reopen'||mode==='small') {
    await editor.waitFor()
    const b=await page.locator('.zx-office-frame:visible').boundingBox()
    console.log('size',b,'text',(await editor.innerText()).slice(0,100))
    await page.screenshot({path:join(out,mode+'.png'),clip:{x:b.x,y:b.y,width:b.width,height:Math.min(440,b.height)},scale:'css'})
  }
  if(mode==='edit') {
    const assert=(await import('node:assert/strict')).default
    await editor.getByText('30 天内付款。',{exact:true}).first().waitFor()
    await editor.click()
    const k=page.keyboard
    await k.press('Control+Home')
    for(let i=0;i<2;i++)await k.press('Shift+ArrowRight')
    await k.type('45')
    await k.press('Control+End')
    await k.type('-OK')
    await k.press('Control+Home')
    for(let i=0;i<4;i++)await k.press('Shift+ArrowRight')
    const track=frame.locator('.ai-track-btn')
    if(await track.getAttribute('aria-pressed')!=='true')await track.click()
    const composer=frame.locator('.ai-dock textarea:visible').first()
    await composer.fill('直接修改文档。把选中的付款期限从“天”改为“个自然日”，保留原来的数字。仅改这一处，调用编辑工具完成。')
    await composer.press('Enter')
    await page.waitForTimeout(1200)
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:100000})
    await page.waitForTimeout(400)
    await office.screenshot({path:join(out,'native-toolbar.png'),scale:'css'})
    const b=await page.locator('.zx-office-frame:visible').boundingBox()
    await page.screenshot({path:join(out,'native-dual.png'),clip:b,scale:'css'})
    console.log('doc', (await editor.innerText()).slice(0,120))
    await editor.locator('.doc-ins').first().waitFor()
    await editor.locator('.doc-del').first().waitFor()
    await button('返回智询').click()
    await enter()
    await editor.locator('.doc-ins').first().waitFor()
    assert.match(await editor.innerText(),/KW-001-OK/)
    console.log('PASS: selection, revision, retained manual edit after return')
  }
} finally { await browser.close() }
