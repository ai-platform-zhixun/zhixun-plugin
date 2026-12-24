import {desktopPath as zxHostRoot} from './dev-paths.mjs'
import {join as zxHostJoin} from 'node:path'
process.env.ZX_TEST_DESKTOP_MANIFEST ??= zxHostJoin(zxHostRoot,'apps/desktop/package.json')
import {wordSample, kw, requireKw as require} from './dev-paths.mjs'
import {installOfficeLookup} from './office-lookup-fixture.mjs'
import {fileAction} from './office-actions.mjs'
import {professionalHomes} from './professional-homes-test.mjs'
import {nativePicker} from './native-picker.mjs'
import {randomUUID} from 'node:crypto'
import { OfficeService } from '../dist/index.js'
import { mkdtemp, rm, writeFile, mkdir, copyFile, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
const { _electron } = require('playwright')
const temp = await mkdtemp(join(tmpdir(),'zx-probe-'))
const paired=process.argv.includes('--paired-home')
const evidence=process.argv.includes('--word-evidence')
if(evidence)process.env.ZX_WORD_EVIDENCE='1'
const service = new OfficeService(join(temp,'engine'),evidence?{get:()=>undefined}:undefined,undefined,require('electron'))
const origin = 'dsh-app://app'
let app
try {
  const out=resolve(import.meta.dirname,'../.evidence')
  await mkdir(out,{recursive:true})
  const file=join(temp,'contract.docx')
  await copyFile(wordSample,file)
  await mkdir(join(temp,'engine'))
  await writeFile(join(temp,'engine/recent.json'),JSON.stringify(process.argv.includes('--first-visit')?[]:[file]))
  if(process.argv.includes('--mixed')){
    const sample=async(pattern,destination,record)=>{
      const fileName=process.argv.find(arg=>pattern.test(arg))
      assert.ok(fileName,'Pass the verified synthetic '+destination+' sample name')
      const path=join(temp,destination)
      await copyFile(join(out,fileName),path)
      await writeFile(join(temp,'engine',record),JSON.stringify([path]))
    }
    await sample(/^slides-\d+\.pptx$/,'交付复盘.pptx','slides-recent.json')
    await sample(/^orders-\d+\.xlsx$/,'订单明细.xlsx','zx-sheets-recent.json')
  }
  let recovery
  if(process.argv.includes('--word-recovery')){
    const {seedWordRecovery}=await import('./word-open-test.mjs')
    recovery=await seedWordRecovery(join(temp,'engine'),file)
  }
  const url=await service.start(origin)
  const entry=join(temp,'parent.cjs')
  await writeFile(entry,"const {app,BrowserWindow,protocol}=require('electron');protocol.registerSchemesAsPrivileged([{scheme:'dsh-app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);let win;app.whenReady().then(()=>{protocol.handle('dsh-app',req=>new URL(req.url).pathname==='/icon.png'?new Response(require('node:fs').readFileSync("+JSON.stringify(resolve(import.meta.dirname,'../src/assets/brand.png'))+"),{headers:{'Content-Type':'image/png'}}):new Response('<body></body>',{headers:{'Content-Type':'text/html'}}));win=new BrowserWindow({width:1150,height:840,show:false});win.loadURL('dsh-app://app/')})")
  app = await _electron.launch({executablePath:require('electron'),args:[...paired?['--force-device-scale-factor=1']:[],'--user-data-dir='+join(temp,'parent'),entry]})
  const page=await app.firstWindow()
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  page.on('pageerror',e=>console.log('error',e.message.slice(0,200)))
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().replace(/token=[^& ]+/g,'token=hidden').slice(0,160))})
  page.setDefaultTimeout(14000)
  const { build }=require('esbuild')
  const client=paired?`import * as jsx from 'react/jsx-runtime'
    import * as react from 'react'
    let apply
    window.__ModuleLoader__={load:({factory})=>{
      apply=factory(name=>{
        if(name==='react')return react
        if(name==='react/jsx-runtime')return jsx
        throw Error('Unexpected client import '+name)
      }).apply
    }}
    ${await readFile(process.argv.at(-1),'utf8')}`:"import {apply} from './src/client'"
  const fixture=await build({stdin:{ contents:`
    import {createRoot} from 'react-dom/client'
    import {createElement} from 'react'
    ${client}
    const container=document.createElement('div')
    document.body.style='margin:0;color-scheme:light dark'
    container.style='height:100vh'
    document.body.append(container)
    const root=createRoot(container)
    apply({layout:{selectPanel:(panel,options)=>{window.selection={panel,options}}},effect:f=>f(),
      ...(window.checkTasks||window.checkWordSessions?{get:()=>({list:{subscribe:()=>()=>{},getSnapshot:()=>({items:[]})}})}:{}),
      slots:{inject:(_n,f)=>f(),register:({key,id},C)=>{
        if(key==='zx-office')root.render(createElement(C))
        if(id==='zx-office-reply'){
          const node=document.body.appendChild(document.createElement('div'))
          node.style='position:fixed;bottom:0;right:0'
          createRoot(node).render(createElement(C,{getReplyText:()=>'# 月度会议纪要\\n- 汇总区域业绩'}))
        }
        return ()=>{}
      }}})
    `,resolveDir:resolve(import.meta.dirname,'..')},bundle:true,jsx:'automatic',nodePaths:[join(kw,'node_modules')],define:(await import('./minutes-pages.mjs')).minutesPages,loader:{'.css':'text','.png':'dataurl'},write:false})
  const sessionTest=['--word-font','--word-minutes-scope','--font-guard','--word-layout','--repair-receipt'].some(flag=>process.argv.includes(flag))
  const cold=process.argv.includes('--cold-recent')
  await installOfficeLookup(page,join(temp,'engine'),url,cold)
  await page.evaluate(([tasks,sessions])=>{
    window.checkTasks=tasks
    window.checkWordSessions=sessions
  },[process.argv.includes('--tasks'),sessionTest])
  if(paired)await page.addStyleTag({path:join(zxHostRoot,'packages/client/ui-theme/src/styles/base.css')})
  await page.addScriptTag({content:fixture.outputFiles[0].text})
  const click=fileAction(page)
  const verifyHome=async()=>{
    const nav=page.locator('.zx-start aside')
    await nav.waitFor()
    assert.equal(await page.locator('.zx-start :is(.zx-composer,textarea,[aria-label="成果类型"],[contenteditable=true])').count(),0,'办公首页不挂载对话输入控件')
    assert.equal(await page.locator('.zx-start .zx-cards button').count(),3)
    assert.equal(await nav.locator('button').filter({hasText:'AI 问答'}).count(),0)
    assert.equal(await nav.locator('[title="在 Word 中提问"]').count(),0)
    for(const label of ['最近','收藏'])assert.ok(await nav.getByRole('button',{name:new RegExp('^'+label)}).first().isVisible())
  }
  await verifyHome()
  if(process.argv.includes('--word-picker')){
    process.env.ZX_VERIFY_PICKER='1'
    const target=join(out,'picker-'+randomUUID()+'.docx')
    await app.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.show()
      win.focus()
    })
    await Promise.all([click('打开本地文件'),nativePicker(target,true)])
    await page.getByRole('button',{name:'打开本地文件',disabled:false}).waitFor()
    console.log('PASS picker owner, initial stacking, release and cancellation')
    delete process.env.ZX_VERIFY_PICKER
  }
  if(evidence||process.argv.includes('--committee')||process.argv.includes('--open-source-review')){
    const {officeSkills}=await import('../src/office-skills.ts')
    await page.exposeFunction('fixtureSkill',name=>officeSkills({},undefined,'docs',name))
    await page.evaluate(()=>{
      const previous=window.fetch
      const sessions=new Map()
      window.fetch=async(url,init)=>{
        const input=JSON.parse(init?.body||'{}')
        if(window.checkWordSessions){
          if(input.op==='documentWorkspace')return Response.json({value:'fixture'})
          if(input.op==='documentSessions')return Response.json({value:sessions.get(input.doc)??[]})
          if(input.op==='page'){
            if(input.doc===window.boundAfterSave)window.reopenedAfterSave=true
            return Response.json({value:{items:[],earlier:0}})
          }
          if(['officeRoute','officeDiscover'].includes(input.op))return Response.json({value:[]})
          if(input.op==='start'){
            const session=input.session||crypto.randomUUID()
            sessions.set(input.doc,[{id:session,workspace:'fixture',title:'试写'}])
            return Response.json({value:{session,run:crypto.randomUUID()}})
          }
          if(input.op==='saved'&&window.delaySaveReceipt)await new Promise(resolve=>setTimeout(resolve,1600))
          if(input.op==='bind'){
            sessions.set(input.doc,sessions.get(input.previous)??[])
            if(input.firstSave&&sessions.get(input.doc).length)window.boundAfterSave=input.doc
          }
          if(['check','finish','cancel','bind','saved','progress'].includes(input.op))return Response.json({value:true})
        }
        return input.op==='officeSkills'?Response.json({value:await window.fixtureSkill(input.name)}):previous(url,init)
      }
    })
  }
  if(process.argv.includes('--office-authority')){
    await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
    const {verifyAuthority}=await import('../tests/office-authority-ui.mjs')
    await verifyAuthority(page)
  }else if(process.argv.includes('--word-font')){
    const {verifyWordFont}=await import('./selection-font-test.mjs')
    await verifyWordFont(page,out)
  }else if(process.argv.includes('--word-picker')){
    await verifyHome()
  }else if(cold){
    const row=page.locator('.zx-docs .zx-file').filter({hasText:'contract.docx'})
    await row.waitFor({timeout:4000})
    assert.equal(await page.locator('iframe.zx-office-frame').count(),0)
    await page.getByLabel('搜索文档').fill('missing')
    assert.equal(await row.count(),0)
    await page.getByLabel('搜索文档').fill('contract')
    const loading=page.getByRole('status').filter({hasText:'正在加载编辑器'})
    await loading.waitFor({timeout:1800})
    for(const button of [row,page.locator('.zx-create').first(),page.getByRole('button',{name:'打开本地文件'})]){
      assert.ok(await button.isDisabled())
      await button.evaluate(el=>el.click())
    }
    for(const [width,colorScheme] of [[1150,'light'],[635,'dark']]){
      await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,740),width)
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(240)
      const bounds=await loading.boundingBox()
      assert.ok(bounds.width>20&&bounds.x>=0&&bounds.x+bounds.width<=width)
      await page.screenshot({path:join(out,'recent-loading-'+colorScheme+'.png'),clip:{x:0,y:0,width,height:390},scale:'css'})
    }
    await page.evaluate(()=>window.startOffice())
    await loading.waitFor({state:'hidden'})
    assert.ok(await row.isEnabled())
    assert.equal(await page.locator('iframe.zx-office-frame:visible').count(),0)
    assert.equal(await page.getByText('正在打开',{exact:true}).count(),0)
    await row.click()
    await page.frameLocator('iframe.zx-office-frame:visible').getByText('30 天内付款。',{exact:true}).first().waitFor()
    assert.equal(await page.locator('iframe.zx-office-frame').count(),1)
    console.log('PASS searchable recent list, disabled actions during startup and explicit open after readiness')
  }else if(process.argv.includes('--home-switch')){
    const {verifyHomeSwitch}=await import('./home-switch-test.mjs')
    await verifyHomeSwitch({page,out})
  }else if(process.argv.includes('--legacy-marks')){
    const {verifyLegacyMarks}=await import('./legacy-marks-test.mjs')
    await verifyLegacyMarks({page,out})
  }else if(process.argv.includes('--word-switch')){
    const {verifyWordSwitch}=await import('./word-switch-test.mjs')
    await verifyWordSwitch({page,out,engine:join(temp,'engine')})
  }else if(process.argv.includes('--open-source-review')){
    const {verifyOpenSourceReview}=await import('./open-source-review-test.mjs')
    await verifyOpenSourceReview({page,nativePicker,out,app})
  }else if(evidence||process.argv.includes('--committee')){
    const {verifyMinutes}=await import('./committee-test.mjs')
    if(evidence){
      const {verifyWordEvidence}=await import('./word-evidence-test.mjs')
      await verifyWordEvidence({page,replay:true})
    }else await verifyMinutes({page,out,app})
  }else if(process.argv.includes('--word-picker')){
    const {verifyWordOpen}=await import('./word-open-test.mjs')
    const recent=page.locator('.zx-docs button').filter({hasText:'contract.docx'}).first()
    await recent.waitFor()
    await verifyWordOpen({page,file,engine:join(temp,'engine'),recent})
  }else if(process.argv.includes('--word-recovery')){
    const recent=page.locator('.zx-docs button').first()
    await recent.click()
    console.log('Clicked recent DOCX with a matching autosave')
    const dialog=page.getByRole('dialog',{name:'发现未保存的文档'})
    try {await dialog.waitFor({timeout:5000})}
    catch (error) {
      const frame=page.frameLocator('iframe.zx-office-frame').first()
      console.log('Home',await page.locator('.zx-start').isVisible(),'blocked',await page.locator('.zx-create:disabled').count(),
        'warning',await page.locator('.zx-warning').allTextContents(),'iframe',await page.locator('.zx-office-frame:visible').count(),
        'title',await frame.locator('.ProseMirror').first().textContent({timeout:1000}).then(x=>x.slice(0,38),()=>null))
      throw error
    }
    const disk=await readFile(file)
    const draft=await readFile(recovery)
    await dialog.screenshot({path:join(out,'word-recovery-light.png')})
    await dialog.getByRole('button',{name:'放弃草稿',exact:true}).click()
    await page.getByRole('button',{name:'确认放弃'}).waitFor()
    await page.keyboard.press('Escape')
    await page.locator('.zx-create:enabled').waitFor()
    assert.ok(draft.equals(await readFile(recovery)))
    await page.emulateMedia({colorScheme:'dark'})
    await recent.click()
    await dialog.screenshot({path:join(out,'word-recovery-dark.png')})
    await dialog.getByRole('button',{name:'取消',exact:true}).click()
    await page.locator('.zx-create:enabled').waitFor()
    await recent.click()
    await dialog.getByRole('button',{name:'恢复草稿'}).click()
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    await frame.locator('.ProseMirror').first().getByText(/KW-RECOVERED/).first().waitFor()
    await page.getByText('未保存',{exact:true}).waitFor()
    assert.ok(disk.equals(await readFile(file)))
    assert.equal(await page.locator('.zx-warning').count(),0)
    console.log('PASS Esc, cancel and reopen recovery without changing the original')
  }else if(paired){
    const {compareDesktop}=await import('./compare-home.mjs')
    await compareDesktop(page,process.argv.at(-2),out)
  }else if(process.argv.includes('--word-home')){
    await professionalHomes(page,app,out)
  }else if(process.argv.includes('--tasks')){
    await professionalHomes(page,app,out)
    assert.deepEqual(await page.evaluate(()=>window.selection),{panel:'zx-office',options:{collapseSidebar:true}})
    console.log('PASS professional home tasks and conversation drafts')
  }else{
  const recent=page.locator('.zx-docs button').first()
  await page.locator('img.zx-brand').evaluate(img=>img.decode())
  assert.equal(await page.locator('strong:has(img.zx-brand)').innerText(),'智询')
  try{ await recent.waitFor() }catch(err){console.log((await page.locator('body').innerText()).slice(0,195));throw err}
  await page.getByRole('button',{name:'新建',exact:true}).click()
  await page.getByRole('menuitem',{name:'PPT 演示文稿'}).waitFor()
  await page.screenshot({path:join(out,'081-home-menu.png'),clip:{x:0,y:0,width:1150,height:325},scale:'css'})
  await page.keyboard.press('Escape')
  const shot=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage()).resize({width:980}).toPNG().toString('base64'))
  await writeFile(join(out,'home-test.png'),Buffer.from(shot,'base64'))
  for (const [width,theme] of [[610,'dark'],[635,'light'],[1024,'dark']]) {
    await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,740),width)
    await page.emulateMedia({colorScheme:theme})
    await page.waitForFunction(w=>Math.abs(innerWidth-w)<3,width)
    await verifyHome()
    const fits=await page.locator('.zx-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)
    assert.ok(fits,'Horizontal overflow at '+width)
    const view=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage()).resize({width:Math.min(920,BrowserWindow.getAllWindows()[0].getContentSize()[0])}).toPNG().toString('base64'))
    await writeFile(join(out,'home-'+width+'.png'),Buffer.from(view,'base64'))
  }
  if(process.argv.includes('--mixed')){
    const rows=page.locator('.zx-docs .zx-file')
    const back=()=>click('文档首页')
    assert.deepEqual(await rows.evaluateAll(els=>els.map(el=>el.dataset.kind)),['docs','sheets','slides'])
    assert.equal(await page.locator('iframe.zx-office-frame').count(),1)
    for (const colorScheme of ['dark','light']){
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(230)
      await page.screenshot({path:join(out,'081-mixed-'+colorScheme+'.png'),clip:{x:0,y:0,width:1024,height:405},scale:'css'})
    }
    const docName='picker-'+randomUUID()+'.docx'
    const choice=join(out,docName)
    await copyFile(file,choice)
    try{
      for(const [pattern,kind] of [[/^orders-\d+\.xlsx$/,'sheets'],[/^slides-\d+\.pptx$/,'slides'],[null,'docs-editor']]){
        const name=pattern?process.argv.find(arg=>pattern.test(arg)):docName
        await Promise.all([click('打开本地文件'),nativePicker(join(out,name))])
        try{await page.locator('.zx-office.zx-'+kind+' footer').filter({hasText:name}).waitFor({timeout:28000})}
        catch(error){
          console.log('Picker result',await page.locator('.zx-office').evaluate(el=>[el.className,el.querySelector('[role=alert]')?.textContent,el.querySelector('footer')?.innerText]))
          throw error
        }
        await back()
      }
      console.log('PASS one native picker routed all three file types')
    }finally{await rm(choice,{force:true})}
    await rows.filter({hasText:'订单明细.xlsx'}).click()
    await page.locator('.zx-sheets footer').filter({hasText:'订单明细.xlsx'}).waitFor()
    await back()
    assert.equal(await rows.first().getAttribute('data-kind'),'sheets')
    await rows.filter({hasText:'交付复盘.pptx'}).click()
    await page.locator('.zx-slides footer').filter({hasText:'1 / 3'}).waitFor()
    await back()
    assert.equal(await rows.first().getAttribute('data-kind'),'slides')
    await rows.filter({hasText:'contract.docx'}).click()
    await page.locator('.zx-docs-editor footer').first().waitFor()
    await back()
    assert.equal(await rows.first().getAttribute('data-kind'),'docs')
    console.log('PASS mixed recent order, cold launch and automatic routing XLSX PPTX DOCX')
  }
  await click('收藏 contract.docx')
  await page.locator('aside button').filter({hasText:'收藏'}).click()
  assert.equal(await recent.count(),1)
  await click('取消收藏 contract.docx')
  assert.equal(await recent.count(),0)
  await page.locator('aside button').filter({hasText:'最近'}).first().click()
  await page.getByLabel('搜索文档').fill('zz-q')
  await page.getByText('没有匹配的文档').waitFor()
  await page.getByLabel('搜索文档').fill('')
  await click('新建 Word 文档')
  await page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first().waitFor()
  await click('文档首页')
  await recent.click()
  const editor=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
  try{await editor.getByText('30 天内付款。',{exact:true}).first().waitFor()}catch(err){console.log((await page.locator('body').innerText()).slice(0,200));throw err}
  await editor.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('-handwritten')
  await page.getByText('未保存',{exact:true}).waitFor()
  await click('文档首页')
  await click('新建 Word 文档')
  await page.getByRole('dialog',{name:'保存当前修改？'}).getByRole('button',{name:'取消'}).click()
  await page.locator('.zx-resume[data-kind=docs]').click()
  assert.match(await editor.innerText(),/handwritten/)
  // Exercise the interval before the next host status tick. Keep the
  // previous path in the host until it revalidates the recent file.
  await click('保存')
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await page.evaluate(()=>{
    window.addEventListener('message',function postponeBlank(event){
      if(event.data?.type==='zx-office' && event.data.state && !event.data.state.path){event.stopImmediatePropagation();window.delayedPath=true}
    },true)
  })
  await click('新建')
  await editor.getByText(/handwritten/).waitFor({state:'detached'})
  await page.waitForFunction(()=>window.delayedPath===true)
  await editor.evaluate((element,path)=>element.ownerDocument.defaultView.parent.postMessage({type:'zx-office',state:{ready:true,dirty:false,name:'contract.docx',path}},'*'),file)
  await click('文档首页')
  assert.match(await recent.innerText(),/正在编辑/)
  await recent.click()
  await editor.getByText(/handwritten/).first().waitFor({timeout:5000})
  console.log('PASS reopen saved DOCX before next editor status')
  console.log('PASS: favorite, filter, search, open recent, dirty guard, resume')
  }
} finally {
  await app?.close()
  service.close()
  await rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:400})
}
