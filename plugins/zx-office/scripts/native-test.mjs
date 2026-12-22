import {desktopPath as zxHostRoot,requireDesktop} from './dev-paths.mjs'
import {join as zxHostJoin} from 'node:path'
process.env.ZX_TEST_DESKTOP_MANIFEST ??= zxHostJoin(zxHostRoot,'apps/desktop/package.json')
import {wordSample, kw, requireKw as require} from './dev-paths.mjs'
import {installOfficeLookup} from './office-lookup-fixture.mjs'
import {createFile,fileAction} from './office-actions.mjs'
import { OfficeService } from '../dist/index.js'
import { readFile, mkdtemp, rm, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
const { _electron } = require('playwright')
const temp = await mkdtemp(join(tmpdir(),'zx-probe-'))
let service = new OfficeService(join(temp,'engine'),undefined,undefined,require('electron'))
const origin = 'dsh-app://app'
let app,wordFixture,modelHost
try {
  const liveWrite=process.argv.includes('--live-write')
  const hostSkills=process.argv.includes('--host-skills')
  const packagedHost=liveWrite||hostSkills
  if(packagedHost)process.env.ZX_WORD_EVIDENCE=hostSkills&&process.env.ZX_OFFICE_MATERIAL_TEST==='1'?'1':'0'
  if(packagedHost){
    assert.equal(process.argv.length,3,'单独执行打包宿主专项')
    const {nativeTestHost}=await import('./verify-native-write.mjs')
    modelHost=await nativeTestHost(temp,require('electron'),hostSkills?'skills':'write')
  }
  const liveEditor=process.argv.includes('--sheets')||process.argv.includes('--slides')&&process.argv.includes('--ppt-actions')
  if(liveEditor&&process.argv.includes('--live')){
    const {mountOfficeTestHost}=await import('./slides-actions-test.mjs')
    modelHost=await mountOfficeTestHost()
    service=new OfficeService(join(temp,'engine'),modelHost,undefined,require('electron'))
  }
  const out=resolve(import.meta.dirname,'../.evidence')
  await mkdir(out,{recursive:true})
  const demo=process.argv.includes('--turn') && process.argv.includes('--show')
  const file=demo ? join(out,'合同修订演示-'+Date.now()+'.docx') : join(temp,'contract.docx')
  if(!packagedHost)await copyFile(wordSample,file)
  const markupPages=process.argv.includes('--markup-pages') ? await import('./markup-pages-test.mjs') : null
  if(markupPages) {
    assert.ok(!demo && !process.argv.includes('--live'))
    await markupPages.prepareMarkupPages(file,require('jszip'))
  }
  await mkdir(join(temp,'engine'))
  if(process.argv.includes('--turn'))await writeFile(join(temp,'engine/app-settings.json'),JSON.stringify({authorName:'人工编辑'}))
  await writeFile(join(temp,'engine/recent.json'),JSON.stringify(packagedHost?[]:[file]))
  if(!liveWrite&&!process.argv.includes("--live"))delete process.env.MIMO_API_KEY
  if(process.argv.includes('--sessions')){
    const {tsImport}=requireDesktop('tsx/esm/api')
    const {mountWordFixture}=await tsImport('./word-host-fixture.mts',import.meta.url)
    const profile=join(temp,'zx-office','word-preview')
    await mkdir(profile,{recursive:true})
    await writeFile(join(profile,'recent.json'),JSON.stringify([file]))
    service=new OfficeService(profile,undefined,undefined,require('electron'))
    wordFixture=await mountWordFixture(file,profile)
  }
  const url=packagedHost?undefined:await service.start(origin)
  const entry=join(temp,'parent.cjs')
  await writeFile(entry,"const {app,BrowserWindow,protocol}=require('electron');protocol.registerSchemesAsPrivileged([{scheme:'dsh-app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);let win;app.whenReady().then(()=>{protocol.handle('dsh-app',req=>new URL(req.url).pathname==='/icon.png'?new Response(require('node:fs').readFileSync("+JSON.stringify(resolve(import.meta.dirname,'../src/assets/brand.png'))+"),{headers:{'Content-Type':'image/png'}}):new Response('<body></body>',{headers:{'Content-Type':'text/html'}}));win=new BrowserWindow({width:1410,height:930,show:false,webPreferences:{backgroundThrottling:false}});win.loadURL('dsh-app://app/')})")
  const launch=()=>_electron.launch({executablePath:require('electron'),
    ...(liveWrite?{env:Object.fromEntries(Object.entries(process.env).filter(([key])=>key!=='MIMO_API_KEY'))}:{}),args:['--user-data-dir='+join(temp,'parent'),entry]})
  app=await launch()
  const page=await app.firstWindow()
  const unified=process.argv.includes('--unified')
  const slides=process.argv.includes('--slides')
  const sheets=process.argv.includes('--sheets')
  if(sheets||unified||liveWrite||process.env.ZX_OFFICE_MATERIAL_TEST==='1')await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
  page.on('pageerror',e=>console.log('error',e.message.slice(0,200)))
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().replace(/token=[^& ]+/g,'token=hidden').slice(0,160))})
  page.setDefaultTimeout(14000)
  const { build }=require('esbuild')
  const plugin=packagedHost||process.argv.includes('--skills')?
    `import * as react from 'react'
     import * as jsx from 'react/jsx-runtime'
     window.__ModuleLoader__={load({factory}){window.__officePlugin=factory(name=>name==='react'?react:jsx)}}
     ${await readFile(resolve(import.meta.dirname,'../dist/client.js'),'utf8')}
     const {apply}=window.__officePlugin`:
    "import {apply} from './src/client'"
  const fixture=await build({stdin:{ contents:`
    import {createRoot} from 'react-dom/client'
    import {createElement} from 'react'
    ${plugin}
    const container=document.createElement('div')
    document.body.style='margin:0;color-scheme:light dark'
    container.style='height:100vh'
    document.body.append(container)
    const root=createRoot(container)
    const ctx={...window.zxMock,...window.zxLiveWorkspace,layout:{selectPanel:()=>{window.returned=true}},effect:f=>f(),
      slots:{inject:(_n,f)=>f(),register:({key,id},C)=>{
        if(key==='zx-office')root.render(createElement(C))
        if(window.zxMock&&id==='zx-office'){
          const card=document.createElement('div')
          card.style='position:fixed;top:2px;right:30%;z-index:99999'
          document.body.appendChild(card)
          createRoot(card).render(createElement(C,{actionUrl:'api/present.open?sessionId='+window.zxSource+'&seq=1&index=0',available:true}))
        }
      }}}
    apply(ctx)
    if(window.zxPreviewHost)ctx.get=window.zxPreviewHost
    `,resolveDir:resolve(import.meta.dirname,'..')},bundle:true,jsx:'automatic',nodePaths:[join(kw,'node_modules')],define:(await import('./minutes-pages.mjs')).minutesPages,loader:{'.css':'text','.png':'dataurl'},write:false})
  if(packagedHost)await modelHost.install(page)
  else await installOfficeLookup(page,service.profile,url)
  if(process.argv.includes('--fallback')){
    const {previewParts}=await import('../src/read-only.ts')
    const profile=join(temp,'engine')
    await page.exposeFunction('peek',input=>previewParts(profile,input.file,require('yauzl')))
    await page.evaluate(()=>{
      const start=window.fetch
      window.fetch=async (_url,init)=>{
        const input=JSON.parse(init.body)
        if(input.op==='readOnly')return Response.json({value:await window.peek(input)})
        return input.op||window.retryOffice?start(_url,init):Response.json({error:'编辑器启动失败'},{status:503})
      }
    })
  }
  if(process.argv.includes('--sessions')){
    const {mockWordHost}=await import('./word-session-test.mjs')
    await page.exposeFunction('zxWordRequest',async input=>{
      if(input.op==='check'&&process.argv.includes('--recovery')){
        const revoke=await page.evaluate(()=>{
          window.checked=(window.checked||0)+1
          return !!window.revokeSession
        })
        if(revoke)await wordFixture.call({...input,op:'cancel'})
      }
      return wordFixture.call(input)
    })
    await page.evaluate(({url,source})=>{window.zxTestUrl=url+'&zxSessions=1';window.zxSource=source},{url,source:wordFixture.source})
    await page.evaluate(mockWordHost)
  }
  if(process.argv.includes('--attachment-preview')||hostSkills&&process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
    const {installPreviewFixture}=await import('./sheets-sources-test.mjs')
    await page.evaluate(installPreviewFixture)
  }
  await page.addScriptTag({content:fixture.outputFiles[0].text})
  const click=fileAction(page)
  const checkModels=process.argv.includes('--models')
  if(!checkModels&&(slides||sheets))await createFile(page,slides?'slides':'sheets')
  if(hostSkills){
    const {verifyNativeRegistry}=await import('./verify-host-skills.mjs')
    await verifyNativeRegistry({page,app,modelHost})
  }else if(liveWrite){
    const {verifyNativeWrites}=await import('./verify-native-write.mjs')
    await verifyNativeWrites({page,app,out,click,modelHost})
  }else if(checkModels){
    const {verifyModels}=await import('./model-test.mjs')
    await verifyModels({page,app,out,kind:slides?'slides':sheets?'sheets':'docs'})
  }else if(process.argv.includes('--skills')){
    if(!slides&&!sheets)await createFile(page,'docs')
    const {officeSkills}=await import('../src/office-skills.ts')
    const demo={name:'office-test-sample',description:'测试技能',content:'合成规则',invocation:{userInvocable:true}}
    await page.exposeFunction('lookupSkill',input=>officeSkills({},{list:async()=>[demo],get:async()=>demo},input.kind,input.name))
    await page.evaluate(()=>{
      const old=window.fetch
      window.fetch=async (url,init)=>{
        const input=JSON.parse(init?.body||'{}')
        if(input.op!=='officeSkills')return old(url,init)
        return Response.json({value:await window.lookupSkill(input)})
      }
    })
    const {verifyOfficeSkills}=await import('./office-skills-test.mjs')
    await verifyOfficeSkills({page,app,out,kind:slides?'slides':sheets?'sheets':'docs',shared:true})
  }else if(unified){
    const {verifyUnified}=await import('./unified-test.mjs')
    await verifyUnified({app,page,out})
    await app.close()
    service.close()
    const folder=join(temp,'restart')
    await mkdir(folder)
    await writeFile(join(folder,'recent.json'),JSON.stringify([file]))
    service=new OfficeService(folder,undefined,undefined,require('electron'))
    const next=await service.start(origin)
    assert.notEqual(new URL(url).port,new URL(next).port)
    app=await launch()
    const second=await app.firstWindow()
    await installOfficeLookup(second,folder,next)
    await second.addScriptTag({content:fixture.outputFiles[0].text})
    await verifyUnified({app,page:second,out,restarted:true})
  }else if(slides&&process.argv.includes('--ppt-actions')){
    const {verifySlideActions}=await import('./slides-actions-test.mjs')
    await verifySlideActions(page,out,app,!!modelHost)
  }else if(slides&&process.argv.includes('--group')){
    const {verifyGroup}=await import('./deck-design-test.mjs')
    await verifyGroup({page,out,app})
  }else if(slides&&process.argv.includes('--progress')){
    const {verifySlideProgress}=await import('./slides-progress-test.mjs')
    await verifySlideProgress({page,app,out})
  }else if(slides){
    const {verifySlides}=await import('./slides-test.mjs')
    await verifySlides({page,app,out,engine:join(temp,'engine'),live:false})
  }else if(sheets){
    const {verifySheets}=await import('./sheets-test.mjs')
    const restartHome=async next=>{
      await page.reload()
      await installOfficeLookup(page,service.profile,next)
      await page.addScriptTag({content:fixture.outputFiles[0].text})
    }
    await verifySheets({page,app,out,click,service,origin,restartHome,live:process.argv.includes('--live')})
  }else{
  const recent=page.locator('.zx-docs button').first()
  await page.locator('img.zx-brand').evaluate(img=>img.decode())
  assert.equal(await page.locator('strong:has(img.zx-brand)').innerText(),'智询')
  try{ await recent.waitFor() }catch(err){console.log((await page.locator('body').innerText()).slice(0,195));throw err}
  if(process.argv.includes('--blank'))await click('新建 Word 文档')
  else await recent.click()
  if(process.argv.includes('--fallback')){
    const preview=page.getByRole('region',{name:'只读预览'})
    await preview.getByText(/交付地点：上海/).waitFor()
    assert.equal(await preview.locator('[contenteditable=true],input,textarea').count(),0)
    await page.evaluate(()=>{window.retryOffice=true})
    await preview.getByText('重新打开编辑器').click()
  }
  const frame=page.frameLocator('iframe')
  const editor=frame.locator('.ProseMirror').first()
  if(!process.argv.includes('--blank'))await editor.getByText('30 天内付款。',{exact:true}).first().waitFor()
  await page.waitForTimeout(800)
  const shot=async name=>{
    const data=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage()).resize({width:1170}).toPNG().toString('base64'))
    await writeFile(join(out,name+'.png'),Buffer.from(data,'base64'))
  }
  const geometry=()=>editor.evaluate(el=>{
    const rows=[]
    for(let x=el.firstElementChild;x;x=x.parentElement)rows.push([x.className.slice?.(0,26),Math.round(x.getBoundingClientRect().top),x.scrollTop,x.clientHeight])
    return rows
  })
  const scroller=(await geometry()).find(row=>row[0]==='editor-scroll')
  assert.ok(scroller && scroller[2]<80,'Document opened away from the first paragraph')
  await shot('native')
  console.log('ribbon', (await frame.locator('body').innerText()).slice(0,330))
  const composer=frame.locator('.ai-dock textarea:visible').first()
  await composer.waitFor()
  const brand=frame.locator('.ai-entry').filter({hasText:/^智询$/}).first()
  await brand.locator('img').evaluate(img=>img.decode())
  assert.doesNotMatch(await frame.locator('.ai-dock').innerText(),/智询\s*AI/i)
  const live=process.argv.includes('--live')
  if(process.argv.includes('--sessions')||process.argv.includes('--mindmap')||process.argv.includes('--proof')||process.argv.includes('--disk')){
    await app.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.showInactive()
    })
  }
  if(process.argv.includes('--fallback')){
    console.log('PASS startup failure, read-only text and retry into editable Word')
  }else if(process.argv.includes('--disk')){
    await (await import('./disk-test.mjs')).verifyDisk(page,file,editor)
  }else if(process.argv.includes('--proof')){
    const {verifyProof}=await import('./proof-test.mjs')
    await verifyProof({page,frame,editor,composer,file,out})
  }else if(process.argv.includes('--mindmap')){
    const {verifyMindMap}=await import('./mind-map-test.mjs')
    await verifyMindMap({page,frame,editor,click,file,out,recent})
  }else if(process.argv.includes('--sessions')&&!process.argv.includes('--recovery')){
    const {verifyWordSessions}=await import('./word-session-test.mjs')
    await composer.evaluate(()=>{
      const listeners=new Set()
      Object.assign(window.desktop,{
        onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
        async aiStream({requestId,zxRun,messages}){
          if(!zxRun||zxRun!==window.zxWordRun)throw Error('缺少 Word 轮次绑定')
          if(JSON.stringify(messages).includes('只读旧记录'))throw Error('旧记录不应进入模型请求')
          for(const fn of listeners){fn({requestId,type:'delta',text:'收到'});fn({requestId,type:'done'})}
        }
      })
    })
    await verifyWordSessions({page,frame,editor,click,recent,live:true,out,fixture:wordFixture})
    await wordFixture.verify()
    if(process.argv.includes('--history')){
      const {verifyFileHistory}=await import('./history-test.mjs')
      await verifyFileHistory(page,join(temp,'zx-office','word-preview'),out)
    }
  } else if (process.argv.includes('--offline')) {
    // Allow Playwright to wait for painted frames when capturing comparison panes.
    await app.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.showInactive()
    })
    const {verifyOffline}=await import('./offline-test.mjs')
    await verifyOffline({page,frame,editor,file})
  } else if (process.argv.includes('--context-menu')) {
    const {verifyContextMenu}=await import('./context-menu-test.mjs')
    await verifyContextMenu({app,page,frame,editor,composer,out})
  } else if (process.argv.includes('--composer')) {
    const {verifyComposer}=await import('./composer-test.mjs')
    await verifyComposer({app,page,frame,out,click,recent,profile:join(temp,'engine')})
  } else if (markupPages) {
    await markupPages.verifyMarkupPages({app,page,frame,editor,out})
  } else if (process.argv.includes('--turn')) {
    const { verifyTurn }=await import('./turn-test.mjs')
    await verifyTurn({app,page,frame,editor,composer,click,recent,out,file,live})
  } else if (process.argv.includes('--single')) {
    const {verifySingleDocument}=await import('./single-document-test.mjs')
    await verifySingleDocument({page,frame,editor,file,profile:join(temp,'engine')})
  } else if (process.argv.includes('--batch')) {
    if(!live||!process.env.MIMO_API_KEY)throw Error('Batch verification needs --live and a credential')
    const { verifyBatch }=await import('./batch-test.mjs')
    await verifyBatch({page,frame,editor,file,click,out})
  } else if (process.argv.includes('--ribbon')) {
    const { verifyRibbon } = await import('./ribbon-test.mjs')
    await verifyRibbon({app, page, frame, editor, out})
  } else if (process.argv.includes('--recovery')) {
    const { verifyRecovery } = await import('./recovery.mjs')
    await verifyRecovery({app, page, frame, editor, composer, click, recent, out})
  } else if (live) {
    if(!process.env.MIMO_API_KEY)throw Error('No MiMo credential')
    if(process.argv.includes('--overlap')){
      await composer.fill('请用 write_document 在原文末尾追加 350 字的交付验收细则，使用中文，标题为“交付验收细则”，结尾写“细则完毕”。保留前面三段不变。')
      await composer.press('Enter')
      const writing=frame.locator('html[data-zx-writing]')
      await writing.waitFor({state:'attached'})
      const started=Date.now()
      for(let i=0;Date.now()-started<165000&&await writing.count();i++){
        const body=await editor.innerText()
        if(/交付验收细则[\s\S]{10}/.test(body))break
        if(i%120===0)console.log('progress',Date.now()-started,body.length,(await frame.locator('.ai-dock').innerText()).slice(-85))
        await page.waitForTimeout(100)
      }
      const before=await editor.innerText()
      console.log('Before typing',Date.now()-started,before.length,'writing',await writing.count())
      assert.match(before,/交付验收细则/)
      assert.doesNotMatch(before,/细则完毕/)
      await editor.focus()
      await page.keyboard.press('Control+Home')
      await page.keyboard.type('HUMAN-')
      const during=await editor.innerText()
      console.log('After typing',Date.now()-started,during.length,during.slice(0,42),'writing',await writing.count())
      assert.match(during,/HUMAN-30 天内付款/)
      assert.doesNotMatch(during,/细则完毕/)
      await shot('overlap-writing')
      await writing.waitFor({state:'detached',timeout:140000})
      await page.waitForTimeout(500)
      const after=await editor.innerText()
      console.log('Completed',Date.now()-started,after.length,after.slice(0,42),after.slice(-15))
      assert.match(after,/HUMAN-30 天内付款/)
      assert.doesNotMatch(after,/<tool call/)
      assert.match(after,/KW-001/)
      assert.match(after,/细则完毕/)
      assert.ok(after.length>during.length)
      await click('保存')
      await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
      await copyFile(file,join(out,'overlap.docx'))
      await click('新建')
      await page.waitForTimeout(500)
      await click('文档首页')
      await recent.click()
      await editor.getByText(/HUMAN-30/).first().waitFor({state:'attached'})
      const reopened=await editor.innerText()
      assert.match(reopened,/HUMAN-30 天内付款/)
      assert.match(reopened,/交付验收细则/)
      assert.match(reopened,/细则完毕/)
      await shot('overlap-reopen')
      console.log('PASS overlap and reopen',reopened.length)
    }else if(process.argv.includes('--presets')){
      const requested=process.argv.filter(arg=>arg.startsWith('AI '))
      for(const title of requested.length?requested:['AI 总结','AI 思维导图','AI 排版','AI 润色']){
        const before=await editor.innerText()
        const markup=await editor.innerHTML()
        const users=await frame.locator('.ai-msg-user').count()
        await frame.locator('.ai-entry').filter({hasText:title}).first().click()
        await frame.locator('.ai-msg-user').nth(users).waitFor()
        await page.waitForTimeout(1200)
        for(let tick=0;tick<24&&await frame.locator('html[data-zx-writing]').count();tick++){
          await page.waitForTimeout(5000)
          if(tick%3===0)console.log('progress',title,(await frame.locator('.ai-dock').innerText()).slice(-180))
        }
        await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:15000})
        await page.waitForTimeout(500)
        const after=await editor.innerText()
        const answer=(await frame.locator('.ai-msg-assistant').last().innerText()).slice(-135)
        console.log(title,'answer',answer,'text changed',before!==after,'markup changed',markup!==await editor.innerHTML())
        await shot('preset-'+title)
        assert.equal(await frame.locator('.ai-msg-error').count(),0)
        if(title==='AI 思维导图')assert.ok(await frame.locator('.ai-mindmap').count())
        if(title==='AI 总结'||title==='AI 排版')assert.equal(before.trim(),after.trim())
      }
    }else if(process.argv.includes('--blank')){
      await composer.fill('直接在当前空白文档起草一则简短的会议通知，标题为“周五例会通知”，正文写周五下午两点在三楼会议室开会。请实际调用工具写入文档。')
      await composer.press('Enter')
      await page.waitForTimeout(1500)
      await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:110000})
      await shot('native-blank')
      const generated=await editor.innerText()
      console.log('generated',generated.slice(0,230))
      assert.match(generated,/例会通知/)
      assert.match(generated,/三楼/)
    }else{
    await editor.click()
    await page.keyboard.press('Control+Home')
    for(let i=0;i<2;i++)await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.type('45')
    await page.keyboard.press('Control+End')
    await page.keyboard.type('-OK')
    await page.keyboard.press('Control+Home')
    for(let i=0;i<4;i++)await page.keyboard.press('Shift+ArrowRight')
    const track=frame.locator('.ai-track-btn')
    if(await track.getAttribute('aria-pressed')!=='true')await track.click()
    await composer.fill('请直接修改文档。将选中的付款期限中的“天”改成“个自然日”，数字必须保留当前文档中的数字。不要修改其他内容。请调用编辑工具执行。')
    await composer.press('Enter')
    await page.waitForTimeout(900)
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:110000})
    await shot('native-live')
    console.log('result', (await frame.locator('.ai-dock').innerText()).slice(-430).replace(/sk-[\w-]+/g,'hidden'))
    const text=await editor.innerText()
    console.log('document',text)
    assert.match(text,/45 个自然日/)
    assert.match(text,/KW-001-OK/)
    assert.ok(await editor.locator('.doc-ins').count())
    await click('保存')
    await page.waitForTimeout(850)
    console.log('saved?', (await page.locator('.zx-office').innerText()).slice(0,160))
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await click('新建')
    await page.waitForTimeout(500)
    assert.equal(await frame.locator('.ai-msg-user').count(),0)
    await click('文档首页')
    await recent.click()
    await editor.locator('.doc-ins').first().waitFor()
    console.log('reopened', (await editor.innerText()).slice(0,120))
    await frame.locator('.ai-dock').getByText(/数字必须保留/).first().waitFor()
    console.log('PASS history reload')
    }
  }
  console.log('PASS native',live)
  }
} finally {
  await app?.close()
  await wordFixture?.close()
  service.close()
  await modelHost?.close()
  await rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:400})
}
