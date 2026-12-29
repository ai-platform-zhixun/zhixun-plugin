// Run the compiled standalone plugin in the checkout's Electron, with isolated storage.
import { _electron as electron } from 'playwright-core'
import { build } from 'esbuild'
import { mkdtemp, writeFile, rm, mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { verifyWeKnora } from './weknora-desktop.mjs'
// Inspect the same local build as the avatar regression without adding photos to ordinary packages.
const facePreview = process.env.HR_LAYOUT === 'faces' ||
  (process.env.HR_FACE_PACKAGE && ['inspect','profile-height','leadership','layer-org','layer-person','rotation','scope-coverage','dimension-insights'].includes(process.env.HR_LAYOUT))
const monthly=process.argv.includes('--monthly')
if(monthly)process.env.ZHIXUN_HR_DATA_DIR=resolve('data/monthly')
const dist = facePreview ? resolve(process.env.HR_FACE_PACKAGE, 'dist') : resolve('dist')
const { apply, registerProfile } = await import(pathToFileURL(join(dist, 'index.js')).href)

const folder = await mkdtemp(join(tmpdir(), 'portrait-electron-'))
const rosterCheck=process.env.HR_LAYOUT==='roster-local'
const out = rosterCheck ? undefined : process.env.HR_EVIDENCE
const interactive=process.env.HR_LAYOUT==='inspect'
const smoke=interactive && process.argv.includes('--smoke')
let app, release, page, api, live
let privateRoster=false
if (process.env.HR_LAYOUT === 'engine' || process.env.HR_LAYOUT === 'tag-demo' || process.argv.includes('--demo') || (interactive && smoke)) process.env.ZHIXUN_HR_TAG_HOME = folder
try {
  if (out) await mkdir(out, { recursive: true })
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !/KEY|TOKEN|SECRET|PASSWORD|^DSH_|^NODE_OPTIONS$|^ELECTRON_RUN_AS_NODE$/i.test(k),
    ),
  )
  const file = join(folder, 'host.cjs')
  await writeFile(
    file,
    `
 const {app,BrowserWindow}=require('electron')
 app.disableHardwareAcceleration()
 app.setPath('userData',__dirname)
 let win
 app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,icon:${JSON.stringify(resolve('src/brand.png'))},title:${JSON.stringify(process.argv.includes('--demo')||process.argv.includes('--engine')||process.env.HR_LAYOUT==='tag-demo'?'智询 · 人力知识库':'智询 · 人力画像开发预览')},width:${interactive?1500:1720},height:${interactive?900:1080},useContentSize:true,webPreferences:{offscreen:${!interactive},backgroundThrottling:false}})
 win.setMenu(null)
 await win.loadFile(__dirname+'/surface.html')
 })
 `,
  )
  await writeFile(join(folder, 'surface.html'), '<style>body{margin:0;height:100vh}</style><body></body>')
  const { outputFiles } = await build({
    stdin: {
      contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import * as jsx from 'react/jsx-runtime'
 window.__ModuleLoader__={load({factory}){
 const ui=window.chatFixture||{React,jsx,createRoot}
 const plugin=factory(k=>({'react':ui.React,'react/jsx-runtime':ui.jsx})[k])
 plugin.apply({effect:f=>f(),get:()=>undefined,on:()=>()=>{},slots:{inject:(name,f)=>f(),register:(o,C)=>{
 if(o.name==='main'){
   window.openPortrait=()=>{const root=document.createElement('div');root.style.height='100%';document.body.append(root);ui.createRoot(root).render(ui.React.createElement(C,{renderFactorySlot:ui.renderFactorySlot}))}
   if(!window.deferEntry)window.openPortrait()
 }
 return ()=>{}
 }},layout:{selectPanel:()=>{}}})
 }}
 window.profileReads=[]
 window.fetch=async(url,opt)=>{
 window.profileReads.push(JSON.parse(opt.body).op||opt.body)
 if(url!=='api/zx-hr-profile/v1')throw Error('unknown request')
 if(opt.headers?.Accept==='application/x-ndjson'){
   const id=crypto.randomUUID()
   const stream=new ReadableStream({
     start(c){
      window[id]=c
      window.liveProfile(id,opt.body).catch(e=>c.error(e)).finally(()=>delete window[id])
      opt.signal?.addEventListener('abort',()=>{
        if (window[id]) c.error(new DOMException('Stopped','AbortError'))
        window.stopProfile(id)
      },{once:true})
     },
     cancel(){return window.stopProfile(id)}
   })
   return new Response(stream,{headers:{'content-type':opt.headers.Accept}})
 }
 const data=await window.readProfile(opt.body)
 if(JSON.parse(opt.body).path?.length===0)window.groupReady=data.status
 return new Response(data.text,{status:data.status})
 }
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const conversation = process.env.HR_LAYOUT === 'conversation'
  const compare = conversation && process.env.HR_LIVE === '1'
  if (compare) assert.ok(process.env.HR_CHAT_FIXTURE && out, 'Specify the native fixture and evidence folder')
  if (process.env.HR_LIVE === '1') {
    try { live = await (await import('./live-model.mjs')).liveHost(process.env.HR_CHECKOUT) }
    catch (error) {
      if (!interactive) throw error
      console.warn('Development model unavailable. Showing cached data only.')
    }
  }
  const host = {
    get: (k) =>
      k !== 'connection'
        ? live?.get(k)
        : {
            fetch: {
              register: (r) => {
                api = r
                return async () => {}
              },
            },
          },
    effect: (f) => {
      release = f()
    },
  }
  const trace = []
  if (compare) {
    const { syntheticScope } = await import('./conversation-live.mjs')
    registerProfile(host, true, syntheticScope)
  } else apply(host)
  app = await electron.launch({ executablePath: process.env.HR_ELECTRON, args: [file], env, timeout: 15000 })
  page = await app.firstWindow()
  page.on('pageerror', (e) => console.error(e.message.slice(0, 220)))
  await page.waitForLoadState()
  const demo = process.env.HR_LAYOUT === 'conversation-demo'
  if ((conversation || demo) && process.env.HR_CHAT_FIXTURE) {
    const fixture = await import(pathToFileURL(process.env.HR_CHAT_FIXTURE).href)
    await fixture.installChatFixture(page)
  }
  await page.exposeFunction('readProfile', async (body) => {
    if (conversation && !compare && JSON.parse(body).op === 'models') {
      const options = ['a','b'].map(model => ({provider:'test', model, group:'模拟目录',
        label:'测试 ' + model.toUpperCase(), primary:false}))
      return {text: JSON.stringify(options), status:200}
    }
    if (process.env.HR_LAYOUT === 'entry-wait' && JSON.parse(body).path?.length === 0)
      await new Promise(resolve => setTimeout(resolve, 2100))
    if (process.env.HR_LAYOUT === 'loading' && JSON.parse(body).op === 'directory')
      await new Promise((resolve) => setTimeout(resolve, 1400))
    const r = await api.fetch(
      new Request('http://localhost' + api.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
    )
    const text=await r.text()
    if(r.ok && !privateRoster && JSON.parse(body).path?.length===0) {
      const value=JSON.parse(text)
      privateRoster=value?.model==='2.0' && value.edition==='local'
    }
    return { text, status: r.status }
  })
  const streams = new Map()
  let rejectedOnce = false
  await page.exposeFunction('stopProfile', (id) => streams.get(id)?.abort())
  await page.exposeFunction('liveProfile', async (id, body) => {
    const c = new AbortController()
    streams.set(id, c)
    try {
      if (compare) {
        const task = JSON.parse(body)
        assert.equal(task.model, 'mimo-v2.6-flash')
        assert.equal(task.tab, 0)
        assert.equal(task.question, (await import('./conversation-live.mjs')).question)
      }
      if (conversation && !compare) {
        const emit = frame => page.evaluate(([id, frame]) => window[id]?.enqueue(new TextEncoder().encode(JSON.stringify(frame) + '\n')), [id, frame])
        const task = JSON.parse(body)
        assert.equal(task.provider, 'test')
        if (!rejectedOnce && task.question === '分析人员变化并给出建议') {
          rejectedOnce = true
          await emit({kind:'thinking',delta:'本轮模拟中断'})
          await emit({kind:'error',error:'incomplete'})
          return
        }
        await emit({kind:'thinking', delta:'先核对统计范围。'})
        await emit({kind:'thinking', delta:'再比较同口径的人数。'})
        for (const analysis of ['第一段', '第一段。第二段']) {
          await emit({ kind:'text', title:'流式回答', analysis, advice:'' })
          await new Promise(resolve => setTimeout(resolve, 1000))
          if (c.signal.aborted) return
        }
        await emit({kind:'usage',usage:{uncachedInputTokens:70,outputTokens:35,totalTokens:105,
          reasoningTokens:12,routes:[{provider:'test',model:'b'}]}})
        await emit({ kind:'done', result:{ title:'流式回答', analysis:'第一段。第二段。', advice:'', skills:[], terms:['人员'], sources:[], cards:[] } })
        return
      }
      const response = await api.fetch(
        new Request('http://localhost' + api.path, {
          method: 'POST',
          signal: c.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
          body,
        }),
      )
      assert.equal(response.status, 200)
      for await (const data of response.body) {
        if (c.signal.aborted) break
        if (compare) {
          const frame = JSON.parse(new TextDecoder().decode(data))
          trace.push({kind:frame.kind, attempts:frame.attempts, error:frame.error})
        }
        await page.evaluate(([id, bytes]) => window[id]?.enqueue(Uint8Array.from(bytes)), [id, [...data]])
      }
      if (!c.signal.aborted) await page.evaluate((id) => window[id]?.close(), id)
    } finally {
      streams.delete(id)
    }
  })
  const entryMode = ['entry-warm', 'entry-wait', 'entry-cold'].includes(process.env.HR_LAYOUT)
  if (entryMode) {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1366,768))
    await page.evaluate(() => { window.deferEntry = true })
  }
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.addScriptTag({ content: await readFile(join(dist, 'client.js'), 'utf8') })
  if (entryMode) {
    const start = performance.now()
    if (process.env.HR_LAYOUT === 'entry-warm') {
      await page.waitForFunction(() => window.groupReady, undefined, {timeout: 40000})
      assert.equal(await page.evaluate(() => window.groupReady), 200)
      assert.deepEqual(await page.evaluate(() => window.profileReads.map(x=>JSON.parse(x))), [{ path: [], tags: [] }])
      console.log('PASS group only before mount, preparation ms', Math.round(performance.now()-start))
    }
    await page.evaluate(() => window.openPortrait())
  }
  const desk = page.locator('.hr-container:visible')
  const btn = (name) => desk.getByRole('button', { name, exact: true })
  const click = async (name) => btn(name).click()
  const capture = async (label) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    )
    if (label !== '流式解读') await page.waitForTimeout(350)
    const area = await desk.isVisible() ? desk.locator('main') : page.locator('.hp-home:visible')
    assert.ok(await area.evaluate((e) => e.scrollWidth <= e.clientWidth + 2), label)
    if (out) {
      const payload = await app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
          .toPNG()
          .toString('base64'),
      )
      assert.ok(payload.length > 10000)
      await writeFile(join(out, label + '.png'), Buffer.from(payload, 'base64'))
    }
    console.log('PASS', label)
  }
  page.setDefaultTimeout(13000)
  const ask = async (q) => {
    const t = desk.locator('textarea')
    await t.fill(q)
    await t.press('Enter')
  }
  const shots = async (label) => {
    for (const theme of ['浅色', '深色']) {
      await page.evaluate((b) => document.body.toggleAttribute('data-ds-dark-theme', b), theme === '深色')
      await capture(label + '-' + theme)
    }
  }
  if (process.env.HR_LAYOUT) {
    await page.locator('.hp-start nav').waitFor()
    if (out && !compare && !['reading','ribbon','leadership','portrait-v2'].includes(process.env.HR_LAYOUT)) await page.screenshot({ path: join(out, '首页.png') })
  }
  if (process.env.HR_LAYOUT==='portrait-v2') await page.locator('.hp-unit').first().waitFor({timeout:30000})
  if (process.env.HR_LAYOUT==='talent') {
    await (await import('./check-talent.mjs')).checkTalent(page,out,app)
  } else if (process.env.HR_LAYOUT==='employee-review') {
    await (await import('./check-employee.mjs')).checkEmployee(page,out)
  } else if (process.env.HR_LAYOUT==='structure-review') {
    if(process.env.HR_VERIFY_STAFF==='1')await (await import('./check-staff.mjs')).checkStaff(page,out)
    else if(process.env.HR_VERIFY_PEERS==='1')await (await import('./check-peers.mjs')).checkPeers(page,out)
    else await (await import('./check-structure.mjs')).checkStructure(page,out)
  } else if (rosterCheck || (privateRoster && process.env.HR_LAYOUT==='portrait-v2')) {
    await (await import('./check-local-book.mjs')).checkLocalBook({page,app,out:process.env.HR_BOOK_EVIDENCE||out})
  } else if (process.env.HR_LAYOUT === 'portrait-v2') {
    await (await import('./portrait-v2-check.mjs')).checkV2({page,app,out})
  } else if (process.env.HR_LAYOUT === 'leadership') {
    await (await import('./leadership-check.mjs')).checkLeadership({page,desk,capture,app})
  } else if (compare) {
    await (await import('./conversation-live.mjs')).checkLive({page, desk, out, trace, live})
  } else if (demo) {
    await (await import('./conversation-demo.mjs')).checkDemo({page, desk})
  } else if (conversation) {
    await (await import('./conversation-check.mjs')).checkConversation({page, desk, out, app, native:!!process.env.HR_CHAT_FIXTURE})
  } else if(process.env.HR_LAYOUT === 'rotation'){
    await (await import('./rotation-check.mjs')).checkRotation({page,desk,app,capture})
  } else if(process.env.HR_LAYOUT === 'roster-sample'){
    await (await import('./roster-ui-check.mjs')).checkRosterSamples({page,desk,capture})
  } else if(process.env.HR_LAYOUT === 'scope-coverage'){
    await (await import('./scope-links-check.mjs')).checkScopeLinks({page,desk,app,capture,click,out})
  } else if(process.env.HR_LAYOUT === 'basis'){
    await (await import('./basis-check.mjs')).checkBasis({page,desk,capture,app})
  } else if(process.env.HR_LAYOUT === 'profile-height'){
    await (await import('./profile-height-check.mjs')).checkProfileHeight({page,desk,capture,app})
  } else if(process.env.HR_LAYOUT === 'executive'){
    await (await import('./executive-check.mjs')).checkExecutive({page,desk,capture,app})
  } else if(process.env.HR_LAYOUT === 'insight'){
    await (await import('./insight-check.mjs')).checkInsights({page,desk,capture,app})
  } else if (interactive && process.argv.includes('--engine')) {
    await page.getByRole('button', { name: '人力知识库' }).click()
    await page.locator('.dm .ga-tag').first().waitFor({timeout:15000})
    if (!await page.locator('.v2-directory').count()) assert.equal(await page.locator('.dm .ga-tag').count(),36)
    if (!smoke) {
      await app.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows()[0]; win.center(); win.show() })
      await page.waitForEvent('close', { timeout: 0 })
    }
    console.log('PASS interactive analysis preview')
  } else if(interactive){
    await page.locator('.hp-unit').first().waitFor({timeout:45000})
    if(monthly){
      await page.getByRole('button',{name:'组织画像',exact:true}).click()
      await page.locator('.pf-board .od-tree>div button,.oi-comparison .oi-child').first().waitFor({timeout:30000})
    } else if (process.argv.includes('--intelligent')) {
      const company=page.locator('.hp-tree button[aria-label=飞创公司]')
      if(await company.isVisible())await company.click()
      await page.getByRole('button',{name:'查看智能产品部画像',exact:true}).first().click()
      await page.locator('.v2-title h1').waitFor({timeout:30000})
    }
    if(process.argv.includes('--check-utilization-label')){
      await page.getByRole('button',{name:'组织画像',exact:true}).click()
      await desk.locator('.ix').waitFor({timeout:45000})
      await desk.locator('.rd-details').click()
      const item=desk.locator('.ix-summary li').filter({hasText:'集团折算工时饱和度为'})
      await item.waitFor()
      assert.match(await item.innerText(), /集团折算工时饱和度为 118\.5%/)
      await capture('集团饱和度文案')
    }
    if(!smoke){
      await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0];win.center();win.show()})
      await page.waitForEvent('close',{timeout:0})
    }
    console.log('PASS interactive preview')
  } else if (['layer-person','layer-org','reading-roles'].includes(process.env.HR_LAYOUT)) {
    await (await import('./layered-check.mjs')).layeredCheck({page,app,desk,capture,shots})
  } else if (process.env.HR_LAYOUT === 'dimension-insights') {
    await (await import('./dimension-insight-check.mjs')).checkDimensionInsights({page,app,desk,capture})
  } else if (process.env.HR_LAYOUT === 'density') {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1920, 900))
    const heading = await page.locator('.vw-welcome-intro h1').evaluate(node => getComputedStyle(node).fontSize)
    console.log('Welcome heading', heading)
    assert.equal(heading, '30px')
    for (const theme of ['浅色','深色']) {
      await page.evaluate((b) => document.body.toggleAttribute('data-ds-dark-theme', b), theme === '深色')
      await page.waitForTimeout(180)
      if (out) await page.screenshot({path:join(out,'画像首页-'+theme+'.png')})
    }
  }
  if (interactive || demo || rosterCheck || ['talent','employee-review','structure-review','portrait-v2','leadership','profile-height','rotation','basis','executive','insight','conversation','layer-person','layer-org','reading-roles','scope-coverage','roster-sample','dimension-insights'].includes(process.env.HR_LAYOUT)) {
    console.log('PASS layered pages')
  } else if (process.env.HR_LAYOUT === 'tag-demo') {
    await (await import('./tag-demo-check.mjs')).checkTagDemo({page,app,out})
  } else if (process.env.HR_LAYOUT === 'engine') {
    await (await import('./engine-check.mjs')).checkEngine({ page, app, desk, out })
  } else if (process.env.HR_LAYOUT === 'ribbon') {
    await (await import('./check-ribbon.mjs')).checkRibbon({ page, app, desk, out })
  } else if (entryMode) {
    page.setDefaultTimeout(40000)
    const open = async () => page.getByRole('button', { name:'组织画像', exact:true }).click()
    const start = performance.now()
    await open()
    const pending = page.locator('.hr-loading-page:visible .hr-loading')
    if (process.env.HR_LAYOUT === 'entry-wait') {
      await pending.waitFor()
      assert.equal(await pending.innerText(), '智能生成中……')
      assert.ok(await pending.locator('img').evaluate(img => img.naturalWidth > 0))
      for (const label of ['浅色','深色']) {
        await page.evaluate(b=>document.body.toggleAttribute('data-ds-dark-theme',b),label==='深色')
        await page.waitForTimeout(340)
        const box = await pending.boundingBox()
        assert.ok(box && Math.abs(box.x+box.width/2-683)<5 && Math.abs(box.y+box.height/2-384)<5)
        if(out) await page.screenshot({path:join(out,'画像等待-'+label+'.png')})
      }
      await click('返回首页')
      await open()
    }
    await desk.locator('.ix-kpi').first().waitFor()
    console.log('PASS click to group ms', Math.round(performance.now()-start))
    assert.equal(await pending.count(), 0)
    await click('返回首页')
    const second = performance.now()
    await open()
    await desk.locator('.ix-kpi').first().waitFor()
    console.log('PASS re-entry ms', Math.round(performance.now()-second))
    assert.equal(await page.evaluate(() => window.profileReads.filter(x=>x.startsWith('{') && JSON.parse(x).path?.length===0).length), 1)
    console.log('PASS single group request')
  } else if (process.env.HR_LAYOUT === 'loading') {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1366,768))
    page.setDefaultTimeout(32000)
    const count = () => page.evaluate(() => window.profileReads.filter(x => x === 'directory').length)
    assert.equal(await count(), 1, 'directory warm-up before click')
    await page.getByRole('button',{name:'员工画像',exact:true}).click()
    const loader = desk.locator('.hr-loading')
    await loader.waitFor()
    assert.equal(await loader.innerText(), '智能生成中……')
    assert.ok(await loader.locator('img').evaluate(img => img.naturalWidth > 0))
    await shots('名册加载')
    await desk.locator('.rg-person').first().waitFor()
    assert.equal(await count(), 1)
    assert.equal(await loader.count(), 0)
    await click('返回首页')
    const start = performance.now()
    await page.getByRole('button',{name:'员工画像',exact:true}).click()
    await desk.locator('.rg-person').first().waitFor()
    console.log('PASS cached click to rows', Math.round(performance.now()-start), 'ms')
    assert.equal(await count(), 1)
    assert.equal(await loader.count(), 0)
  } else if (['reading','methods'].includes(process.env.HR_LAYOUT) && live) {
    assert.ok(process.env.HR_SAMPLE && process.env.HR_DEPT)
    page.setDefaultTimeout(30000)
    await page.getByRole('button',{name:'员工画像',exact:true}).click()
    await desk.getByLabel('搜索员工').fill(process.env.HR_SAMPLE)
    const person = desk.locator('tr').filter({hasText:process.env.HR_DEPT}).locator('.rg-person').filter({hasText:process.env.HR_SAMPLE})
    await person.click()
    await desk.locator('.px-id').waitFor()
    if (!(await desk.locator('.hr-rail').isVisible())) await desk.locator('.ai-entry').click()
    await desk.getByRole('combobox',{name:'选择画像模型'}).selectOption({label:'MiMo-V2.6-Flash'})
    if (process.env.HR_LAYOUT === 'methods') {
      for(const [dimension,method] of [['能力素质','学习与实际判断'],['成就信息','个人分工与成果采用']]){
        await click(dimension)
        await click('AI 生成画像')
        const detail=desk.locator('.px-source details').filter({hasText:method})
        await detail.waitFor({timeout:165000})
        await detail.locator('summary').click()
        await detail.locator('button').first().click()
        await desk.locator('.dx-proof').waitFor()
        await desk.locator('.dx-proof header button').click()
        console.log('PASS live dimension, method, local evidence',dimension,method)
      }
    } else {
    await click('概括这位员工的主要经历')
    const links=desk.locator('.hr-proof-links button')
    await links.first().waitFor({timeout:155000})
    assert.ok(await links.count()>=1)
    assert.doesNotMatch(await desk.locator('.px-result').innerText(),/\[object Object\]/)
    for(let i=0;i<await links.count();i++){
      await links.nth(i).click()
      await desk.locator('.dx-proof').waitFor()
      assert.equal(await links.nth(i).getAttribute('aria-pressed'),'true')
      await desk.locator('.dx-proof header button').click()
    }
    console.log('PASS live employee overview, cited sources and local drill-down',await links.count())
    }
  } else if (process.env.HR_LAYOUT === 'faces') {
    await (await import('./check-faces.mjs')).checkFaces({page, desk: page.locator('.zx-hr'), capture, standalone:true})
  } else if (process.env.HR_LAYOUT === 'directory') {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1366,768))
    page.setDefaultTimeout(32000)
    await page.getByRole('button',{name:'员工画像',exact:true}).click()
    const count=()=>page.evaluate(()=>window.profileReads.filter(x=>x==='directory').length)
    const rows=desk.locator('.rg-person')
    await rows.first().waitFor()
    assert.equal(await rows.count(),25)
    await shots('员工花名册')
    const size = await rows.first().evaluate(b => {
      const tr = b.closest('tr')
      const table = tr.closest('.rg-table')
      return [getComputedStyle(b.querySelector('strong')).fontSize,
        Math.floor((table.getBoundingClientRect().bottom - tr.getBoundingClientRect().top) / tr.getBoundingClientRect().height)]
    })
    console.log('Name size, visible rows', ...size)
    assert.equal(size[0], '16px')
    assert.ok(size[1] >= 5)
    assert.equal(await desk.locator('.rg-metrics button').count(),3)
    await shots('已登记指标')
    await desk.locator('.rg-metrics button').first().click()
    await rows.first().waitFor()
    await desk.locator('aside button').filter({hasText:'集团本部'}).click()
    await desk.locator('aside section button').filter({hasText:'交易部'}).first().click()
    await rows.first().waitFor()
    await shots('部门花名册')
    await desk.locator('aside .rg-root').click()
    await rows.first().waitFor()
    const reads=await count()
    await desk.getByRole('button',{name:/显示列/}).click()
    await desk.getByLabel('专业',{exact:true}).check()
    await click('完成')
    assert.match(await desk.locator('thead').innerText(),/专业/)
    assert.equal(await count(),reads)
    await click('下一页')
    await rows.first().waitFor()
    const code=await rows.first().locator('small').innerText()
    const loaded=await count()
    await rows.first().click()
    await desk.locator('.rd-lead').waitFor()
    await desk.locator('.hw-tabs').getByRole('button',{name:'概览',exact:true}).click()
    await desk.locator('.px-id').waitFor()
    assert.ok((await desk.locator('.px-id').innerText()).includes(code))
    await click('返回花名册')
    await rows.first().waitFor()
    assert.equal(await rows.first().locator('small').innerText(),code)
    assert.equal(await count(),loaded)
    await desk.getByLabel('搜索员工').fill(code)
    await rows.first().waitFor()
    assert.equal(await rows.count(),1)
    await desk.getByLabel('搜索员工').clear()
    await rows.first().waitFor()
    await click('工作投入')
    await rows.first().waitFor()
    await shots('工作投入名册')
    await click('刷新')
    await rows.first().waitFor()
    assert.ok((await count())>loaded)
    console.log('PASS directory, columns, cache, pagination, search, employee, back, refresh')
    if(live){
      page.setDefaultTimeout(105000)
      await click('智询制表')
      await desk.getByRole('combobox',{name:'选择画像模型'}).selectOption({label:'MiMo-V2.6-Flash'})
      await click('资格与测评交集')
      await click('AI 生成名册')
      await desk.getByText(/已生成 ·|未生成，/).waitFor()
      assert.match(await desk.locator('.rg-examples').innerText(),/已生成/)
      await rows.first().waitFor()
      const labels=await desk.locator('.rg-tags').innerText()
      assert.match(labels,/有资格登记/)
      assert.match(labels,/有360测评/)
      assert.equal(live.checks.at(-1)?.role,true)
      await shots('模型生成交集名册')
      await click('撤销调整')
      await rows.first().waitFor()
      assert.match(await desk.locator('thead').innerText(),/周工时/)
      console.log('PASS model role, scoped intersection, undo')
    }
  } else {
  await page.getByRole('button', { name:'组织画像', exact: true }).click()
  await click('概览')
  await desk.locator('.px-kpis').waitFor()
  if (process.env.HR_LAYOUT === 'group-note' && live) {
    page.setDefaultTimeout(170000)
    await desk.getByRole('combobox',{name:'选择画像模型'}).selectOption({label:'MiMo-V2.6-Flash'})
    await click('人员配置')
    const area = desk.locator('[data-area="到岗与异动"]')
    const note = area.locator('.ot-note')
    const before = await note.innerText()
    await area.getByRole('button',{name:'到岗与异动 综合分析'}).click()
    await desk.locator('.hw-chat[role=log] strong[aria-busy=false]').waitFor()
    assert.notEqual(await note.innerText(),before)
    assert.equal(await desk.locator('.px-result').count(),0)
    assert.ok(live.checks.some(c=>c.role&&c.advice))
    await capture('人员配置分组建议')
    console.log('PASS group inference stays under its own cards')
  } else if (process.env.HR_LAYOUT === 'linked' && live) {
    page.setDefaultTimeout(170000)
    await desk.getByRole('combobox', { name: '选择画像模型' }).selectOption({ label: 'MiMo-V2.6-Flash' })
    await click('人员配置')
    const card = desk.locator('[data-card=status]')
    const before = await desk.locator('[data-card=moves]').getAttribute('data-mode')
    await card.locator('.hw-read').click()
    await card.locator('input').fill('改成柱状图')
    await card.locator('input').press('Enter')
    await desk.locator('.hw-chat[role=log] strong[aria-busy=false]').waitFor()
    console.log('Card mode', await card.getAttribute('data-mode'))
    assert.equal(await card.getAttribute('data-mode'), 'column')
    assert.equal(before, await desk.locator('[data-card=moves]').getAttribute('data-mode'))
    console.log('PASS model changed only requested card', live.checks)
    await card.getByRole('button', { name: /加入联动/ }).click()
    await click('组织结构')
    await desk
      .locator('[data-card=ages]')
      .getByRole('button', { name: /加入联动/ })
      .click()
    await click('联合分析')
    const joint = desk.locator('.hw-chat[role=log]').filter({hasText:'跨维度综合分析'})
    await joint.locator('strong[aria-busy=false]').waitFor()
    assert.ok(await desk.locator('.px-result').count(), (await joint.locator('strong').innerText()).slice(0,50))
    assert.ok(live.checks.length >= 2 && live.checks.every((c) => c.role))
    console.log('PASS cross dimension model', live.checks)
    await capture('跨维度模型')
  } else if (process.env.HR_LAYOUT === 'tree') {
    page.setDefaultTimeout(28000)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
    await click('组织结构')
    await desk.locator('[data-member]').first().waitFor()
    await desk.locator('.org-branch:nth-child(3) [data-member]').first().waitFor()
    assert.equal(await desk.locator('.org-branch').count(), 3)
    await click('只看正副职')
    assert.equal(await desk.locator('.org-staff').count(),0)
    await click('全体成员')
    await desk.locator('.org-staff').first().waitFor()
    await shots('组织树')
    const first = desk.locator('[data-card=ages]')
    await first.getByRole('button', { name: /表格/ }).first().click()
    assert.equal(await first.getAttribute('data-mode'), 'table')
    await first.getByRole('button', { name: /加入联动/ }).click()
    await click('人员配置')
    await desk
      .locator('[data-card=status]')
      .getByRole('button', { name: /加入联动/ })
      .click()
    assert.equal(await btn('联合分析').isEnabled(), true)
    await shots('联动')
    await click('清空')
    await click('工时投入')
    await click('年内出差次数')
    const compare = desk.locator('[data-card=compare]')
    await desk.locator('[data-area="同级组织比较"] .ot-note').filter({hasText:'年内出差次数'}).waitFor()
    await shots('工时对照')
    assert.ok(await compare.locator('.mg-table').evaluate(t=>t.scrollWidth<=t.clientWidth+2),'comparison table fits')
    await compare.getByRole('button',{name:/热力图/}).first().click()
    assert.equal(await compare.getAttribute('data-mode'),'heat')
    await ask('哪些团队需要关注在岗覆盖？')
    await compare.locator('button[aria-pressed=true]').filter({hasText:'当日在岗率'}).waitFor()
    await desk.locator('[data-area="同级组织比较"] .ot-note').filter({hasText:'当日在岗率'}).waitFor()
    await click('组织结构')
    await desk.getByLabel('搜索当前分支').fill('交易部')
    await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
    await desk.locator('.px-path').waitFor()
    await click('组织能力')
    const area=desk.locator('.ly[data-dimension="组织能力"]')
    await area.getByRole('button',{name:'全面',exact:true}).click()
    await area.locator('[data-employee]').first().waitFor()
    await capture('部门考核矩阵')
    await click('人员配置')
    const team=desk.locator('.ly[data-dimension="人员配置"]')
    await team.getByText('党群结构 · 党员含预备',{exact:false}).first().waitFor()
    assert.match(await team.innerText(),/性别分布/)
    await team.getByText('近五年人员变化 · 当前在册回溯',{exact:true}).waitFor()
    assert.equal(await team.getByRole('combobox',{name:'近五年人员变化 · 当前在册回溯年度'}).count(),0)
    assert.match(await team.innerText(),/当前在册 14 人/)
    await capture('部门人员配置')
    await click('工时投入')
    await desk.locator('[data-hours-member]').first().waitFor()
    await click('高于中位数')
    await shots('人员工时')
    assert.equal(await desk.locator('[data-card=compare]').count(), 0)
    assert.equal(await desk.locator('.hw-chat,.px-result,.iq-running').count(), 0)
  } else if (process.env.HR_LAYOUT === 'boards') {
    page.setDefaultTimeout(24000)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1366, 768))
    const check = async (label) => {
      await desk.locator('.bd').waitFor()
      assert.equal(await desk.locator('.hr-chat,.qx-tools,.hw-read').count(), 0)
      await shots(label)
      console.log(
        label,
        await desk.locator('main').evaluate((m) => [m.clientWidth, m.scrollWidth, m.clientHeight, m.scrollHeight]),
      )
    }
    await click('传统看板')
    await check('集团')
    await click('交易所本部')
    await desk.locator('[data-screen=unit0]').waitFor()
    await check('本部结构')
    await click('年龄与工作年限')
    await check('本部年龄')
    await click('学历与专业及人才发展')
    await check('本部人才')
    await desk.locator('td button').filter({ hasText: '交易部' }).first().click()
    await desk.locator('[data-employee]').first().waitFor()
    await check('部门')
    await desk.locator('[data-employee]').first().click()
    await desk.locator('[data-screen=employee]').waitFor()
    await check('员工')
    await click('教育背景')
    await click('返回交易部')
    await desk.locator('[data-screen=department]').waitFor()
    await click('传统看板')
    await desk.locator('.hr-chat').waitFor()
  } else if (process.env.HR_LAYOUT === 'management' && live) {
    page.setDefaultTimeout(165000)
    await desk.getByRole('combobox', { name: '选择画像模型' }).selectOption({ label: 'MiMo-V2.6-Flash' })
    await click('工时投入')
    assert.equal(live.routes.length, 0)
    await click('管理建议')
    await desk.locator('.vp-advice,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
    assert.ok(live.checks.length && live.checks.every((c) => c.role && c.advice))
    assert.ok(await desk.locator('.vp-advice p').count(), await desk.locator('.hw-chat strong').innerText())
    assert.doesNotMatch(await desk.locator('.hr-chat').innerText(), /mimo/i)
    console.log('PASS selected model uses HR policy on management action', live.checks)
    await shots('工时管理建议')
  } else if (process.env.HR_LAYOUT === 'density') {
    for (const [w, h] of [
      [1280, 820],
      [1440, 900],
    ]) {
      await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [w, h])
      await shots('概览-' + w)
      const frame = await desk.locator('.vp-panel,.vp-kpis button').evaluateAll((nodes) =>
        nodes.map((el) => {
          const rect = el.getBoundingClientRect()
          return [
            Math.round(rect.top),
            Math.round(rect.bottom),
            Math.round(rect.right),
            el.clientWidth,
            el.scrollWidth,
            innerHeight,
            innerWidth,
          ]
        }),
      )
      console.log(
        w,
        frame.length,
        'visible',
        frame.filter(([, bottom, right, , , height, width]) => bottom <= height && right <= width).length,
        'fold',
        frame.at(-1),
      )
      assert.equal(frame.length, 14)
      assert.ok(
        frame.every(([, bottom, right, cw, sw, height, width]) => bottom <= height && right <= width && sw <= cw + 1),
      )
      assert.equal(
        await desk
          .locator('.vp-pie canvas')
          .evaluateAll((nodes) => nodes.filter((n) => n.clientWidth === n.clientHeight && n.clientWidth >= 80).length),
        2,
      )
    }
    await click('显示资格与测评')
    assert.equal(await desk.locator('.vp-matrix button').count(), 4)
    await capture('测评')
    await click('传统看板')
    await shots('看板')
    await click('传统看板')
    await click('工时投入')
    await shots('工时')
    assert.ok(!(await page.evaluate(() => window.profileReads)).includes('generate'))
    if (!live) {
      await click('管理建议')
      await desk.locator('.hw-chat strong').filter({ hasText: /模型/ }).waitFor()
      assert.equal(await desk.locator('.vp-advice').count(), 0)
    }
  } else if (process.env.HR_LAYOUT === 'employee') {
    await click('进入组织结构')
    await desk.getByLabel('搜索当前分支').fill('交易部')
    await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
    await desk.locator('.vp-kpis').waitFor({ timeout: 22000 })
    await click('组织结构')
    await desk.locator('[data-member]').first().click({ timeout: 22000 })
    await desk.locator('.px-id').waitFor()
    await click('基本信息')
    await desk.locator('[data-card=school][data-mode=timeline]').waitFor()
    await capture('教育历程')
    await click('关键历练')
    await desk.locator('[data-card=changes][data-mode=timeline]').waitFor()
    await capture('经历异动')
    await click('返回交易部')
    await desk.locator('[data-member]').first().waitFor()
    assert.equal(await page.evaluate(() => window.profileReads.filter((t) => t.includes('roster')).length), 1)
    assert.equal(await desk.locator('.hw-chat').count(), 0)
    console.log('PASS employee timelines and one department roster read')
  } else if (process.env.HR_LAYOUT) {
    if (process.env.HR_LAYOUT !== 'chat') {
      await shots('组织概览')
      const rings = desk.locator('.vp-pie canvas')
      assert.equal(await rings.count(), 2)
      assert.ok(
        await rings.evaluateAll((nodes) => nodes.every((n) => n.clientWidth > 80 && n.clientWidth === n.clientHeight)),
      )
      await click('传统看板')
      await shots('传统看板')
      await click('传统看板')
      await click('进入组织结构')
      await desk.locator('[data-dept]').first().waitFor()
      await capture('组织结构')
      await click('人员配置')
      await click('组织能力')
      await capture('能力矩阵')
      await click('工时投入')
      await capture('工时')
      await click('组织结构')
      await desk.locator('[data-dept]').first().waitFor()
      const reads = await page.evaluate(() => window.profileReads)
      console.log('reads', reads)
      assert.equal(reads.filter((r) => r.includes('path')).length, 2)
      assert.ok(!reads.includes('generate'))
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 820))
      await click('概览')
      await capture('窄窗')
    }
    if (live) {
      page.setDefaultTimeout(165000)
      await desk.getByRole('combobox', { name: '选择画像模型' }).selectOption({ label: 'MiMo-V2.6-Flash' })
      await click('人员配置')
      await page.waitForTimeout(1250)
      assert.equal(await desk.locator('.hw-chat').count(), 0)
      for (const q of ['未来和累计轮岗计划差多少？用表格', '结合轮岗计划给出人才培养建议']) {
        await ask(q)
        await desk.locator('.hw-chat[role=log]>p').first().filter({ hasText: q }).waitFor({ timeout: 5000 })
        await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
        if (!(await desk.locator('.px-result').count())) await click('重新生成')
        await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
        assert.equal(
          await desk.locator('.px-result').count(),
          1,
          await desk.locator('.hw-chat[role=log] strong').innerText(),
        )
        console.log('PASS model reply', q)
      }
      assert.equal(await desk.locator('.past-turn').count(), 1)
      assert.doesNotMatch(await desk.locator('.hr-chat').innerText(), /mimo/i)
      assert.ok(live.checks.length >= 2 && live.checks.every((c) => c.role))
      assert.ok(live.checks.filter((c) => c.advice).length >= 2)
      console.log('PASS model system instructions', live.checks)
      await shots('连续对话')
      await click('新建对话')
      assert.equal(await desk.locator('.hw-chat').count(), 0)
    }
  } else if (process.env.HR_STREAM) {
    page.setDefaultTimeout(165000)
    const picker = desk.getByRole('combobox', { name: '选择画像模型' })
    await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
    await click('工时投入')
    await desk.evaluate((e) => {
      window.hrTrace = { sizes: [] }
      new MutationObserver(() => {
        const n = e.querySelector('[data-live-answer]')?.textContent?.length
        if (n && n !== window.hrTrace.sizes.at(-1)) window.hrTrace.sizes.push(n)
      }).observe(e, { subtree: true, childList: true, characterData: true })
    })
    await ask('按日比较工时与均值之差，用折线图')
    await desk
      .locator('.qx-view[data-computing=true],.hw-chat .px-retry:not(:has-text("停止生成")),.px-result')
      .first()
      .waitFor()
    assert.ok(
      await desk.locator('.qx-view[data-computing=true]').count(),
      await desk.locator('.hw-chat strong').innerText(),
    )
    await capture('查数绘图')
    await desk.locator('.iq-stream,.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
    await capture('流式解读')
    await desk.locator('.px-result').first().waitFor()
    const trace = await page.evaluate(() => window.hrTrace)
    assert.ok(trace.sizes.length >= 2, JSON.stringify(trace))
    console.log('PASS live DOM updates', trace.sizes.length)
    await shots('分析结果')
    await click('应用到画布')
    await desk.locator('.qx-view[data-preview=false]').first().waitFor()
    await ask('按星期分别对比上班和下班时间，用热力图')
    await desk
      .locator('.qx-view[data-computing=true],.hw-chat .px-retry:not(:has-text("停止生成")),.px-result')
      .first()
      .waitFor()
    assert.ok(
      await desk.locator('.qx-view[data-computing=true]').count(),
      await desk.locator('.hw-chat strong').innerText(),
    )
    await click('停止生成')
    assert.equal(await desk.locator('.iq-stream,.iq-running,[data-computing=true]').count(), 0)
    assert.equal(await desk.locator('.qx-view[data-preview=false]').count(), 1)
    console.log('PASS cancellation retains applied chart')
  } else if (process.env.HR_OUTPUT) {
    assert.ok(!live)
    await page.evaluate(() => {
      window.files = []
      const original = URL.createObjectURL.bind(URL),
        blobs = new Map()
      URL.createObjectURL = (b) => {
        const url = original(b)
        blobs.set(url, b)
        return url
      }
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.files.push(blobs.get(this.href).text())
      }
    })
    await click('组织结构')
    await click('更多')
    await click('按指标增加分析')
    await click('学历人数')
    const chart = desk.locator('.qx-view[data-source=education]')
    await chart.locator('select[aria-label=计算方式]').selectOption('share')
    assert.match(await chart.innerText(), /%/)
    await click('导出分析图')
    await click('更多')
    await click('AI 报告')
    assert.match(await desk.locator('.wk-document').innerText(), /学历人数[\s\S]*%/)
    await click('导出报告')
    const [svg, txt] = await page.evaluate(() => Promise.all(window.files))
    assert.match(svg, /<svg[\s\S]*学历人数/)
    assert.match(txt, /学历人数[\s\S]*%/)
    await click('关闭报告')
    await ask('保存分析方法')
    await click('恢复默认')
    await click('我的专题')
    await click('分析方法')
    await desk.locator('.hw-topic').filter({ hasText: '重新执行' }).first().click()
    await chart.waitFor()
    assert.match(await chart.innerText(), /%/)
    await shots('重算学历占比')
    console.log('PASS computed SVG and TXT, stored method replay')
  } else if (process.env.HR_DIMENSIONS) {
    const employee = process.env.HR_DIMENSIONS === 'person'
    if (employee) {
      await click('进入组织结构')
      await desk.getByLabel('搜索当前分支').fill('交易部')
      await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
      await desk.locator('.px-kpis').waitFor({ timeout: 23000 })
      await click('组织结构')
      await desk.locator('[data-member]').first().click({ timeout: 23000 })
      await desk.locator('.px-id').waitFor({ timeout: 23000 })
    }
    assert.ok(live)
    page.setDefaultTimeout(165000)
    const picker = desk.getByRole('combobox', { name: '选择画像模型' })
    await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
    const items = employee
      ? [
          ['基本信息', '比较司龄和现岗的整月数，用条形图', 'service'],
          ['关键历练', '按任职类型统计任职段数量，用条形图', 'history'],
          ['能力素质', '按资格等级统计记录数，用表格', 'cert'],
          ['成就信息', '对比本年关联签报和研究文稿份数，用条形图', 'results'],
          ['工作投入', '按日比较工时与均值之差，用条形图', 'duty'],
        ]
      : [
          ['组织结构', '各学历占在册人数的比例，按降序画条形图', 'education'],
          ['人员配置', '累计与未来轮岗计划人数相差多少？用表格', 'rotation'],
          ['组织能力', '资格和测评覆盖率对比，用条形图', 'coverage'],
        ]
    let errors = 0
    for (const [tab, text, id] of items) {
      if (process.env.HR_ONLY && !process.env.HR_ONLY.includes(tab)) continue
      await click(tab)
      const done = desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first()
      if (!process.env.HR_SKIP_SUMMARY) {
        await ask('AI 总结')
        await done.waitFor()
        if (!(await desk.locator('.px-result').count()) && (await btn('重新生成').count())) {
          console.log('retry summary', tab, await desk.locator('.hw-chat strong').innerText())
          await click('重新生成')
          await done.waitFor()
        }
        assert.equal(await desk.locator('.px-result').count(), 1, tab + ' requested summary')
        console.log(tab, 'requested summary verified')
      }
      await ask(text)
      await done.waitFor()
      const output = desk.locator('.qx-view[data-preview=true][data-source="' + id + '"]').first()
      if (!(await output.count()) && (await btn('重新生成').count())) {
        console.log('retry', tab, await desk.locator('.hw-chat strong').innerText())
        await click('重新生成')
        await done.waitFor()
      }
      await shots(tab)
      if (!(await output.count())) {
        errors++
        console.log('FAIL', tab, await desk.locator('.hw-chat strong').innerText())
        continue
      }
      console.log('PASS real model', tab, await output.locator('strong').first().innerText())
      await click('对比前后')
      await desk.locator('.dx-compare').waitFor({ timeout: 5000 })
      if (await btn('仅更新本区').count()) await click('仅更新本区')
      else await click('应用到画布')
      const applied = desk.locator('.qx-view[data-preview=false][data-source="' + id + '"]').first()
      await applied.waitFor({ timeout: 6000 })
      await applied.locator('select[aria-label=分析图形]').selectOption('table')
      await applied.locator('table').waitFor({ timeout: 3000 })
      await click('撤销')
      await click('恢复默认')
    }
    assert.equal(errors, 0)
    if (!employee && process.env.HR_CROSS) {
      await click('人员配置')
      await ask('按岗位和人员状态分别比较在册占比，画两张条形图')
      const ready = desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first()
      await ready.waitFor()
      const pair = desk.locator('.qx-view[data-preview=true]')
      if (!(await pair.count()) && (await btn('重新生成').count())) {
        await click('重新生成')
        await ready.waitFor()
      }
      await shots('跨维度对比')
      const sources = (await pair.evaluateAll((elements) => elements.map((e) => e.dataset.source))).sort()
      assert.deepEqual(sources, ['posts', 'status'])
      await click('生成专题')
      assert.equal(await desk.locator('.qx-view[data-preview=false]').count(), 2)
      await ask('保存分析方法')
      await click('恢复默认')
      await click('我的专题')
      await click('分析方法')
      await desk.locator('.hw-topic').filter({ hasText: '重新执行' }).first().click()
      await desk.locator('.qx-view[data-preview=false]').first().waitFor()
      await ready.waitFor()
      assert.equal(await desk.locator('.px-result').count(), 1)
      assert.equal(await desk.locator('.qx-view[data-preview=false]').count(), 2)
      await shots('专题重算')
      console.log('PASS cross-dimension model plan, topic and rerun')
    }
  } else if (process.env.HR_THROTTLE === '1') {
    assert.ok(!live)
    page.setDefaultTimeout(24000)
    for (const theme of ['浅色', '深色']) {
      await page.evaluate((b) => document.body.toggleAttribute('data-ds-dark-theme', b), theme === '深色')
      await click('进入组织结构')
      await desk.getByLabel('搜索当前分支').fill('交易部')
      await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
      await click('工时投入')
      await desk.locator('[data-hours-member]').first().waitFor()
      await click('日班热力图')
      await desk.locator('[data-hours-member]').first().click()
      await desk.locator('.px-id').waitFor()
      await click('返回交易部')
      await desk.locator('[data-heat=true]').waitFor()
      await click('返回首页')
      await page.evaluate(() => {
        window.originalReader ??= window.fetch
        window.throttledReads = 0
        window.fetch = async (url, opt) => {
          const task = JSON.parse(opt.body)
          if (!task.op && task.path?.length === 0 && window.throttledReads < 2) {
            window.throttledReads++
            return Response.json(null, { status: 429 })
          }
          return window.originalReader(url, opt)
        }
      })
      await page.getByRole('button', { name:'组织画像', exact: true }).click()
      await desk.locator('.px-kpis').waitFor()
      assert.equal(await page.evaluate(() => window.throttledReads), 2)
      assert.equal(await btn('重新连接').count(), 0)
      await capture('集团重入-' + theme)
      console.log('PASS', theme, 'group re-entry after two controlled HTTP 429 responses without manual retry')
    }
  } else if (process.env.HR_EXPLORE === '1') {
    assert.ok(live)
    page.setDefaultTimeout(165000)
    const picker = desk.getByRole('combobox', { name: '选择画像模型' })
    await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
    await click('工时投入')
    const toolbar = desk.locator('.profile-ribbon [role=tabpanel]')
    assert.ok(await toolbar.evaluate((e) => e.offsetHeight === 80 && e.scrollWidth <= e.clientWidth + 1))
    await ask('AI 总结')
    await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
    if (!(await desk.locator('.px-result').count())) await click('重新生成')
    await desk.locator('.px-result').waitFor()
    console.log('PASS on-demand AI work summary')
    await shots('01-默认工时')
    const initial = await desk.locator('[data-card]').count()
    const analyze = async (text, by) => {
      const before = live.routes.length
      await ask(text)
      const done = desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first()
      await done.waitFor()
      if (!(await desk.locator('.px-result').count())) {
        console.log('retry', await desk.locator('.hw-chat strong').innerText())
        await click('重新生成')
        await done.waitFor()
      }
      assert.equal(await desk.locator('.px-result').count(), 1, await desk.locator('.hw-chat strong').innerText())
      assert.ok(live.routes.length >= before + 2)
      const chart = desk.locator('.qx-view[data-preview=true]').first()
      assert.equal(await chart.count(), 1)
      assert.equal(await chart.getAttribute('data-query'), by)
      console.log('PASS model plan', by, await chart.getAttribute('data-chart'))
      return chart
    }
    const chart = await analyze('每日工时较前一个记录日增加最多的前3天，用条形图展示', 'day')
    assert.equal(await chart.locator('.qx-row').count(), 3)
    assert.match(await chart.innerText(), /较前一记录日/)
    await shots('02-增量前三')
    const n = live.routes.length
    await ask('换成表格')
    assert.equal(live.routes.length, n)
    assert.equal(await chart.getAttribute('data-chart'), 'table')
    await shots('03-明细')
    await click('应用到画布')
    assert.equal(await desk.locator('[data-card]').count(), initial)
    await ask('保存专题')
    await click('恢复默认')
    assert.equal(await desk.locator('.qx-view').count(), 0)
    await click('我的专题')
    await desk.locator('.hw-topic').first().click()
    await desk.locator('.qx-view table').waitFor()
    await click('恢复默认')
    await analyze('按星期分别对比上班和下班时间，用热力图', 'weekday')
    assert.equal(await desk.locator('.qx-view[data-chart=heat]').count(), 2)
    await shots('04-星期作息')
    const priorCalls = live.routes.length
    await page.waitForTimeout(63500)
    assert.equal(await desk.locator('.qx-view[data-chart=heat]').count(), 2)
    assert.equal(live.routes.length, priorCalls)
    console.log('PASS unchanged snapshot refresh keeps generated charts without new inference')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 820))
    await shots('05-窄窗')
    assert.ok(await toolbar.evaluate((e) => e.offsetHeight <= 56 && e.scrollWidth <= e.clientWidth + 1))
    console.log('PASS dynamic queries, local chart switch, save, replay and narrow toolbar')
  } else if (process.env.HR_TEST_RETRY === '1') {
    assert.ok(!live, 'Controlled responses require an isolated offline run')
    await page.evaluate(() => {
      const original = window.fetch
      window.retryCalls = []
      window.fetch = async (url, opt) => {
        const t = JSON.parse(opt.body)
        if (t.op === 'models')
          return Response.json([{ provider: 'isolated', model: 'test', primary: true, label: 'Isolated' }])
        if (t.op !== 'generate') return original(url, opt)
        window.retryCalls.push(t)
        if (window.retryCalls.length % 2 === 1) return Response.json({ error: 'format' }, { status: 422 })
        return Response.json({
          title: '复核登记',
          analysis: '查看当前记录',
          advice: '请核对登记日期',
          terms: ['分析'],
          sources: t.focus,
          skills: [],
          cards: t.focus.map((id) => ({ id, mode: 'table' })),
        })
      }
    })
    await desk.locator('.px-model').first().waitFor()
    await desk
      .locator('.px-model')
      .first()
      .evaluate((e) =>
        e.tagName === 'SELECT'
          ? ((e.value = 'reload'), e.dispatchEvent(new Event('change', { bubbles: true })))
          : e.click(),
      )
    await desk.locator('select.px-model').waitFor()
    const retry = async (label, base) => {
      await click(label)
      await btn('重新生成').waitFor()
      assert.ok(await desk.locator(base).count())
      assert.equal(await desk.locator('.px-result').count(), 0)
      await click('重新生成')
      await desk.locator('.px-result').waitFor()
      const attempts = await page.evaluate(() => window.retryCalls.slice(-2))
      assert.equal(attempts.length, 2)
      assert.deepEqual(attempts[0], attempts[1])
      console.log('PASS controlled failure and retry', label, attempts[0].focus.join(','))
    }
    await retry('AI 生成画像', '.px-kpis')
    await click('进入组织结构')
    await desk.getByLabel('搜索当前分支').fill('交易部')
    await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
    await desk.locator('.px-kpis').waitFor()
    await click('组织结构')
    await desk.locator('[data-member]').first().click()
    await desk.locator('.es-topics').waitFor()
    await retry('AI 轨迹洞察', '.es-topics')
  } else if (live) {
    page.setDefaultTimeout(165000)
    const picker = desk.getByRole('combobox', { name: '选择画像模型' })
    const done = async (n, label) => {
      await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
      assert.equal(await desk.locator('.px-result').count(), 1, await desk.locator('.hw-chat strong').innerText())
      assert.equal(live.routes.length, n)
      assert.match(await desk.locator('.px-result').getAttribute('data-generated'), new RegExp(live.routes.at(-1), 'i'))
      await shots(label)
    }
    await picker.waitFor()
    if (!process.env.HR_EMPLOYEE_ONLY) {
      await ask('请分析当前组织的人员配置，给出两条建议')
      await done(2, 'AI-组织分析')
      await click('应用到画布')
      assert.ok(await desk.locator('[data-card]').count())
      await capture('AI-应用到画布')
      await click('恢复默认')
    }
    await click('进入组织结构')
    await desk.getByLabel('搜索当前分支').fill('交易部')
    await desk.locator('[data-dept]').filter({ hasText: '交易部' }).first().click()
    await desk.locator('.px-kpis').waitFor()
    await click('组织结构')
    await desk.locator('[data-member]').first().click()
    await desk.locator('.px-id').waitFor()
    const baseline = live.routes.length
    if (!process.env.HR_FLASH_ONLY) {
      await picker.selectOption({ label: 'MiMo-V2.6-Pro' })
      await click('关键历练')
      await ask('AI 总结')
      await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
      assert.equal(live.routes.at(-1), 'mimo-v2.6-pro')
      if (await desk.locator('.px-result').count()) await done(baseline + 1, 'AI-历练分析')
      else {
        await capture('异常-模型停止')
        console.log('Pro unavailable', await desk.locator('.hw-chat strong').innerText())
        if (!process.env.HR_VERIFY_RECOVERY) throw Error('Pro did not complete')
      }
      await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
      assert.equal(await desk.locator('.px-result').count(), 0)
      await click('概览')
    }
    await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
    await shots('员工概览')
    const flashStart = live.routes.length
    await click('AI 生成画像')
    const checkFlash = async (start, steps, label) => {
      await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor()
      if (!(await desk.locator('.px-result').count()) && process.env.HR_VERIFY_RECOVERY) {
        console.log('retry', label, await desk.locator('.hw-chat strong').innerText())
        await capture('异常-' + label)
        start = live.routes.length
        await click('重新生成')
      }
      await done(start + steps, label)
    }
    await checkFlash(flashStart, 1, 'AI-员工分析')
    assert.equal(await desk.locator('.es-observation').count(), 2)
    await desk.locator('.es-observation summary').first().click()
    await capture('AI-员工解读依据')
    for (const label of ['AI 轨迹洞察', 'AI 面谈建议']) {
      const before = live.routes.length
      await click(label)
      await checkFlash(before, 1, label)
    }
    await click('返回交易部')
    await click('工时投入')
    await picker.selectOption({ label: 'MiMo-V2.6-Flash' })
    const start = live.routes.length
    await ask('结合人员配置和工时，部门工作饱和度怎么样？')
    await checkFlash(start, 2, 'AI-部门工时')
    console.log('PASS live requests', live.routes)
  } else if (process.env.HR_REGRESSION) {
    await verifyWeKnora({ desk, page, btn, click, capture, theme: 'dark' })
  } else {
    await shots('01-组织概览')
    await click('进入组织结构')
    const dept = desk.locator('[data-dept]').filter({ hasText: '交易部' }).first()
    await dept.waitFor()
    await shots('02-组织结构')
    await dept.click()
    await desk.locator('.px-kpis').waitFor()
    await click('组织结构')
    await desk.locator('[data-member]').first().waitFor()
    assert.equal(await desk.locator('[data-member]').count(), 14)
    await shots('03-部门成员')
    const m = desk.locator('[data-member]').first(),
      name = await m.locator('strong').innerText()
    await m.click()
    await desk.locator('.px-id').waitFor()
    assert.equal(await desk.locator('.px-id h2').innerText(), name)
    await desk.locator('.es-topics').waitFor()
    await shots('04-员工画像')
    await desk.locator('.es-topics button').first().click()
    await desk.locator('.es-proof').waitFor()
    await capture('04-经历依据')
    await desk.locator('.es-topics button').first().click()
    await click('异动')
    await desk.locator('.es-timeline .es-list').waitFor()
    await click('主职')
    await desk.locator('.es-material').scrollIntoViewIfNeeded()
    await shots('04-工作与奖惩')
    await desk.locator('.es-layout article').last().scrollIntoViewIfNeeded()
    await shots('04-部门与节奏')
    await desk.locator('main').evaluate((e) => (e.scrollTop = 0))
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 820))
    await shots('04-窄窗')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1720, 1080))
    await click('关键历练')
    await desk.locator('.px-id').waitFor()
    await click('返回交易部')
    await desk.locator('[data-member]').nth(1).click()
    await desk.locator('.es-topics').waitFor()
    assert.notEqual(await desk.locator('.px-id h2').innerText(), name)
    assert.equal(await desk.locator('.es-proof').count(), 0)
    const review = desk.locator('.es-layout article').filter({ hasText: '360° 测评' })
    await review.scrollIntoViewIfNeeded()
    await review.getByRole('button', { name: '工作能力' }).click()
    assert.match(await review.innerText(), /均分/)
    await shots('04-分项测评')
    await click('传统看板')
    assert.equal(await desk.locator('.es-layout,.hw-chat,.px-gen,textarea').count(), 0)
    await click('传统看板')
    await desk.locator('.es-topics').waitFor()
    await click('返回交易部')
    await click('工时投入')
    await desk.locator('[data-hours-member]').first().waitFor()
    await shots('05-工时投入')
    await ask('哪些员工周工时较长？')
    assert.ok((await desk.locator('[data-hours-member]').count()) === 7)
    await ask('哪些员工工时较短？')
    assert.equal(await desk.locator('[data-hours-member]').count(), 7)
    await ask('按人员看工时热力图')
    await desk.locator('[data-heat=true]').waitFor()
    await shots('06-工时热力图')
    await desk.locator('[data-hours-member]').first().click()
    await desk.locator('.px-id').waitFor()
    await click('返回交易部')
    await desk.locator('[data-heat=true]').waitFor()
    await ask('部门工作饱和度怎么样？')
    assert.match(await desk.locator('.hw-chat strong').innerText(), /无法判断/)
    await click('传统看板')
    assert.equal(await desk.locator('textarea,.px-ai,.hw-ai').count(), 0)
    await click('传统看板')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 820))
    await click('概览')
    await capture('窄窗-概览')
    await click('组织结构')
    await capture('窄窗-组织结构')
    await click('分析人群')
    await click('有资格登记')
    await click('应用筛选')
    await desk.locator('[data-member]').first().waitFor()
    const size = await desk.locator('[data-member]').count()
    assert.ok(size > 0 && size < 14)
    assert.match(await desk.locator('.wk-scope').first().innerText(), new RegExp(size + ' 人'))
    console.log('PASS department filter and roster count', size)
  }
  }
} catch (e) {
  if (out && page && !privateRoster && process.env.HR_LAYOUT !== 'engine') await page.screenshot({ path: join(out, 'diagnostic.png') }).catch(() => {})
  throw e
} finally {
  try {
    await app
      ?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
      .catch(() => {})
    await app?.close().catch(()=>{})
    await release?.()
    await live?.dispose()
  } finally {
    await rm(folder, { force: true, recursive: true, maxRetries: 4 })
  }
}
