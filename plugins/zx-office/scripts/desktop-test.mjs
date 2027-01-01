import {desktopFile,desktopPath} from "./dev-paths.mjs"
import {wordSample, requireKw} from './dev-paths.mjs'
import {createFile,goHome,fileAction} from './office-actions.mjs'
/** Isolated Windows acceptance of the versioned installer, using only a synthetic contract. */
import { execFileSync, spawn } from 'node:child_process'
import { createServer as createHttpServer } from 'node:http'
import { randomUUID, createHash } from 'node:crypto'
import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'
import { glob, copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { version } from './version.mjs'
import { nativePicker } from './native-picker.mjs'
import {savedAmount} from './sheets-cache-test.mjs'
const { captureOfficeBuild }=await import(desktopFile('apps/desktop/scripts/pilot-cleanup.ts').href)
const { acceptTestInstaller }=await import(desktopFile('apps/desktop/scripts/installer-retention.ts').href)

const root = desktopPath
const {chromium} = requireKw('playwright')
// The main window has no URL until admission. Attach only to the welcome
// target first, so Playwright does not wait forever for the empty window.
async function enterLocalPreview(address){
  const socket=new WebSocket(address)
  const signal=AbortSignal.timeout(15000)
  let id=0
  async function call(method,params){
    socket.send(JSON.stringify({id:++id,method,params}))
    while(true){
      const [message]=await once(socket,'message',{signal})
      const response=JSON.parse(message.data)
      if(response.id!==id)continue
      assert.ok(!response.error&&!response.result.exceptionDetails,method)
      return response.result
    }
  }
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value
  try{
    await once(socket,'open',{signal})
    while(!await evaluate("!!document.querySelector('#key-input')"))await wait(100)
    assert.equal(await evaluate("window.dshWelcome.previewSkip"),true)
    assert.ok(await evaluate("document.querySelector('#key-input').value===''&&document.querySelector('#save-key').disabled"))
    const capture=async name=>{
      if(name.startsWith('dark')){
        assert.ok(await evaluate(`(()=>{
          const style=getComputedStyle(document.querySelector('#root'))
          const nativeTint=style.getPropertyValue('--dsw-desktop-window-tint').trim()
          return !!nativeTint && style.getPropertyValue('--welcome-tint').trim()===nativeTint
        })()`),'Keep the native dark window tint')
      }else{
        assert.equal(await evaluate("getComputedStyle(document.querySelector('#root')).backgroundColor"),
          'rgb(244, 247, 251)',name+' must be opaque cool white')
      }
      const {data}=await call('Page.captureScreenshot',{format:'png'})
      await writeFile(resolve(import.meta.dirname,'../.evidence/welcome-local-'+name+'.png'),Buffer.from(data,'base64'))
    }
    const visibleCopy=()=>evaluate("document.querySelector('main').innerText")
    let entryCopy,formCopy
    for(const value of ['light','dark']){
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value}]})
      await wait(350)
      assert.ok(await evaluate("!!document.querySelector('#preview-skip')?.offsetWidth && !document.querySelector('#key-input').offsetWidth"))
      assert.match(await evaluate("document.querySelector('#api-key').innerText"),/添加员工Key|Add employee key/u)
      if(value==='light')entryCopy=await visibleCopy()
      else assert.equal(await visibleCopy(),entryCopy)
      await capture(value)
      await evaluate("document.querySelector('#api-key').click()")
      await wait(200)
      assert.ok(await evaluate("document.activeElement===document.querySelector('#key-input') && !!document.querySelector('#back-to-login').offsetWidth"))
      assert.match(await evaluate("document.querySelector('#skip-key').innerText"),/^(跳过|Skip)$/u)
      if(value==='light')formCopy=await visibleCopy()
      else assert.equal(await visibleCopy(),formCopy)
      const palette=await evaluate(`[
        document.body.hasAttribute('data-ds-dark-theme'),
        getComputedStyle(document.querySelector('#skip-key')).color,
        getComputedStyle(document.querySelector('#skip-key')).backgroundColor,
        getComputedStyle(document.querySelector('#save-key')).backgroundColor
      ]`)
      assert.deepEqual(palette,value==='dark'
        ?[true,'rgb(249, 250, 251)','rgb(67, 69, 74)','rgb(249, 250, 251)']
        :[false,'rgb(15, 17, 21)','rgb(255, 255, 255)','rgb(15, 17, 21)'])
      await capture(value+'-key')
      await evaluate("document.querySelector('#back-to-login').click()")
      await wait(150)
      assert.ok(await evaluate("!!document.querySelector('#preview-skip').offsetWidth && document.activeElement===document.querySelector('#api-key')"))
    }
    await evaluate("document.querySelector('#preview-skip').click()")
    console.log('PASS matching two-step welcome, Back, native palettes and dark preview Skip')
  }finally{socket.close()}
}
// Only inspect freshly created synthetic histories in this test's isolated profile.
function assertNoUsage(log, kind) {
  const key=log.match(/"(usage|tokenUsage|sessionUsage|inputTokens|outputTokens|promptTokens|completionTokens|totalTokens|input_tokens|output_tokens|prompt_tokens|completion_tokens|total_tokens)"\s*:/)?.[1]
  assert.equal(key,undefined,kind+' saved token accounting metadata')
  console.log('PASS no token accounting in saved history',kind)
}

async function verifyWordAccounting(profile) {
  const cwd=join(profile,'local-data')
  for await (const name of glob('**/session*.jsonl*',{cwd})) {
    if(!/(?:^|[/\\])session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(name))continue
    const raw=await readFile(join(cwd,name))
    const log=(name.endsWith('.zstd')?zstdDecompressSync(raw):raw).toString('utf8')
    if(!log.includes('交付验收细则'))continue
    assert.ok(log.includes('turn/end'),'Expected a completed Word session')
    assertNoUsage(log,'Word')
    return
  }
  assert.fail('Missing isolated Word session for accounting verification')
}

const integrated = process.argv.includes('--integrated')
const dir = await realpath(integrated && process.env.ZX_OFFICE_TEST_DIR ? process.env.ZX_OFFICE_TEST_DIR :
  integrated || process.argv.includes('--published') ? join(root,'dist/dce-super-harness') :
  join(root,'apps/desktop/.desktop-build/zx-office-'+version,'unsigned-artifacts'))
const installer = join(dir,'DCE SUPER HARNESS.exe')
const live = process.argv.includes('--live')
const skipKey = process.argv.includes('--skip-key')
assert.ok(!skipKey || !live, 'Local preview acceptance must not use a live model')
if (live) assert.ok(process.env.MIMO_API_KEY,'No MiMo credential')
async function digest() {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(installer)) hash.update(chunk)
  return hash.digest('hex')
}
const expected = await digest()
if (integrated) assert.equal(expected,process.env.ZX_OFFICE_TEST_SHA256?.toLowerCase(),'Check the integrated installer hash')
const cleanup = integrated || process.argv.includes('--published') ? undefined : await captureOfficeBuild(installer,version)
const socket = createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const {port} = socket.address()
await new Promise(resolve=>socket.close(resolve))
const endpoint = 'http://127.0.0.1:'+port
const profile = await mkdtemp(join(dir,'dce-preview-acceptance-office-'))
let runner, browser, page, exited, identityServer
let output = ''
try {
  if(process.argv.includes('--skills')){
    const {isolatedAcceptancePreviewRoot}=await import(desktopFile('apps/desktop/scripts/preview-pilot-data.ts').href)
    await isolatedAcceptancePreviewRoot(profile,installer)
    const folder=join(profile,'local-data/profile/skills/office-test-sample')
    await mkdir(folder,{recursive:true})
    await writeFile(join(folder,'SKILL.md'),'---\nname: office-test-sample\ndescription: 合成数据验收\n---\n核对单位和字段。')
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/KEY|TOKEN|SECRET|PASSWORD|^DSH_|^NODE_OPTIONS$|^ELECTRON_RUN_AS_NODE$/i.test(key)))
  if (live) env.MIMO_API_KEY = process.env.MIMO_API_KEY
  const handoff=process.argv.includes('--word-handoff')
  if(handoff||process.argv.includes('--word-review')||process.argv.includes('--word-evidence')||process.argv.includes('--word-draft')||process.argv.includes('--word-oss')&&live){
    assert.ok(integrated&&live,'Use the isolated candidate and approved model')
    env.ZX_WORD_EVIDENCE='1'
  }else delete env.ZX_WORD_EVIDENCE
  if(process.argv.includes('--office-authority')){
    assert.ok(integrated&&skipKey&&!live,'Use an isolated offline candidate for the authority probe')
    env.ZX_WORD_EVIDENCE='1'
  }
  const isolatedIdentity = integrated || process.argv.includes('--sessions') || process.argv.includes('--deck')
  const crossWorkbench = integrated && process.argv.includes('--workbenches')
  if (crossWorkbench) env.ZX_CODE_WORKBENCH_REPO ??= await realpath(join(root,'../zhixun-server'))
  if (skipKey) {
    // This profile has no credentials, identity server or model service.
    env.ZHIXUN_MARKET_URL='http://127.0.0.1:1'
  } else if (isolatedIdentity) {
    // Use a random, single-test identity in this disposable profile only.
    const fixture = randomUUID()
    identityServer = createHttpServer((req,res) => {
      if (req.url==='/v1/market/me' && req.headers.authorization==='Bearer '+fixture) {
        res.writeHead(200,{'content-type':'application/json'})
        res.end(JSON.stringify({id:'office-fixture',name:'办公测试'}))
      } else { res.writeHead(404); res.end() }
    }).listen(0,'127.0.0.1')
    await once(identityServer,'listening')
    env.ZHIXUN_MARKET_URL='http://127.0.0.1:'+identityServer.address().port
    env.DCE_LITELLM_API_KEY=fixture
  }
  runner = spawn(process.execPath,['--import','tsx','apps/desktop/scripts/preview-pilot.ts',
    '--installer',installer,'--preview-root',profile],{cwd:root,windowsHide:true,
    stdio:['ignore','pipe','pipe'],env:{...env,DSH_TELEMETRY_DISABLED:'1',DSH_PREVIEW_DEBUG_PORT:String(port)}})
  process.env.ZX_OFFICE_TEST_RUNNER=String(runner.pid)
  exited = once(runner,'close')
  runner.stdout.on('data',data=>{output += data})
  let previewBusy=false
  runner.stderr.on('data',data=>{if(String(data).includes('已有预览在运行'))previewBusy=true})
  for (let i=0;i<150;i++) {
    if (runner.exitCode !== null) throw Error(previewBusy?'已有预览在运行，请保存并退出后再验收。':'Preview launch failed, exit '+runner.exitCode)
    if (await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(800)}).then(r=>r.ok,()=>false)) break
    await wait(400)
  }
  assert.ok(output.toLowerCase().includes(expected))
  console.log('Installer SHA256',expected)
  let skipped=false
  if(integrated||skipKey||process.argv.includes('--deck')){
    for(let i=0;i<120;i++){
      const tabs=await fetch(endpoint+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json()).catch(()=>[])
      if(skipKey&&!skipped){
        const welcome=tabs.find(tab=>tab.type==='page'&&tab.url.includes('/welcome.html'))
        if(welcome){
          await enterLocalPreview(welcome.webSocketDebuggerUrl)
          skipped=true
        }
      }else if(tabs.some(tab=>tab.type==='page'&&tab.url.startsWith('dsh-app://app/'))) break
      if(runner.exitCode!==null) throw Error('Preview closed before the workspace was ready')
      await wait(500)
    }
  }
  browser = await chromium.connectOverCDP(endpoint,{timeout:60000})
  const engine = join(profile,'local-data/profile/zx-office/word-preview')
  const file = join(profile,'contract.docx')
  await mkdir(engine,{recursive:true})
  if(process.argv.includes('--turn'))await writeFile(join(engine,'app-settings.json'),JSON.stringify({authorName:'人工编辑'}))
  await copyFile(wordSample,file)
  const neutral=join(profile,'synthetic-minutes.docx')
  const minutesLive=process.argv.includes('--committee-live')
  if(minutesLive){
    assert.ok(live&&integrated)
    await copyFile(join(import.meta.dirname,'../src/skills/committee-minutes/assets/template.docx'),neutral)
  }
  await writeFile(join(engine,'recent.json'),JSON.stringify(minutesLive?[file,neutral]:[file]))
  for (let i=0;i<100&&!page;i++) {
    for (const p of browser.contexts().flatMap(c=>c.pages())) {
      const skip=p.locator('#preview-skip,#skip-key').first()
      if (!skipKey&&await skip.isVisible().catch(()=>false)) await skip.click().catch(()=>{})
      if (await p.locator('.dsh-wt_publishedDrawer,button[aria-label="文档工作台"],button[aria-label="Document workbench"]').count().catch(()=>0)) page=p
    }
    if (runner.exitCode!==null)throw Error('preview was closed before worktable mounted')
    if (!page) await wait(400)
  }
  assert.ok(page,'Missing worktable')
  if(skipKey){
    assert.ok(skipped,'Missing local preview entry')
    const state=await page.evaluate(async()=>({
      configured:(await window.dshDesktop.employeeKey.read()).configured,
      status:(await window.dshDesktop.employeeIdentity.status()).status
    }))
    assert.deepEqual(state,{configured:false,status:'signed-out'})
    console.log('PASS preview entered with blank key, no backend and no stored credential')
  }
  page.setDefaultTimeout(20000)
  let memoryCode,desktopCacheSource
  if(process.argv.includes('--memory')){
    assert.ok(live&&process.argv.includes('--sessions'))
    // A fresh welcome profile may not have initialized its automatic workspace yet.
    const workspace=page.getByRole('button',{name:/^(选择工作区|Choose workspace)$/i}).first()
    if(!await workspace.isVisible()){
      await page.getByRole('button',{name:/^(新建会话|New session)$/i}).first().click()
    }
    await workspace.filter({hasText:/默认工作区|default-workspace|Default workspace/i}).waitFor()
    const entryLabel=/^(智询记忆管理|Zhixun Memory)$/u
    const entry=page.getByRole('button',{name:entryLabel}).filter({visible:true}).first()
    if(await entry.isVisible())await entry.click()
    else {
      await page.getByRole('button',{name:/^(更多|More)$/i}).first().click()
      await page.getByRole('menuitem',{name:entryLabel}).click()
    }
    const canvas=page.getByTestId('mnemon-canvas')
    await page.getByTestId('zx-memory-status').locator('[data-state="done"]').first().waitFor({timeout:12000}).catch(async error=>{
      console.log('Memory page', await page.getByTestId('zx-memory-status').allTextContents(),
        (await page.locator('body').innerText()).split('\n').filter(line=>!line.includes('\\')).slice(0,34))
      throw error
    })
    await page.getByRole('tab',{name:/Personal memory|Runtime memory|个人记忆|运行时记忆/iu}).first().click()
    await canvas.getByRole('button',{name:/^(Add memory|添加记忆)$/iu}).click()
    memoryCode='ZX'+randomUUID().slice(0,8).toUpperCase()
    const content='我的个人写作代号为'+memoryCode+'。'
    await page.getByRole('textbox',{name:/Runtime memory content|运行时记忆内容/iu}).last().fill(content)
    await page.getByRole('button',{name:/(?:Save to|保存到)/iu}).last().click()
    await page.getByRole('menuitem',{name:/^(User profile|用户画像)$/iu}).last().click()
    await page.getByRole('button',{name:/^(Add|添加)$/iu}).last().click()
    await canvas.getByText(content,{exact:true}).waitFor()
    await page.getByRole('button',{name:/^(Back to chat|Back to session|返回对话|返回会话)$/iu}).first().click()
    console.log('PASS Mnemon Lite running and disposable personal preference saved')
  }
  const legacyDrawer=page.locator('.dsh-wt_publishedDrawer')
  const nativePanels=await legacyDrawer.count()===0
  if (integrated && !nativePanels) {
    const { verifyOfficeScenes } = await import('./office-scenes-test.mjs')
    await verifyOfficeScenes(page,resolve(import.meta.dirname,'../.evidence'))
  }
  const drawer=nativePanels ? page.getByRole('navigation',{name:/^(全局面板|Global panels)$/i}) : legacyDrawer
  const entry=drawer.getByRole('button',{name:/文档工作台|Document workbench/})
  const expandSidebar=page.getByRole('button',{name:/^(打开侧边栏|展开侧边栏|展开侧栏|Open sidebar|Expand sidebar)$/i}).first()
  const revealOffice=async()=>{
    if(await expandSidebar.isVisible())await expandSidebar.click()
    if(!nativePanels&&!await entry.isVisible())await legacyDrawer.getByRole('button',{name:/^(工作台|Worktable)$/}).click()
    await entry.waitFor()
  }
  if(nativePanels){
    assert.equal(await page.getByRole('group',{name:'办公场景'}).count(),0)
    assert.equal(await drawer.getByRole('button',{name:/^(自动化任务|插件 · 技能|个人工作台|代码知识工作台)$/}).count(),0)
  }
  const sidebarWidth=()=>page.locator('[style*="--dsh-windows-sidebar-width"]:not([data-animating])')
    .evaluate(frame=>parseFloat(getComputedStyle(frame).gridTemplateColumns))
  const expectCollapsed=async()=>{
    await expandSidebar.waitFor()
    assert.equal(await sidebarWidth(),0)
  }
  // Measure the first layout after selection, before a closing animation could
  // hide an initially visible workspace from the settled-width assertion.
  const enterWorkbench=async button=>{
    const frame=page.locator('[style*="--dsh-windows-sidebar-width"]')
    const firstWidth=await frame.evaluateHandle(el=>{
      const result={width:null}
      const observer=new MutationObserver(()=>{
        if(!el.hasAttribute('data-sidebar-collapsed'))return
        observer.disconnect()
        result.width=parseFloat(getComputedStyle(el).gridTemplateColumns)
      })
      observer.observe(el,{attributes:true,attributeFilter:['data-sidebar-collapsed']})
      return {result,observer}
    })
    try{
      await button.click()
      await expectCollapsed()
      assert.equal(await firstWidth.evaluate(({result})=>result.width),0)
    }finally{
      await firstWidth.evaluate(({observer})=>observer.disconnect())
      await firstWidth.dispose()
    }
  }
  await revealOffice()
  const icon=nativePanels ? entry.locator('svg').locator('..') : entry.locator('.dsh-wt_publishedIcon')
  const captureIcon=async (label,locator)=>{
    await icon.locator('svg').waitFor()
    assert.equal(await icon.locator('img').count(),0)
    const dimensions=await icon.evaluate(el=>{
      const svg=el.querySelector('svg')
      const outer=el.getBoundingClientRect()
      const inner=svg.getBoundingClientRect()
      return {width:inner.width,height:inner.height,fits:inner.width<=outer.width&&inner.height<=outer.height,
        lines:svg.querySelectorAll('path[stroke]').length}
    })
    if(nativePanels){
      assert.ok(dimensions.fits&&dimensions.width===dimensions.height&&[16,18].includes(dimensions.width))
    }else assert.deepEqual(dimensions,{width:20,height:20,fits:true,lines:1})
    await locator.screenshot({path:join(import.meta.dirname,'../.evidence/drawer-'+version+'-'+label+'.png')})
  }
  await entry.waitFor()
  if (crossWorkbench && nativePanels) {
    const original=await sidebarWidth()
    for(const [name,selector] of [['数图工作台','.vw-gallery-sidebar'],['人力工作台','.zx-hr']]){
      const button=drawer.getByRole('button',{name,exact:true})
      assert.equal(await button.count(),1)
      await enterWorkbench(button)
      await page.locator(selector).first().waitFor()
      await revealOffice()
      assert.equal(await sidebarWidth(),original)
    }
    await page.getByRole('button',{name:'返回主会话',exact:true}).click()
    await entry.waitFor()
    assert.equal(await sidebarWidth(),original)
    console.log('PASS native document, visual and HR navigation, collapse and return')
  } else if (crossWorkbench) {
    for(const name of ['个人工作台','数图工作台','代码知识工作台','文档工作台']){
      const button=drawer.getByRole('button',{name:new RegExp(name)})
      await button.first().waitFor()
      assert.equal(await button.count(),1)
    }
    const original=await sidebarWidth()
    assert.ok(original>0)
    const personal=drawer.getByRole('button',{name:/个人工作台/})
    await enterWorkbench(personal)
    await page.locator('.dsh-wt_publishedPage').waitFor()
    await page.locator('.dsh-wt_publishedBack').click()
    await entry.waitFor()
    assert.equal(await sidebarWidth(),original)
    await enterWorkbench(drawer.getByRole('button',{name:/数图工作台/}))
    await page.locator('.vw-gallery-sidebar').waitFor()
    await expandSidebar.click()
    await personal.waitFor()
    assert.equal(await sidebarWidth(),original)
    await enterWorkbench(personal)
    await page.locator('.dsh-wt_publishedPage').waitFor()
    await page.locator('.dsh-wt_publishedBack').click()
    await entry.waitFor()
    assert.equal(await sidebarWidth(),original)
    console.log('PASS personal and visual workbenches, manual reveal, switch, re-entry and exit')
    await enterWorkbench(drawer.getByRole('button',{name:/代码知识工作台/}))
    await page.locator('.ck-app').waitFor()
    if(process.argv.includes('--models')||process.argv.some(arg=>arg.startsWith('--word-'))){
      // These probes exercise panel navigation without waiting for the code index.
      await page.locator('.ck-app').getByRole('heading',{name:'代码知识工作台'}).waitFor()
    }else{
      await page.getByRole('button',{name:'员工配置怎么回退？'}).waitFor({timeout:35000})
    }
    await expectCollapsed()
    await page.getByRole('button',{name:'返回智询会话'}).first().click()
    await page.locator('.ck-app').waitFor({state:'hidden'})
    if (!await entry.isVisible()) await drawer.getByRole('button',{name:/^(工作台|Worktable)$/}).click()
    await entry.waitFor()
    console.log('PASS visual, code and document workbenches registered once, code opened and returned')
  }
  if(process.argv.includes('--drawer')){
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(450)
      await captureIcon(colorScheme,drawer)
    }
    await page.emulateMedia({colorScheme:'light'})
    const toggle=page.getByRole('button',{name:/^(收起侧边栏|收起侧栏|Collapse sidebar)$/i}).first()
    await toggle.click()
    await page.waitForTimeout(550)
    if(await entry.isVisible()){
      await captureIcon('rail',entry)
      console.log('PASS collapsed document icon')
    }else console.log('Sidebar hidden by desktop shell')
    await expandSidebar.click()
    await page.waitForTimeout(550)
    await entry.waitFor()

    console.log('PASS expanded document icon, light and dark')
  }
  assert.equal(await drawer.getByRole('button',{name:/Excel 工作台|Excel workbench|PPT 工作台|PPT workbench/}).count(),0)
  // Keep tokens, paths and prompt text out of the acceptance log.
  let externalRequests=0
  page.on('request',request=>{
    const target=new URL(request.url())
    if(!['http:','https:'].includes(target.protocol)||['127.0.0.1','localhost','[::1]'].includes(target.hostname))return
    if(!request.serviceWorker()&&request.frame().url().startsWith('http://127.0.0.1:'))externalRequests++
  })
  const select=async product=>{
    if(!await page.locator('.zx-office').isVisible()){
      await revealOffice()
      await enterWorkbench(entry)
      await page.locator('.zx-office').waitFor()
    }
    if(await page.locator('.zx-status').isVisible())await goHome(page)
    // The embedded editor allows 35 seconds for a cold start.
    await page.locator('.zx-create:enabled').waitFor({timeout:45000})
    if(process.argv.includes('--word-minutes-scope')||process.argv.includes('--word-fonts')){
      assert.deepEqual(await page.locator('.zx-warning:visible').allInnerTexts(),[])
    }
    assert.equal(await page.locator('.zx-start aside button').filter({hasText:'AI 问答'}).count(),0)
    assert.equal(await page.locator('.zx-products,.zx-office>header').count(),0)
    if(product==='Word')return
    const kind=product==='PPT'?'slides':'sheets'
    const tabs=page.locator('.zx-actions nav')
    if(kind==='sheets'&&process.argv.includes('--homes')&&!process.argv.includes('--slides')){
      await tabs.getByText('表格',{exact:true}).click()
      const home=page.locator('.sh-home')
      await home.locator('.zx-create:enabled').waitFor()
      const resume=home.locator('.wh-resume')
      if(await resume.count())await resume.click()
      else await home.getByRole('button',{name:'空白工作簿',exact:true}).click()
    }else{
      await tabs.getByText('办公首页',{exact:true}).click()
      const resume=page.locator('.zx-resume[data-kind='+kind+']')
      if(await resume.count())await resume.first().click()
      else await createFile(page,kind)
    }
    await page.locator('.zx-'+kind+' footer').waitFor({timeout:35000})
  }
  const checkCounters=async(frame,kind)=>{
    await frame.locator('.ai-panel-title').first().waitFor({state:'attached'})
    assert.equal(await frame.locator('.ai-usage-chip,.ai-message-usage').count(),0)
    assert.doesNotMatch(await frame.locator('body').innerText(),/↑\s*\d+\s*[kM]?\s*↓\s*\d+/)
    console.log('PASS no reply or session usage indicators',kind)
  }
  const verifyLayout=async frame=>{
    if(!process.argv.includes('--ribbon'))return
    const toggle=frame.getByRole('button',{name:'工具栏显示方式'})
    const band=frame.locator('[data-ribbon-body]').first()
    for(const [name,mode] of [['紧凑工具栏','compact'],['折叠工具栏','collapsed'],['标准工具栏','full']]){
      await toggle.click()
      await frame.getByRole('menuitemradio',{name,exact:true}).click()
      await band.waitFor({state:mode==='collapsed'?'hidden':'visible'})
      await frame.locator('.ribbon-compact').waitFor({state:mode==='compact'?'visible':'detached'})
    }
    console.log('PASS three ribbon modes',await page.locator('.zx-office').getAttribute('class'))
  }
  if(process.argv.includes('--homes')){
    const originalWidth=await sidebarWidth()
    assert.ok(originalWidth>0)
    await select('Word')
    await expectCollapsed()
    await page.getByRole('button',{name:'返回智询',exact:true}).click()
    await entry.waitFor()
    assert.equal(await sidebarWidth(),originalWidth)
    await select('Word')
    await expectCollapsed()
    const nav=page.locator('.zx-actions nav')
    const tab=name=>nav.getByRole('button',{name,exact:true})
    const active=name=>nav.locator('[aria-current=page]').filter({hasText:name}).waitFor()
    const manage=drawer.getByRole('button',{name:'管理工作台'})
    const dialog=drawer.getByRole('dialog',{name:'管理工作台'})
    const first=dialog.locator('.dsh-wt_itemName').first()
    const finish=()=>dialog.getByRole('button',{name:'完成'}).last().click()
    const capture=label=>page.screenshot({path:join(import.meta.dirname,'../.evidence/workbench-'+version+'-'+label+'.png')})
    for(const [i,name] of ['办公首页','表格','演示','文字'].entries()){
      await page.emulateMedia({colorScheme:i%2?'dark':'light'})
      await tab(name).click()
      await active(name)
      assert.deepEqual(await nav.locator('button').allTextContents(),['办公首页','文字','表格','演示'])
      if(name==='表格'){
        assert.equal(await page.locator('.zx-brand-row .zx-doc-icon.sheets').count(),1)
        assert.match(await page.locator('.zx-brand-row strong').innerText(),/Excel 工作台$/)
      }
      if(name==='办公首页'||name==='文字'||name==='表格'){
        assert.equal(await page.locator('.zx-start :is(.zx-composer,textarea,[aria-label="成果类型"],[contenteditable=true])').count(),0)
        if(name==='办公首页')assert.equal(await page.locator('.zx-cards button').count(),3)
        console.log('PASS no composer on',name)
      }
      await page.waitForTimeout(300)
      await capture(i)
    }
    assert.equal(await page.getByTitle('固定到工作台抽屉',{exact:true}).count(),0)
    await expandSidebar.click()
    if(nativePanels){
      await entry.waitFor()
      assert.equal(await entry.count(),1)
      assert.equal(await manage.count(),0)
      assert.equal(await dialog.count(),0)
      assert.equal(await entry.getAttribute('aria-current'),'page')
      await active('文字')
    }else{
      await manage.click()
      const names=dialog.locator('.dsh-wt_itemName')
      assert.equal((await names.allTextContents()).filter(text=>text==='文档工作台').length,1)
      assert.doesNotMatch(await dialog.innerText(),/＋|模板中心|文字|表格|演示/)
      if(await first.innerText()!=='文档工作台')await dialog.getByTitle('置顶文档工作台').click()
      await dialog.getByTitle('下移文档工作台').click()
      assert.notEqual(await first.innerText(),'文档工作台')
      await dialog.getByTitle('置顶文档工作台').click()
      assert.equal(await first.innerText(),'文档工作台')
      await capture('order')
      await finish()
      await entry.click()
      await active('办公首页')
      await manage.click()
      await dialog.getByRole('button',{name:'恢复默认'}).click()
      await finish()
    }
    await page.getByRole('button',{name:'返回智询',exact:true}).click()
    await entry.waitFor()
    assert.equal(await sidebarWidth(),originalWidth)
    console.log('PASS single document workbench entry, four home tabs, navigation and return')
  }
  if(process.argv.includes('--office-authority')){
    await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
    await select('Word')
    const {verifyAuthority}=await import('../tests/office-authority-ui.mjs')
    await verifyAuthority(page)
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--word-fallback')){
    assert.ok(skipKey&&!live&&!handoff)
    await select('Word')
    const {verifyFallback}=await import('./word-handoff-test.mjs')
    await verifyFallback(page)
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--word-review')){
    const {verifyWordReview}=await import('./word-review-test.mjs')
    await select('Word')
    await verifyWordReview(page)
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--word-evidence')||process.argv.includes('--word-draft')){
    const {verifyWordEvidence}=await import('./word-evidence-test.mjs')
    await select('Word')
    await verifyWordEvidence({page,draft:process.argv.includes('--word-draft')})
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--word-oss')){
    assert.ok(integrated || (skipKey && process.argv.includes('--published')))
    const {verifyWord}=await import('../tests/word/evaluator/desktop.mjs')
    await select('Word')
    await verifyWord({page,live,installerHash:expected,nativePicker})
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--ppt-actions')){
    assert.ok(integrated&&live,'Use an isolated preview and the approved model')
    await select('PPT')
    const {verifySlideActions}=await import('./slides-actions-test.mjs')
    await verifySlideActions(page,resolve(import.meta.dirname,'../.evidence'))
    await checkCounters(page.frameLocator('.zx-slides-frame'),'PPT')
    await verifyLayout(page.frameLocator('.zx-slides-frame'))
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--office-transfer')){
    assert.ok(integrated&&live,'Use an isolated preview and the approved model')
    if(await page.locator('.zx-start').isVisible())await page.getByRole('button',{name:'返回智询',exact:true}).click()
    const marker='ZX-COPY-'+randomUUID().slice(0,8)
    const input=page.locator('[data-composer-input][contenteditable=true]:visible').first()
    const work=await realpath(join(profile,'local-data/workspaces/DCE-SUPER-HARNESS/default-workspace'))
    assert.ok(work.startsWith(profile+sep))
    const sample=pattern=>{
      const filename=process.argv.find(arg=>pattern.test(arg))
      assert.ok(filename,'Provide the verified native workbook and presentation sample names')
      return resolve(import.meta.dirname,'../.evidence',filename)
    }
    const sources=[file,sample(/^orders-[0-9]+\.xlsx$/),sample(/^slides-[0-9]+\.pptx$/)]
    const paths=['docx','xlsx','pptx'].map(ext=>join(work,marker+'.'+ext))
    for(const [i,path] of paths.entries())await copyFile(sources[i],path)
    await input.fill('仅调用一次 present 工具，将当前工作区已有的这三个测试样本作为文件成果卡片交付给我：'+marker+'.docx、'+marker+'.xlsx、'+marker+'.pptx。不执行脚本、不修改文件、不查看内容。')
    await page.getByRole('button',{name:/^(发送消息|发送|Send(?: message)?)(?:\s|$)/iu}).first().click()
    for(const [name,kind] of [['Excel','sheets'],['PPT','slides'],['Word','docs-editor']]){
      const action=page.locator('[data-presented-files-row]').getByRole('button',{name:'用 '+name+' 打开',exact:true})
      await action.click({timeout:180000})
      const status=page.locator('.zx-'+kind+' footer')
      await status.filter({hasText:'工作副本'}).waitFor({timeout:30000})
      await expectCollapsed()
      assert.ok((await status.innerText()).includes(marker))
      if(name==='Word'){
        await page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first().getByText(/KW-001/).first().waitFor()
      }
      console.log('PASS presented sample to native editor working copy',name)
      await goHome(page)
      await page.getByRole('button',{name:'返回智询',exact:true}).click()
    }
    for(const [i,path] of paths.entries())assert.deepEqual(await readFile(path),await readFile(sources[i]))
    console.log('PASS original files unchanged')
    assert.equal(await digest(),expected)
  }else if(handoff||process.argv.includes('--markdown-transfer')){
    assert.ok(integrated&&live,'Use an isolated preview and the approved model')
    if(await page.locator('.zx-start').isVisible())await page.getByRole('button',{name:'返回智询',exact:true}).click()
    const marker='ZX-MD-'+randomUUID().slice(0,8)
    const input=page.locator('[data-composer-input][contenteditable=true]:visible').first()
    const pilot=handoff?await import('./word-handoff-test.mjs'):null
    const body=pilot?await pilot.task():'另起一段写“测试标记 '+marker+'”。'
    await input.fill('只在当前工作区新建一个 UTF-8 文件 '+marker+'.md，用 Markdown 一级标题写“经营会议纪要”。'+body+'调用 present 工具交付这一个文件。不要访问其他文件，不要联网。')
    await page.getByRole('button',{name:/^(发送消息|发送|Send(?: message)?)(?:\s|$)/iu}).first().click()
    const card=page.locator('[data-presented-files-row]').filter({hasText:marker})
    await card.waitFor({timeout:90000})
    await card.getByRole('button',{name:'转为 Word 草稿',exact:true}).click()
    const draft=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
    await draft.getByText('经营会议纪要').first().waitFor()
    if(!pilot)await draft.getByText(marker,{exact:false}).first().waitFor()
    await expectCollapsed()
    await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
    if(pilot)await pilot.verify({page,select,profile,marker})
    else console.log('PASS generated Markdown card to unsaved Word, heading and unique marker retained')
    assert.equal(await digest(),expected)
  }else if(process.argv.includes('--deck')){
    assert.ok(live,'The blank-deck acceptance requires an authorized real model')
    await select('PPT')
    if(process.argv.includes('--skills')){
      const {verifyOfficeSkills}=await import('./office-skills-test.mjs')
      await verifyOfficeSkills({page,out:resolve(import.meta.dirname,'../.evidence'),kind:'slides',shared:true,attach:true})
    }
    const {verifyCompleteDeck}=await import('./slides-deck-test.mjs')
    if(!process.argv.includes('--picker-only'))await verifyCompleteDeck({page,out:resolve(import.meta.dirname,'../.evidence')})
    await verifyLayout(page.frameLocator('.zx-slides-frame'))
    assert.equal(await digest(),expected,'Installer changed during the live run')
  }else{
  if(process.argv.includes('--slides')){
    await select('PPT')
    const {verifySlides}=await import('./slides-test.mjs')
    await verifySlides({page,out:resolve(import.meta.dirname,'../.evidence'),engine,live})
    await checkCounters(page.frameLocator('.zx-slides-frame'),'PPT')
    await verifyLayout(page.frameLocator('.zx-slides-frame'))
    await goHome(page)
    const back=page.getByRole('button',{name:'返回智询',exact:true})
    await back.click()
    await page.locator('.zx-slides-frame').waitFor({state:'hidden'})
    await revealOffice()
    await select('PPT')
    await page.locator('.zx-slides .zx-book-title').filter({hasText:'3 / 3'}).waitFor()
    await goHome(page)
    await back.click()
    await revealOffice()
    console.log('PASS desktop PPT, retained deck and page on return')
  }
  if(process.argv.includes('--sheets')){
    await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
    const show=async()=>{
      await select('Excel')
      await page.locator('.zx-book-title').filter({hasText:/xlsx/i}).waitFor({timeout:35000})
    }
    await show()
    const sheet=page.frameLocator('.zx-sheets-frame')
    await verifyLayout(sheet)
    const grid=sheet.locator('#univer-container')
    const action=fileAction(page)
    assert.match(await sheet.locator('.ai-panel-title').innerText(),/智询/)
    await sheet.locator('.ai-starter').filter({hasText:'跟踪各部门材料报送情况'}).waitFor()
    assert.equal(await sheet.locator('.ai-starter').count(),5)
    await sheet.locator('.ai-chat-empty').screenshot({path:resolve(import.meta.dirname,'../.evidence/starters-desktop.png'),scale:'css'})
    const name='desktop-'+Date.now()+'.xlsx'
    const target=resolve(import.meta.dirname,'../.evidence',name)
    await grid.evaluate(()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      ws.getRange('A1:C2').setValues([['编号','数量','金额'],['ZX-DESK',4,'=B2*20']])
      ws.getRange('A2:B2').activate()
    })
    await page.locator('.zx-book-title').getByText('A2:B2').waitFor()
    await page.locator('.zx-book-title').getByText('未保存').waitFor()
    if(process.argv.includes('--slides')){
      await select('PPT')
      await page.locator('.zx-slides .zx-book-title').filter({hasText:'3 / 3'}).waitFor()
      await select('Word')
      await page.locator('.zx-resume[data-kind=sheets]').filter({hasText:'未保存'}).waitFor()
      await page.locator('.zx-start').waitFor()
      await select('Excel')
      await page.locator('.zx-book-title').getByText('未保存').waitFor()
      await page.locator('.zx-book-title').getByText('A2:B2').waitFor()
      assert.equal(await page.locator('iframe.zx-office-frame:visible').count(),1)
      console.log('PASS Excel to PPT to Word and back retained pending changes, selection and slide')
    }
    await goHome(page)
    await action('返回智询')
    await page.locator('.zx-sheets-frame').waitFor({state:'hidden'})
    await show()
    await page.locator('.zx-book-title').getByText('未保存').waitFor()
    await Promise.all([action('另存为'),nativePicker(target)])
    const saved=page.locator('.zx-book-title').filter({hasText:name})
    await saved.waitFor()
    assert.deepEqual(await savedAmount(target),{formula:'B2*20',cached:'80'})
    await action('新建')
    await saved.waitFor({state:'hidden'})
    await goHome(page)
    if(process.argv.includes('--homes')){
      const tabs=page.locator('.zx-actions nav')
      await tabs.getByText('表格',{exact:true}).click()
      const home=page.locator('.sh-home')
      await home.getByRole('button',{name:'最近文件',exact:true}).click()
      await home.getByRole('searchbox').fill(name)
      await home.getByRole('button',{name:'收藏 '+name,exact:true}).click()
      await home.getByRole('button',{name:'我的收藏',exact:true}).click()
      await home.locator('.zx-file').filter({hasText:name}).click()
      await saved.waitFor()
      const input=sheet.locator('.ai-composer textarea:visible').first()
      await sheet.getByRole('button',{name:'清理重复和缺失数据',exact:true}).click()
      assert.match(await input.inputValue(),/重复.*缺失/)
      await goHome(page)
      await home.locator('.wh-resume').filter({hasText:name}).click()
      assert.match(await input.inputValue(),/重复.*缺失/)
      await input.fill('')
      await goHome(page)
      await tabs.getByText('办公首页',{exact:true}).click()
      console.log('PASS Excel file search, favorites and resume with unsent draft')
    }
    const mixed=page.locator('.zx-start .zx-docs .zx-file')
    await mixed.filter({hasText:name}).waitFor()
    assert.equal(await mixed.first().getAttribute('data-kind'),'sheets')
    if(process.argv.includes('--slides')){
      await mixed.filter({hasText:/slides-.*pptx/}).waitFor()
      assert.deepEqual(await mixed.evaluateAll(els=>els.slice(0,3).map(el=>el.dataset.kind)),['sheets','slides','docs'])
      const area=await page.locator('.zx-start').boundingBox()
      await page.screenshot({path:resolve(import.meta.dirname,'../.evidence/desktop-home-'+version+'.png'),
        clip:{x:area.x,y:area.y,width:Math.min(1280,area.width),height:Math.min(520,area.height)},scale:'css'})
      console.log('PASS mixed XLSX, PPTX and DOCX in one recent list')
    }
    await mixed.filter({hasText:name}).click()
    await saved.waitFor()
    await action('新建')
    await saved.waitFor({state:'hidden'})
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(target)])
    await saved.waitFor()
    await grid.evaluate(async()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      for(let i=0;i<60;i++){
        if(ws.getRange('A2').getValue()==='ZX-DESK'&&ws.getRange('C2').getFormula()==='=B2*20'&&Number(ws.getRange('C2').getValue())===80)return
        await new Promise(resolve=>setTimeout(resolve,150))
      }
      throw Error('Desktop workbook did not recalculate')
    })
    if(live){
      await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A2:B2').activate()&&true)
      await page.locator('.zx-book-title').getByText('A2:B2').waitFor()
      const composer=sheet.locator('.ai-composer textarea:visible').first()
      await composer.fill('只在当前选区内将编号 ZX-DESK 的数量改为数字 6，调用 propose_operations，仅修改 B2，保留金额公式。')
      await composer.press('Enter')
      const busy=page.locator('.zx-book-title').getByText('智询处理中')
      await busy.waitFor()
      await busy.waitFor({state:'hidden',timeout:160000})
      await checkCounters(sheet,'Excel')
      const read=()=>grid.evaluate(()=>{
        const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        return [ws.getRange('A2').getValue(),Number(ws.getRange('B2').getValue()),ws.getRange('C2').getFormula(),Number(ws.getRange('C2').getValue())]
      })
      for(let i=0;i<25&&(await read())[3]!==120;i++)await wait(200)
      assert.deepEqual(await read(),['ZX-DESK',6,'=B2*20',120])
      if(process.argv.includes('--review-edits')){
        const edits=sheet.locator('.zx-edit-details').last()
        await edits.locator('summary').click({timeout:5000})
        const row=edits.locator('li').filter({hasText:'B2'}).first()
        assert.equal(await row.locator('del').innerText(),'4')
        assert.equal(await row.locator('ins').innerText(),'6')
        await edits.screenshot({path:resolve(import.meta.dirname,'../.evidence/sheets-edit-details.png'),scale:'css'})
        await row.getByRole('button').click()
        assert.deepEqual(await grid.evaluate(()=>{
          const range=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveRange()
          return [range.getRow(),range.getColumn()]
        }),[1,1])
        console.log('PASS desktop Excel before/after and B2 navigation')
      }
      await action('保存')
      await page.locator('.zx-book-title').getByText('未保存').waitFor({state:'hidden'})
      assert.deepEqual(await savedAmount(target),{formula:'B2*20',cached:'120'})
      desktopCacheSource=target
      await action('新建')
      await saved.waitFor({state:'hidden'})
      await action('最近工作簿')
      await page.locator('.zx-books .zx-file').filter({hasText:name}).click()
      await saved.waitFor()
      await sheet.locator('.copilot').getByText(/仅修改 B2/).first().waitFor()
      for(let i=0;i<45&&(await read())[3]!==120;i++)await wait(200)
      assert.deepEqual(await read(),['ZX-DESK',6,'=B2*20',120])
      assert.equal(await sheet.locator('.ai-starter').count(),0)
      console.log('PASS installed Excel live edit, recalc 120, history and recent reopen')
      if(process.argv.includes('--chart-types')){
        const {verifyChartTypes}=await import('./sheets-chart-types.mjs')
        await action('新建')
        await saved.waitFor({state:'hidden'})
        await verifyChartTypes({page,frame:sheet,grid,title:page.locator('.zx-book-title'),
          out:resolve(import.meta.dirname,'../.evidence'),click:action})
      }
      if(process.argv.includes('--sources')){
        assert.ok(integrated&&live,'Use the authorized synthetic desktop fixture')
        const {verifySources}=await import('./sheets-sources-test.mjs')
        await action('新建')
        await saved.waitFor({state:'hidden'})
        await verifySources({page,frame:sheet,grid,title:page.locator('.zx-book-title'),
          out:resolve(import.meta.dirname,'../.evidence'),click:action,live})
      }
      if(process.argv.includes('--authority')){
        const {verifySheetAuthority}=await import('./sheets-authority-test.mjs')
        await action('新建')
        await saved.waitFor({state:'hidden'})
        await verifySheetAuthority({page,frame:sheet,grid,title:page.locator('.zx-book-title'),
          out:resolve(import.meta.dirname,'../.evidence'),click:action,live})
      }
      if(process.argv.includes('--starters')){
        const {verifyWeeklyPlan}=await import('./sheets-starters-test.mjs')
        await action('新建')
        await saved.waitFor({state:'hidden'})
        await verifyWeeklyPlan({page,frame:sheet,grid,out:resolve(import.meta.dirname,'../.evidence'),click:action})
      }
    }
    if(process.argv.includes('--analysis')){
      const {verifyAnalysis}=await import('./sheets-analysis.mjs')
      await action('新建')
      await saved.waitFor({state:'hidden'})
      await page.locator('.zx-sheets fieldset:not([disabled])').waitFor()
      await verifyAnalysis({page,frame:sheet,grid,title:page.locator('.zx-book-title'),click:action,
        out:resolve(import.meta.dirname,'../.evidence'),live})
      console.log('PASS installed multi-sheet analysis')
    }
    await goHome(page)
    await action('返回智询')
    await page.locator('.zx-sheets-frame').waitFor({state:'hidden'})
    if(process.argv.includes('--query-cache')){
      assert.ok(integrated&&live&&desktopCacheSource)
      const {verifyChatCache}=await import('./sheets-authority-test.mjs')
      await verifyChatCache(page,desktopCacheSource,profile)
    }
    await revealOffice()
    console.log('PASS desktop Excel, selection, return, native save as, open, formula 80',name)
  }
  await select('Word')
  // Returning from a pinned page can restore the Word gallery. The shared
  // recent-file checks below intentionally exercise the unified Office home.
  await page.locator('.zx-actions nav').getByText('办公首页',{exact:true}).click()
  const recent=page.locator('.zx-docs button').filter({hasText:'contract.docx'}).first()
  const waitForBundledBrand=async()=>{
    await page.locator('.zx-start .zx-brand').first().waitFor()
    await page.waitForFunction(()=>{
      const image=document.querySelector('.zx-start .zx-brand')
      return !!image&&image.complete&&image.naturalWidth>0&&image.getAttribute('src')?.startsWith('data:image/png;base64,')
    })
  }
  await waitForBundledBrand()
  await page.locator('.zx-start').screenshot({path:resolve(import.meta.dirname,'../.evidence/start-'+version+'.png')})
  if(process.argv.includes('--word-recovery')){
    const {verifyWordOpen}=await import('./word-open-test.mjs')
    await verifyWordOpen({page,file,engine,recent})
  } else await recent.click()
  const frame=page.frameLocator('iframe.zx-office-frame:not(.zx-sheets-frame):not(.zx-slides-frame)')
  const editor=frame.locator('.ProseMirror').first()
  await editor.getByText(/30 天内付款/).first().waitFor()
  const panel=frame.locator('.ai-dock')
  if(process.argv.includes('--drawer')){
    await expectCollapsed()
    await panel.first().waitFor()
    const bounds=await frame.owner().boundingBox()
    assert.ok(bounds && Math.abs(bounds.x)<2,'Word should start at the window edge')
    for(const colorScheme of ['dark','light']){
      await page.emulateMedia({colorScheme})
      await page.screenshot({path:resolve(import.meta.dirname,'../.evidence/office-sidebar-'+version+'-'+colorScheme+'.png'),
        clip:{x:0,y:0,width:600,height:330},scale:'css'})
    }
    console.log('PASS host sidebar hidden, Word assistant visible, editor left edge',bounds.x)
  }
  assert.equal(await panel.locator('.ai-msg-user').count(),0)
  console.log('PASS drawer, home, synthetic DOCX and empty Word panel')
  if (process.argv.includes('--ribbon')) {
    const cdp=await page.context().newCDPSession(page)
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride',{width:1024,height:800,deviceScaleFactor:1,mobile:false})
      const band=frame.locator('[data-ribbon-body]')
      const right=frame.locator('.ribbon-edge-end')
      const left=frame.locator('.ribbon-edge-start')
      await right.waitFor()
      // The fixed editor frame follows the host on the next ResizeObserver callback.
      await page.waitForFunction(()=>window.innerWidth===1024)
      await band.evaluate(el=>new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{observer.disconnect();reject(Error('Ribbon width after resize: '+el.clientWidth))},8000)
        const observer=new ResizeObserver(()=>{
          if(el.clientWidth>0&&el.clientWidth<=1024){
            clearTimeout(timer)
            observer.disconnect()
            resolve()
          }
        })
        observer.observe(el)
      }))
      const width=await band.evaluate(el=>el.clientWidth)
      assert.ok(width>0 && width<=1024)
      await expectCollapsed()
      await right.click()
      await left.waitFor()
      await page.waitForTimeout(650)
      assert.ok(await band.evaluate(el=>el.scrollLeft>1))
      await left.click()
      await left.waitFor({state:'hidden'})
      assert.ok(await band.evaluate(el=>el.scrollLeft<=1))
      const toggle=frame.locator('.zx-ribbon-toggle')
      assert.match(await right.evaluate(el=>getComputedStyle(el,'::before').backdropFilter),/blur/)
      await toggle.click()
      await frame.getByRole('menuitemradio',{name:'紧凑工具栏'}).click()
      await frame.locator('.ribbon-compact').waitFor()
      await toggle.click()
      await frame.getByRole('menuitemradio',{name:'折叠工具栏'}).click()
      await band.waitFor({state:'hidden'})
      await right.waitFor({state:'hidden'})
      assert.equal(await toggle.getAttribute('aria-expanded'),'false')
      await toggle.click()
      await frame.getByRole('menuitemradio',{name:'标准工具栏'}).click()
      await band.waitFor()
      await right.waitFor()
      assert.equal(await toggle.getAttribute('aria-expanded'),'false')
      console.log('PASS installed ribbon scroll in both directions, blur, compact, fold and expand',width)
    } finally {
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await cdp.detach()
    }
  }
  if(process.argv.includes('--models')){
    const {verifyDesktopModels}=await import('./model-test.mjs')
    await verifyDesktopModels({page,frame,live,select,recent,expandSidebar,profile,out:resolve(import.meta.dirname,'../.evidence')})
    assert.equal(await digest(),expected)
  }else if(minutesLive){
    await goHome(page)
    await page.locator('.zx-actions nav').getByText('办公首页',{exact:true}).click()
    await page.locator('.zx-docs button').filter({hasText:basename(neutral)}).first().click()
    const {verifyMinutesLive}=await import('./committee-test.mjs')
    await verifyMinutesLive({page,frame,editor,neutral,out:resolve(import.meta.dirname,'../.evidence')})
    assert.equal(await digest(),expected)
  } else if (process.argv.includes('--mindmap')) {
    const {verifyMindMap}=await import('./mind-map-test.mjs')
    await verifyMindMap({page,frame,editor,click:fileAction(page),file,recent,out:resolve(import.meta.dirname,'../.evidence')})
  } else if (process.argv.includes('--sessions')) {
    const {verifyWordSessions}=await import('./word-session-test.mjs')
    await verifyWordSessions({page,frame,editor,click:fileAction(page),recent,live,memoryCode,out:resolve(import.meta.dirname,'../.evidence')})
    if(process.argv.includes('--host-roundtrip')){
      const documentId=await editor.evaluate((_,file)=>window.desktop.zxHistory({op:'document',file}),file)
      assert.ok(documentId)
      const workspace=await page.evaluate(async doc=>{
        const invoke=async input=>{
          const response=await fetch('api/zx-office',{method:'POST',headers:{'content-type':'application/json'},
            body:JSON.stringify({...input,origin:location.origin}),signal:AbortSignal.timeout(35000)})
          const {value,error}=await response.json()
          if(!response.ok)throw Error(error)
          return value
        }
        const workspace=await invoke({op:'documentWorkspace'})
        const scope={workspace,doc,name:'contract.docx'}
        for(const text of ['查看付款条款','核对签约编号']){
          const job=await invoke({...scope,op:'start',text})
          await invoke({...scope,...job,op:'finish',text:'已记录'+text})
        }
        return workspace
      },documentId)
      const {DatabaseSync}=await import('node:sqlite')
      const db=new DatabaseSync(join(engine,'word-links.sqlite'),{readOnly:true})
      try {
        const rows=db.prepare('SELECT workspace FROM links WHERE doc=?').all(documentId)
        assert.deepEqual(rows.map(row=>row.workspace),[workspace,workspace])
      } finally {db.close()}
      const click=fileAction(page)
      const reopen=async label=>{
        await click('新建')
        await editor.getByText(/30 天内付款/).first().waitFor({state:'detached'})
        await click('文档首页')
        await recent.click()
        await editor.getByText(/30 天内付款/).first().waitFor()
        await frame.locator('.ai-msg-historic').filter({hasText:'已记录'+label}).first().waitFor()
      }
      await reopen('核对签约编号')
      const history=frame.getByRole('button',{name:'历史会话'})
      const list=frame.getByRole('dialog',{name:'本文历史'})
      await history.click()
      await list.waitFor()
      assert.equal(await list.locator('[data-session]').count(),2)
      assert.equal(await list.getByRole('button').count(),2)
      assert.equal(await list.getByText(/旧版记录|确认任务摘要|接续对话/).count(),0)
      for(const theme of ['dark','light']){
        await page.emulateMedia({colorScheme:theme})
        await frame.locator('.ai-dock').first().screenshot({path:resolve(import.meta.dirname,'../.evidence/auto-desktop-history-'+theme+'.png')})
      }
      await list.getByRole('button',{name:/查看付款条款/}).click()
      await frame.locator('.ai-msg-historic').filter({hasText:'已记录查看付款条款'}).first().waitFor()
      assert.ok(await editor.isVisible())
      await reopen('查看付款条款')
      await frame.locator('.ai-dock').first().screenshot({path:resolve(import.meta.dirname,'../.evidence/auto-desktop-switch.png')})
      console.log('PASS Word restored the last viewed conversation even without sending another message')
    }
  } else if (process.argv.includes('--offline')) {
    const {verifyOffline}=await import('./offline-test.mjs')
    await verifyOffline({page,frame,editor,file})
  } else if (process.argv.includes('--single')) {
    const {verifySingleDocument}=await import('./single-document-test.mjs')
    await verifySingleDocument({page,frame,editor,file,profile:engine,out:resolve(import.meta.dirname,'../.evidence')})
    assert.equal(await digest(),expected)
  } else if (process.argv.includes('--context-menu')) {
    const {verifyContextMenu}=await import('./context-menu-test.mjs')
    // A real blur dismisses menus. Keep the isolated test focused without
    // activating the window or taking focus away from the user's applications.
    const session=await page.context().newCDPSession(page)
    try {
      await session.send('Emulation.setFocusEmulationEnabled',{enabled:true})
      await verifyContextMenu({page,frame,editor,out:resolve(import.meta.dirname,'../.evidence')})
    } finally {
      await session.detach()
    }
    assert.equal(await digest(),expected)
  } else if (process.argv.includes('--turn')) {
    const {verifyTurn}=await import('./turn-test.mjs')
    const click=fileAction(page)
    await verifyTurn({page,frame,editor,composer:panel.locator('textarea:visible').first(),click,recent,
      out:resolve(import.meta.dirname,'../.evidence'),file,live})
    assert.equal(await digest(),expected)
  } else {
  if (live) {
    const composer=panel.locator('textarea:visible').first()
    await composer.fill('请调用 write_document 在原文末尾续写 500 字的交付验收细则，标题为“交付验收细则”，分六段，最后写“全部写完”。保留原文。')
    await composer.press('Enter')
    const busy=frame.locator('html[data-zx-writing]')
    await busy.waitFor({state:'attached'})
    const heading=editor.getByText(/交付验收细则/).first()
    const terminal=panel.getByText(/未收到有效正文|模型访问被拒绝|模型请求受限|等待正文超时|接收正文时连接中断|会话已失效|文档撰写失败/).first()
    await heading.or(terminal).first().waitFor({state:'attached',timeout:140000})
    if(!await heading.count())throw Error('Word 写作提前结束，未生成首个标题。'+(await terminal.innerText()).slice(0,90))
    await checkCounters(frame,'Word')
    if(process.argv.includes('--complete-writing')){
      await editor.focus()
      await page.keyboard.press('Control+Home')
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(2500)
      await busy.waitFor({state:'detached',timeout:180000})
      const text=await editor.innerText()
      assert.match(text,/全部写完/)
      assert.equal(text.split('交付验收细则').length,2)
      assert.doesNotMatch(await panel.innerText(),/正文或选区已变化|智询已停写|生成中断/)
      assert.equal(await panel.locator('.ai-partial-card,[role=alert]').count(),0)
      console.log('PASS live long writing completed after cursor movement without intervention')
      if(process.argv.includes('--selection')){
        const {verifyLiveSelection}=await import('./proof-test.mjs')
        await verifyLiveSelection({page,frame,editor,composer,busy})
      }
      await editor.focus()
      await page.keyboard.press('Control+Home')
      await page.keyboard.type('HUMAN-')
    }else{
      // The last paragraph can be outside the generated range. Edit the
      // requested title itself and check that a live draft was actually present.
      const title=editor.getByText(/交付验收细则/).first()
      await title.click()
      await page.keyboard.press('End')
      console.log('Word draft active before intervention',!!await busy.count(),
        'completion already visible',(await editor.innerText()).includes('全部写完'))
      assert.equal(await busy.count(),1,'The model finished before the test edit')
      assert.ok(!(await editor.innerText()).includes('全部写完'),'The full result arrived before the test edit')
      await page.keyboard.type('-HUMAN')
      await busy.waitFor({state:'detached'})
      console.log('Word intervention retained', (await editor.innerText()).includes('-HUMAN'))
      await panel.getByText(/智询已停写/).first().waitFor()
      assert.doesNotMatch(await editor.innerText(),/全部写完|<tool/i)
      console.log('PASS live in-draft edit stopped generation')
    }
  } else {
    await editor.focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.type('-HUMAN')
  }
  const click=fileAction(page)
  await page.getByText('未保存',{exact:true}).waitFor()
  assert.equal(await page.locator('.zx-office [aria-label="版本历史"]').count(),0)
  await click('保存')
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  await click('新建')
  await editor.getByText(/HUMAN/).first().waitFor({state:'detached'})
  assert.equal(await panel.locator('.ai-msg-user').count(),0)
  await click('文档首页')
  await waitForBundledBrand()
  // The Word editor reports its new-document path on its next 250ms status
  // tick. Do not open a recent file while the home still shows the saved one
  // as current, or the stale path makes the host treat it as already open.
  await page.waitForFunction(()=>{
    const files=[...document.querySelectorAll('.zx-docs button.zx-file')]
    return files.some(file=>file.innerText.includes('contract.docx'))&&!files.some(file=>file.innerText.includes('正在编辑'))
  })
  await recent.click()
  await editor.getByText(/HUMAN/).first().waitFor({state:'attached',timeout:60000})
  assert.match(await editor.innerText(),/KW-001/)
  if(live&&process.argv.includes('--complete-writing'))assert.match(await editor.innerText(),/全部写完/)
  else if (live) await panel.getByText(/智询已停写/).first().waitFor()
  if(process.argv.includes('--selection'))assert.match(await editor.innerText(),/交付地点：南京/)
  assert.equal(await page.locator('dialog.zx-history').count(),0)
  assert.equal(await digest(),expected)
  console.log('PASS saved and reopened, installer hash unchanged')
  if(process.argv.includes('--word-home')){
    await goHome(page)
    await page.locator('.zx-actions nav').getByText('文字',{exact:true}).click()
    const home=page.locator('.wh-home')
    await home.locator('.wh-resume').filter({hasText:'contract.docx'}).waitFor()
    assert.equal(await home.locator('textarea').count(),0)
    for(const colorScheme of ['dark','light']){
      await page.emulateMedia({colorScheme})
      await page.waitForTimeout(300)
      await home.screenshot({path:join(import.meta.dirname,'../.evidence/word-desktop-'+version+'-'+colorScheme+'.png')})
    }
    await home.getByRole('button',{name:'最近文件'}).click()
    await home.locator('.zx-file').filter({hasText:'contract.docx'}).click()
    await editor.getByText(/HUMAN/).first().waitFor()
    await goHome(page)
    // The optional local master must appear in both the quick actions and gallery.
    const expectedTemplates=['技术架构委员会会议纪要','技术管理委员-开源引入模板']
    if(await home.locator('.wh-quick').getByRole('button',{name:'证券公司人力资源季度报告',exact:true}).count())
      expectedTemplates.unshift('证券公司人力资源季度报告')
    assert.deepEqual(await home.locator('.wh-preview>span:last-child').allTextContents(),expectedTemplates)
    if(await home.locator('.wh-quick .wh-paper').first().isVisible()){
      assert.ok(await home.locator('.wh-quick .wh-paper').first().evaluate(p=>p.offsetHeight<=p.offsetWidth*1.45))
    }
    await home.locator('.wh-quick').getByRole('button',{name:'技术架构委员会会议纪要',exact:true}).click()
    await editor.getByText('【会议结论及意见】').waitFor()
    await panel.first().waitFor()
    await goHome(page)
    await home.locator('.wh-resume').filter({hasText:'未保存'}).click()
    await editor.getByText('【会议结论及意见】').waitFor()
    const target=resolve(import.meta.dirname,'../.evidence/meeting-'+randomUUID()+'.docx')
    await Promise.all([click('另存为'),nativePicker(target)])
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    await click('新建')
    await editor.getByText('【会议结论及意见】').waitFor({state:'detached'})
    await goHome(page)
    await home.getByRole('button',{name:'最近文件'}).click()
    await home.locator('.zx-file').filter({hasText:basename(target)}).click()
    await editor.getByText('【会议结论及意见】').waitFor()
    await editor.getByText('【注意保管】').first().waitFor()
    assert.ok((await readFile(target)).length>0)
    assert.equal(await digest(),expected)
    console.log('PASS Word home, both themes, history, quick template, unsaved resume, save as and reopen')
  }
  if(process.argv.includes('--committee')){
    await goHome(page)
    const {verifyMinutes}=await import('./committee-test.mjs')
    await verifyMinutes({page,out:join(import.meta.dirname,'../.evidence')})
    assert.equal(await digest(),expected)
  }
  if(process.argv.includes('--open-source-review')){
    await goHome(page)
    const {verifyOpenSourceReview}=await import('./open-source-review-test.mjs')
    await verifyOpenSourceReview({page,nativePicker,out:join(import.meta.dirname,'../.evidence')})
    assert.equal(await digest(),expected)
  }
  if (live) await verifyWordAccounting(profile)
  if (live && process.argv.includes('--slides') && process.argv.includes('--sheets')) {
    const projects=join(engine,'projects')
    const index=JSON.parse(await readFile(join(projects,'index.json'),'utf8'))
    const checks=[

      [/[/\\]desktop-\d+\.xlsx$/i,'ZX-DESK'],
      [/[/\\]slides-\d+\.pptx$/i,'交付复盘'],
    ]
    const ids=new Set()
    for(const [pattern,marker] of checks){
      const entries=Object.entries(index.chatIdByPath).filter(([path])=>pattern.test(path))
      assert.equal(entries.length,1,String(pattern))
      const [[path,id]]=entries
      assert.equal(index.fileMap[path],'default')
      ids.add(id)
      const log=await readFile(join(projects,'default/chats',id+'.jsonl'),'utf8')
      assertNoUsage(log,marker==='ZX-DESK'?'Excel':'PPT')
      const prompts=log.trim().split('\n').map(row=>JSON.parse(row)).filter(row=>row.role==='user')
      for(const [,text] of checks)
        assert.equal(prompts.some(row=>row.text.includes(text)),marker===text,String(pattern))
    }
    assert.equal(ids.size,2)
    assert.ok(!Object.keys(index.chatIdByPath).some(path=>/[/\\]contract\.docx$/i.test(path)))
    console.log('PASS Word uses the host, Excel and PPT retain their independent histories')
  }
  }
  }
  if(process.argv.includes('--reply-transfer')){
    assert.ok(live,'Conversation transfer requires the authorized synthetic chat')
    if(await page.locator('.zx-status').isVisible())await goHome(page)
    await page.getByRole('button',{name:'返回智询',exact:true}).click()
    const input=page.locator('[data-composer-input][contenteditable=true]:visible').first()
    const marker='ZX-TRANSFER-'+randomUUID().slice(0,8)
    await input.fill('只回复一行纯文本，不调用工具，不生成文件。内容为：测试会议纪要 '+marker)
    await page.getByRole('button',{name:/^(发送消息|发送|Send(?: message)?)(?:\s|$)/iu}).first().click()
    const transfer=page.getByRole('button',{name:'转入文档工作台',exact:true}).last()
    await transfer.waitFor({state:'attached',timeout:90000})
    await transfer.click()
    const text=page.getByLabel('待转入正文')
    assert.ok((await text.inputValue()).includes(marker))
    await text.fill('# 会议纪要\n\n'+marker)
    await page.getByRole('button',{name:'创建 Word 草稿',exact:true}).click()
    await page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first().getByText(marker).waitFor()
    await expectCollapsed()
    await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
    console.log('PASS chat reply, review and new unsaved Word draft')
  }
  assert.equal(externalRequests,0,'Editor frame attempted a non-loopback HTTP(S) request')
  console.log('PASS no non-loopback HTTP(S) requests from tested editor frames')
} finally {
  if (runner && runner.exitCode === null) {
    const pid=Number(/started with Electron PID (\d+)/.exec(output)?.[1])
    if (Number.isSafeInteger(pid)) {
      const guard = "$p=Get-CimInstance Win32_Process -Filter 'ProcessId="+pid+" AND ParentProcessId="+runner.pid+"'\n"+
        'if ($p -and $p.Name -eq "DCE SUPER HARNESS.exe" -and $p.ExecutablePath -like "*\\DCE-Preview-*\\DCE SUPER HARNESS.exe")'
      const close = command => execFileSync('powershell.exe',['-NoProfile','-Command',guard+' { '+command+' }'],{windowsHide:true})
      close('[void](Get-Process -Id '+pid+').CloseMainWindow()')
      for (let i=0;i<40 && runner.exitCode===null;i++) {
        const exit = page?.getByRole('button',{name:/^(直接退出|Exit)$/}).first()
        if (await exit?.isVisible().catch(()=>false)) await exit.click({timeout:1500}).catch(()=>{})
        await wait(200)
      }
      if (runner.exitCode===null) close('Stop-Process -Id '+pid)
    }
  }
  identityServer?.close()
  identityServer?.closeAllConnections()
  await browser?.close().catch(()=>{})
  if (exited) await exited
  assert.equal(dirname(await realpath(profile)),dir)
  await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:400})
}
if (cleanup) {
  assert.equal(await digest(),expected,'Office installer changed during acceptance')
  await cleanup()
}
if (!process.argv.includes('--published')) await acceptTestInstaller(root,installer,expected)
