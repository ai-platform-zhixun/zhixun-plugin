// The only UI under test is the Windows installer payload. Never launch a separate browser.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, realpath, mkdtemp, rm, mkdir, readFile } from 'node:fs/promises'
import { resolve, dirname, basename, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { verifyWeKnora } from './weknora-desktop.mjs'
import { verifyHours } from './hours-desktop.mjs'
import { chromium } from 'playwright-core'
import { dimensions, names, prompts, questionsFor } from '../src/model.ts'

assert.equal(process.platform, 'win32')
const [checkout, input, expected, mode, installed] = process.argv.slice(2)
assert.ok(checkout && input && expected, 'Specify the RC2 checkout, installer and SHA256')
assert.ok(mode === undefined || mode === '--bundled-local' || mode === '--bundled-installed', 'Unknown desktop acceptance mode')
assert.equal(!!installed, mode === '--bundled-installed', 'Specify the installation directory only for --bundled-installed')
const bundledLocal = mode !== undefined
const root = await realpath(checkout),
  installer = await realpath(input)
assert.equal(basename(installer), 'DCE SUPER HARNESS.exe')
const digest = createHash('sha256')
for await (const block of createReadStream(installer)) digest.update(block)
assert.equal(digest.digest('hex'), expected.toLowerCase())
const dir = dirname(installer)
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
await new Promise((done) => listener.close(done))
const address = 'http://127.0.0.1:' + port
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/KEY|TOKEN|SECRET|PASSWORD|^DSH_|^NODE_OPTIONS$|^ELECTRON_RUN_AS_NODE$/i.test(key),
  ),
)
const live = process.env.HR_LIVE === '1'
assert.ok(!bundledLocal || !live, 'The bundled data check runs without a model')
if (live) {
  assert.ok(process.env.MIMO_API_KEY, 'Missing development key')
  env.MIMO_API_KEY = process.env.MIMO_API_KEY
}
const profile = await mkdtemp(join(dir, 'dce-preview-acceptance-hr-'))
let bundledData, bundledDigest
let runner,
  desktop,
  exited,
  page,
  output = ''
async function capture(label) {
  if (!process.env.HR_EVIDENCE || !page) return
  await mkdir(process.env.HR_EVIDENCE, { recursive: true })
  await page.screenshot({ path: join(process.env.HR_EVIDENCE, label + '.png'), animations: 'disabled' })
}
async function launchBundledInstaller() {
  const windows = process.env.SystemRoot
  assert.ok(windows, 'Windows system directory is required')
  const system = join(windows, 'System32')
  const home = join(profile, 'empty-home')
  await mkdir(home)
  const clean = { SystemRoot: windows, WINDIR: windows, Path: [system, windows].join(';'), USERPROFILE: home,
    HOME: home, APPDATA: home, LOCALAPPDATA: home, TEMP: home, TMP: home,
    PATHEXT: '.COM;.EXE;.BAT;.CMD', COMSPEC: join(system, 'cmd.exe') }
  assert.throws(
    () => execFileSync(join(system, 'where.exe'), ['python.exe'], { cwd: home, env: clean, windowsHide: true, stdio: 'pipe' }),
    { status: 1 },
  )
  const program = installed ? await realpath(installed) : profile
  await assert.rejects(access(join(program, 'local-data')), { code: 'ENOENT' })
  if (!installed) {
    const extractor = join(root, 'apps', 'desktop', '.desktop-build', 'preview-tools', 'win-x64', '7za.exe')
    try {
      execFileSync(extractor, ['x', '-y', '-bd', '-bb0', '-o' + profile, installer],
        { timeout: 240000, windowsHide: true, stdio: 'pipe' })
    } catch (error) {
      if (error.status !== 1 || !String(error.stdout).includes('There are data after the end of archive')
        || /\berror(?:s)?:/iu.test(String(error.stdout) + String(error.stderr))) throw error
    }
  }
  const bundle = join(program, 'resources', 'zhixun-hr-profile')
  const manifest = JSON.parse(await readFile(join(bundle, 'manifest.json'), 'utf8'))
  bundledData = join(bundle, 'data', 'engine', 'hr-data.duckdb')
  assert.equal(createHash('sha256').update(await readFile(join(bundle, 'data', 'engine', 'hr-profile.duckdb'))).digest('hex'), manifest.profileSha256)
  bundledDigest = createHash('sha256').update(await readFile(bundledData)).digest('hex')
  assert.equal(bundledDigest, manifest.sha256)
  const python = join(bundle, 'data', 'python', 'python.exe')
  const versions = execFileSync(python, ['-IB', '-c', [
    'import duckdb,json,pathlib,sys',
    'assert pathlib.Path(duckdb.__file__).is_relative_to(pathlib.Path(sys.prefix))',
    'print(json.dumps([sys.version.split()[0],duckdb.__version__]))',
  ].join('\n')], { cwd: home, env: clean, windowsHide: true, encoding: 'utf8' })
  assert.deepEqual(JSON.parse(versions), [manifest.python, manifest.duckdb])
  console.log('PASS packaged Python and DuckDB with Windows-only PATH and a fresh profile')
  return spawn(join(program, basename(installer)), [
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port,
  ], { cwd: program, env: clean, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
}
try {
  runner = bundledLocal ? await launchBundledInstaller() : spawn(
    process.execPath,
    [
      '--import',
      'tsx',
      'apps/desktop/scripts/preview-pilot.ts',
      '--installer',
      installer,
      '--preview-root',
      profile,
    ],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...env,
        DSH_TELEMETRY_DISABLED: '1',
        ZHIXUN_MARKET_URL: 'http://127.0.0.1:1',
        DSH_PREVIEW_DEBUG_PORT: String(port),
      },
    },
  )
  exited = once(runner, 'close')
  runner.stdout.on('data', (data) => {
    output += data
  })
  let startupIssue = ''
  runner.stderr.on('data', (data) => {
    if (String(data).includes('does not support isolated release previews')) {
      startupIssue = 'Check the application ID. The offline HR package uses --bundled-local and cannot replace the desktop preview.'
    }
    if (String(data).includes('已有预览在运行')) console.error('已有预览在运行')
    if (/^Error:/m.test(String(data)))
      console.error(
        String(data)
          .split('\n')
          .find((line) => line.startsWith('Error:'))
          ?.replace(/\?.*$/, ''),
      )
  })
  for (let i = 0; i < 200; i++) {
    assert.equal(runner.exitCode, null, startupIssue || 'Desktop exited before startup')
    if (
      await fetch(address + '/json/version', { signal: AbortSignal.timeout(800) }).then(
        (r) => r.ok,
        () => false,
      )
    )
      break
    await wait(400)
  }
  if (!bundledLocal) {
    assert.ok(output.toLowerCase().includes(expected.toLowerCase()))
    assert.match(output, /started with Electron PID/)
  }
  console.log('PASS installer digest and isolated Electron startup')
  // The main Electron window stays blank until the local welcome action completes.
  let skipped = false
  for (let i = 0; i < 120; i++) {
    assert.equal(runner.exitCode, null)
    const targets = await fetch(address + '/json/list').then((r) => r.json())
    const welcome = targets.find((t) => t.type === 'page' && t.url.includes('/welcome.html'))
    if (bundledLocal) {
      assert.ok(!welcome, 'The local HR installer must enter the workspace without the sign-in screen')
      if (targets.some((t) => t.url.startsWith('dsh-app://app/'))) {
        skipped = true
        break
      }
    } else if (skipped && targets.some((t) => t.url.startsWith('dsh-app://app/'))) break
    if (welcome && !skipped) {
      const socket = new WebSocket(welcome.webSocketDebuggerUrl)
      const signal = AbortSignal.timeout(8000)
      try {
        await once(socket, 'open', { signal })
        const expression =
          "window.dshWelcome?.previewSkip === true && !!document.querySelector('#preview-skip')?.offsetWidth && (document.querySelector('#preview-skip').click(), true)"
        const reply = once(socket, 'message', { signal })
        socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression } }))
        skipped = JSON.parse((await reply)[0].data).result?.result?.value === true
      } finally {
        socket.close()
      }
    }
    await wait(300)
  }
  assert.ok(skipped, 'Local desktop preview entry unavailable')
  console.log(bundledLocal ? 'PASS the standalone local workspace opens without sign-in' : 'PASS local preview entry')
  desktop = await chromium.connectOverCDP(address, { timeout: 30000 })
  for (let i = 0; i < 90 && !page; i++) {
    for (const target of desktop.contexts().flatMap((c) => c.pages())) {
      if (
        target.url().startsWith('dsh-app://app/') &&
        (await target
          .locator('.dsh-wt_publishedDrawer,button[aria-label="人力工作台"],button[aria-label="HR workbench"]')
          .count()
          .catch(() => 0))
      )
        page = target
    }
    if (!page) await wait(350)
  }
  assert.ok(page && skipped, 'Missing isolated local desktop workspace, preview entry clicked=' + skipped)
  page.setDefaultTimeout(8000)
  if (process.env.HR_LAYOUT === 'directory') {
    await capture('Desktop-主会话')
    const sizes = await page.evaluate(() => {
      const body = getComputedStyle(document.body)
      return ['--dsh-content-font-size', '--dsh-ui-label', '--dsh-code-font-size', '--dsh-terminal-font-size']
        .map(k => body.getPropertyValue(k).trim())
    })
    console.log('Desktop fonts', ...sizes)
    assert.deepEqual(sizes, ['13px', '13px', '11px', '13px'])
  }
  let groupReads = 0
  if (process.env.HR_LAYOUT === 'entry') {
    page.setDefaultTimeout(40000)
    page.on('request', req => {
      if (!req.url().endsWith('api/zx-hr-profile/v1') || req.method() !== 'POST') return
      const body = req.postDataJSON()
      if (body.path?.length === 0 && !body.op) groupReads++
    })
    console.log('Desktop pre-open HR responses', await page.evaluate(() =>
      performance.getEntriesByType('resource').filter(r => r.name.endsWith('api/zx-hr-profile/v1')).length))
  }
  const native = page.getByRole('navigation', { name: /^(全局面板|Global panels)$/i })
  const drawer = page.locator('.dsh-wt_publishedDrawer')
  const legacy = await drawer.count() > 0
  if (legacy) {
    const toggle = drawer.locator('.dsh-wt_publishedToggle[aria-expanded="false"]')
    if (await toggle.isVisible()) await toggle.click()
    const more = drawer.getByRole('button', { name: /更多工作台|More workbenches/ })
    if (!(await drawer.getByRole('button', { name: /人力画像工作台|People Insights/ }).isVisible()) && await more.isVisible()) await more.click()
  }
  const entry = legacy ? drawer.getByRole('button', { name: /人力画像工作台|People Insights/ })
    : native.getByRole('button', { name: /^(人力工作台|HR workbench)$/i })
  await entry.waitFor()
  assert.equal(await entry.count(), 1)
  await entry.click()
  const desk = page.locator('.zx-hr')
  await desk.waitFor()
  await page.locator('[data-sidebar-collapsed][style*="--dsh-windows-sidebar-width"]').first().waitFor()
  const btn = (name) => desk.getByRole('button', { name, exact: true })
  const click = async (name) => btn(name).click()
  const selectLocal=async()=>{
    const picker=desk.locator('select.px-model:visible,button.px-model:enabled:visible')
    await picker.first().waitFor({timeout:22000})
    if(await desk.locator('select.px-model:visible').count())await desk.locator('select.px-model:visible').selectOption('')
  }
  page.on('response', r => {
    if (!r.url().endsWith('api/zx-hr-profile/v1')) return
    if (process.env.HR_LAYOUT === 'boards') {
      const body = r.request().postDataJSON() ?? {}
      const kind = body.op === 'models' ? 'catalog' : body.employee ? 'employee' :
        body.roster ? 'roster' : Array.isArray(body.path) ? 'level-' + body.path.length : 'other'
      console.log('Profile HTTP', r.status(), kind)
    } else if (!r.ok()) console.log('Profile HTTP', r.status())
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  console.log('PASS Windows RC2 navigation and main panel', expected)
  if (process.env.HR_LAYOUT === 'portrait-v2') {
    await (await import('./portrait-v2-check.mjs')).checkV2({page,out:process.env.HR_EVIDENCE})
    if (bundledLocal) assert.equal(createHash('sha256').update(await readFile(bundledData)).digest('hex'), bundledDigest)
  } else if (process.env.HR_LAYOUT === 'leadership') {
    await (await import('./leadership-check.mjs')).checkLeadership({page,desk:desk.locator('.hr-container:visible'),capture})
  } else if (process.env.HR_LAYOUT === 'conversation-demo') {
    await (await import('./conversation-demo.mjs')).checkDemo({page, desk})
  } else if (process.env.HR_LAYOUT === 'roster-sample') {
    await (await import('./roster-ui-check.mjs')).checkRosterSamples({page,desk:desk.locator('.hr-container:visible'),capture})
  } else if (process.env.HR_LAYOUT === 'profile-height') {
    await (await import('./profile-height-check.mjs')).checkProfileHeight({page, desk:desk.locator('.hr-container:visible'), capture})
  } else if (process.env.HR_LAYOUT === 'executive') {
    await (await import('./executive-check.mjs')).checkExecutive({page, desk:desk.locator('.hr-container:visible'), capture})
    await click('返回花名册')
    await desk.locator('.rg-person').first().waitFor()
    await click('返回首页')
    if (bundledLocal) assert.equal(createHash('sha256').update(await readFile(bundledData)).digest('hex'), bundledDigest)
    console.log('PASS executive view, evidence, organization drill, employee review and directory return')
  } else if (process.env.HR_LAYOUT === 'insight') {
    await (await import('./insight-check.mjs')).checkInsights({page, desk:desk.locator('.hr-container:visible'), capture})
  } else if (process.env.HR_LAYOUT === 'entry') {
    const first = performance.now()
    await click('组织画像')
    const kpis = desk.locator('.ix-kpi').first()
    const waiting = desk.locator('.hr-loading-page')
    const state = await waiting.evaluateAll(([el]) => el && {
      logo: !!el.querySelector('.hr-loading img'),
      text: el.querySelector('.hr-loading')?.textContent,
    })
    if (state) {
      assert.ok(state.logo)
      assert.equal(state.text, '智能生成中……')
      console.log('PASS integrated branded loading')
    }
    await kpis.waitFor()
    console.log('PASS desktop first group ms', Math.round(performance.now()-first))
    assert.equal(await waiting.count(), 0)
    await capture('Desktop-集团洞察')
    await click('返回首页')
    const next = performance.now()
    await click('组织画像')
    await kpis.waitFor()
    console.log('PASS desktop repeated group ms', Math.round(performance.now()-next))
    assert.ok(groupReads <= 1)
    assert.equal(await waiting.count(), 0)
    await click('返回首页')
  } else if (process.env.HR_LAYOUT === 'faces') {
    await (await import('./check-faces.mjs')).checkFaces({page, desk, capture})
  } else if (process.env.HR_LAYOUT === 'directory' || bundledLocal) {
    page.setDefaultTimeout(32000)
    const title = desk.locator('.vw-welcome-intro h1')
    await title.waitFor()
    assert.ok(await title.evaluate(n => parseFloat(getComputedStyle(n).fontSize) <= 30))
    await capture('Desktop-画像首页')
    const firstClick = performance.now()
    await click('员工画像')
    const screen = desk.locator('.register')
    const rows = screen.locator('.rg-person')
    await rows.first().waitFor()
    assert.equal(await rows.count(), 25)
    assert.equal(await rows.first().locator('strong').evaluate(n => getComputedStyle(n).fontSize), '12px')
    console.log('First directory entry', Math.round(performance.now() - firstClick), 'ms')
    const metrics = screen.locator('.rg-metrics button')
    assert.equal(await metrics.count(), 5)
    await capture('Desktop-名册')
    await metrics.nth(3).click()
    await rows.first().waitFor()
    assert.match(await screen.locator('thead').innerText(), /计划轮岗日/)
    await capture('Desktop-轮岗')
    await metrics.first().click()
    await rows.first().waitFor()
    await screen.locator('aside button').filter({ hasText: '集团本部' }).click()
    await screen.locator('aside section button').filter({ hasText: '交易部' }).first().click()
    await rows.first().waitFor()
    await capture('Desktop-部门')
    const code = await rows.first().locator('small').innerText()
    await rows.first().click()
    await click('概览')
    await desk.locator('.px-id').waitFor()
    assert.ok((await desk.locator('.px-id').innerText()).includes(code))
    await click('返回花名册')
    await rows.first().waitFor()
    assert.equal(await rows.first().locator('small').innerText(), code)
    await click('返回首页')
    const reopen = performance.now()
    await click('员工画像')
    await rows.first().waitFor()
    console.log('Reopen directory', Math.round(performance.now() - reopen), 'ms')
    assert.equal(await screen.locator('.hr-loading').count(), 0)
    assert.equal(await rows.count(), 25)
    await click('返回首页')
    console.log('PASS directory, pending rotations, department and employee roundtrip')
    if (bundledLocal) {
      await (await import('./insight-check.mjs')).checkInsights({page, desk:desk.locator('.hr-container:visible'), capture})
      assert.equal(createHash('sha256').update(await readFile(bundledData)).digest('hex'), bundledDigest)
      console.log('PASS the bundled data file remained unchanged')
    }
  } else if (process.env.HR_LAYOUT === 'boards') {
    page.setDefaultTimeout(26000)
    await desk.locator('.vw-welcome-dashboard .donut').waitFor()
    await click('组织画像')
    const screen = desk.locator('.hr-container:visible')
    await screen.locator('.vp-kpis').waitFor()
    await click('传统看板')
    const inspectLayout = async (kind, caption) => {
      await screen.locator('[data-screen=' + kind + ']').waitFor()
      await wait(320)
      assert.equal(await screen.locator('.hr-chat,.qx-tools,.hw-read').count(), 0)
      const bounds = await screen.locator('main').evaluate((m) => [m.clientWidth, m.scrollWidth, m.clientHeight, m.scrollHeight])
      assert.equal(bounds[0], bounds[1], 'Horizontal overflow in ' + kind)
      if (bounds[0] >= 1280 && bounds[2] >= 768) assert.equal(bounds[2], bounds[3], 'Vertical overflow in ' + kind)
      console.log('PASS integrated ' + kind, ...bounds)
      await capture('Desktop-' + caption)
    }
    await inspectLayout('group', '集团')
    await click('交易所本部')
    await inspectLayout('unit0', '本部人员')
    await click('年龄与工作年限')
    await inspectLayout('unit1', '本部年龄')
    await click('学历与专业及人才发展')
    await inspectLayout('unit2', '本部人才')
    await screen.locator('td button').filter({ hasText: '交易部' }).first().click()
    await screen.locator('[data-employee]').first().waitFor()
    await inspectLayout('department', '部门')
    await screen.locator('[data-employee]').first().click()
    await inspectLayout('employee', '员工')
    await click('教育背景')
    await click('返回交易部')
    await screen.locator('[data-screen=department]').waitFor()
    await click('集团整体')
    await screen.locator('[data-screen=group]').waitFor()
    await click('返回首页')
  } else if (process.env.HR_LAYOUT === 'network') {
    page.setDefaultTimeout(30000)
    await click('组织画像')
    await click('组织结构')
    const screen = desk.locator('.hr-container:visible')
    await screen.locator('.org-branch:nth-child(3) [data-member]').first().waitFor()
    await click('只看正副职')
    assert.equal(await screen.locator('.org-staff').count(), 0)
    await click('全体成员')
    await capture('Desktop-组织网络')
    await screen.locator('.org-staff [data-member]').first().click()
    await btn('返回组织画像').waitFor()
    await click('返回组织画像')
    await click('工时投入')
    await click('年内出差次数')
    const peer = screen.locator('[data-card=compare]')
    await screen.locator('[data-area="同级组织比较"] .ot-note').filter({hasText:'年内出差次数'}).waitFor()
    await capture('Desktop-同级投入')
    await peer.getByRole('button',{name:/热力图/}).first().click()
    assert.equal(await peer.getAttribute('data-mode'),'heat')
    await click('组织结构')
    await screen.locator('[data-dept]').filter({hasText:'交易部'}).first().click()
    await screen.locator('.px-path').waitFor()
    await click('工时投入')
    await screen.locator('[data-hours-member]').first().waitFor()
    await click('高于中位数')
    await capture('Desktop-人员投入')
    assert.equal(await peer.count(), 0)
    assert.equal(errors.length,0)
    await click('返回首页')
    console.log('PASS parallel branches, employee return, peer card switch and department workload')
  } else if(process.env.HR_LAYOUT==='1'){
    await desk.locator('.vw-welcome-dashboard .donut').waitFor()
    await click('组织画像')
    const screen=desk.locator('.hr-container:visible')
    await click('概览')
    await screen.locator('.vp-kpis').waitFor({timeout:24000})
    const assertRing=async()=>{
      const rings=screen.locator('.vp-pie canvas')
      await rings.first().waitFor()
      assert.equal(await rings.count(),2)
      assert.ok(await rings.evaluateAll(nodes=>nodes.every(n=>n.clientWidth>=80&&n.clientWidth===n.clientHeight)))
    }
    await assertRing()
    await capture('Desktop-概览')
    await click('传统看板')
    for(const dark of [true,false]){
      await page.evaluate(v=>document.body.toggleAttribute('data-ds-dark-theme',v),dark)
      await wait(360)
      await screen.locator('[data-screen=group] .bd-donut canvas').first().waitFor()
      assert.ok(await screen.locator('.bd-plot canvas').count()>=9)
      assert.equal(await screen.locator('.hr-chat,.qx-tools,.hw-read').count(),0)
      await capture('Desktop-看板-'+(dark?'深色':'浅色'))
    }
    await click('传统看板')
    await click('显示资格与测评')
    assert.equal(await screen.locator('.vp-matrix button').count(),4)
    await click('组织结构')
    await screen.locator('[data-dept]').first().waitFor({timeout:23000})
    await click('组织能力')
    await screen.locator('[data-card=coverage] .vp-matrix').waitFor()
    await click('工时投入')
    await click('每日人均工时 作息时间带')
    await screen.locator('.vp-band').waitFor()
    await wait(1200)
    assert.equal(await screen.locator('.hw-chat,.px-result,.iq-running').count(),0)
    console.log('PASS integrated charts, roster navigation, on-demand inference and themes')
    await click('返回首页')
  } else for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme })
    // The local profile may use a fixed app preference. Exercise the same renderer attribute used by RC2.
    await page.evaluate((dark) => document.body.toggleAttribute('data-ds-dark-theme', dark), theme === 'dark')
    await desk.locator('.vw-gallery-shell[data-preview-theme=' + theme + ']').waitFor()
    for (const [kind, sections] of Object.entries(dimensions)) {
      const label = kind + '画像'
      await btn(label).hover()
      await desk.getByText(kind + '全景画像', { exact: true }).waitFor()
      assert.equal(await desk.locator('.titleRow span').count(), 0)
      await capture('Desktop-' + theme + kind + '首页')
      await click(label)
      if(kind==='组织'){
        const screen = desk.locator('.hr-container:visible')
        const button = name => screen.getByRole('button', {name,exact:true})
        await button('进入组织结构').click({timeout:22000})
        await screen.locator('[data-dept]').filter({hasText:'交易部'}).first().click({timeout:22000})
        await button('工时投入').click({timeout:22000})
        const people = screen.locator('[data-hours-member]')
        await people.first().waitFor({timeout:22000})
        assert.equal(await people.count(),14)
        await button('日班热力图').click()
        const person = await people.first().locator('strong').innerText()
        await people.first().click()
        await screen.locator('.px-id').waitFor({timeout:22000})
        assert.equal(await screen.locator('.px-id h2').innerText(),person)
        await screen.locator('.es-topics').waitFor()
        assert.equal(await screen.locator('.es-topics button').count(),3)
        await capture('Desktop-'+theme+'员工概览')
        await screen.locator('.es-topics button:enabled').first().click()
        await screen.locator('.es-proof').waitFor()
        await screen.locator('.es-topics button[aria-expanded=true]').click()
        if(live && theme==='light'){
          const staffPicker=screen.getByRole('combobox',{name:'选择画像模型'})
          await staffPicker.selectOption(JSON.stringify(['mimo-token-plan','mimo-v2.6-flash']))
          await button('AI 生成画像').click()
          const completion=screen.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first()
          await completion.waitFor({timeout:165000})
          if(!(await screen.locator('.px-result').count())){
            console.log('employee retry',await screen.locator('.hw-chat strong').innerText())
            await button('重新生成').click()
            await completion.waitFor({timeout:165000})
          }
          assert.equal(await screen.locator('.es-observation').count(),2,await screen.locator('.hw-chat strong').innerText())
          assert.match(await screen.locator('.px-result').getAttribute('data-generated'),/mimo-v2.6-flash/i)
          await screen.locator('.es-observation summary').first().click()
          await capture('Desktop-员工AI解读')
          console.log('PASS integrated employee model and source')
        }
        await button('返回交易部').click()
        await screen.locator('[data-heat=true]').waitFor()
        await button('返回首页').click()
        await click(label)
        console.log('PASS',theme,'tree, roster, heatmap, person and return')
        // Wait for the real overview, not merely the model picker on another screen.
        const reconnect=btn('重新连接')
        await screen.locator('.px-kpis').or(reconnect).first().waitFor({timeout:22000})
        assert.equal(await reconnect.isVisible(),false,'Group should load without manual retries')
        console.log('PASS group re-entry without manual retry',theme)
        if(live && theme==='light'){
          const models=desk.getByRole('combobox',{name:'选择画像模型'})
          await models.waitFor({timeout:25000})
          const opts=await models.locator('option').evaluateAll(items=>items.map(i=>i.value))
          const choose=async model=>models.selectOption(JSON.stringify(['mimo-token-plan',model]))
          assert.ok(opts.includes(JSON.stringify(['mimo-token-plan','mimo-v2.6-pro'])))
          await choose('mimo-v2.6-pro')
          await choose('mimo-v2.6-flash')
          await click('AI 生成画像')
          await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor({timeout:165000})
          if (!(await desk.locator('.px-result').count())) {
            console.log('organization retry',await desk.locator('.hw-chat strong').innerText())
            assert.ok(await desk.locator('.px-kpis').count())
            await capture('Desktop-组织生成待重试')
            await click('重新生成')
            await desk.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first().waitFor({timeout:165000})
          }
          assert.equal(await desk.locator('.px-result').count(),1,await desk.locator('.hw-chat strong').innerText())
          assert.match(await desk.locator('.px-result').getAttribute('data-generated'),/mimo-v2.6-flash/i)
          await capture('Desktop-实机模型')
          await click('应用到画布')
          assert.ok(await desk.locator('[data-card]').count())
          await click('恢复默认')
          console.log('PASS integrated desktop model, evidence and render')
          await click('工时投入')
          const toolbar=screen.locator('.profile-ribbon [role=tabpanel]')
          assert.ok(await toolbar.evaluate(e=>e.offsetHeight===80 && e.scrollWidth<=e.clientWidth+1))
          const waitForResult=async()=>{
            const result=screen.locator('.px-result,.hw-chat .px-retry:not(:has-text("停止生成"))').first()
            await result.waitFor({timeout:165000})
            if (!await screen.locator('.px-result').count()){
              console.log('work retry',await screen.locator('.hw-chat strong').innerText())
              await click('重新生成')
              await result.waitFor({timeout:165000})
            }
            assert.equal(await screen.locator('.px-result').count(),1,await screen.locator('.hw-chat strong').innerText())
          }
          const input=screen.getByRole('textbox',{name:'输入画像问题'})
          await input.fill('AI 总结')
          await input.press('Enter')
          await waitForResult()
          await capture('Desktop-工时主动解读')
          await input.evaluate(input=>{
            const root=input.closest('.hr-container')
            const trace={sizes:[],chart:false,lookup:false}
            const observer=new MutationObserver(()=>{
              if(root.querySelector('[data-query-stage*="WeKnora"]'))trace.lookup=true
              if(root.querySelector('.qx-view[data-computing=true]'))trace.chart=true
              const size=root.querySelector('[data-live-answer]')?.textContent?.length
              if(size&&size!==trace.sizes.at(-1))trace.sizes.push(size)
            })
            observer.observe(root,{childList:true,subtree:true,characterData:true})
            window.profileTrace={observer,trace}
          })
          await input.fill('每日工时较前一个记录日增加最多的前3天，用条形图展示')
          await input.press('Enter')
          await input.evaluate(e=>{if(e.value)throw Error('question not submitted')})
          await waitForResult()
          const trace=await input.evaluate(()=>{const {trace,observer}=window.profileTrace;observer.disconnect();delete window.profileTrace;return trace})
          console.log('Desktop query trace',JSON.stringify(trace))
          assert.ok(trace.lookup && trace.chart && trace.sizes.length>=2,'Expected WeKnora, computed chart and incremental answer')
          console.log('PASS integrated WeKnora streaming answer')
          const query=screen.locator('.qx-view[data-query=day]').first()
          await query.waitFor({timeout:6000})
          const daily=await screen.locator('.wk-log tbody tr').evaluateAll(rows=>rows.map(row=>Number(row.cells[2].textContent)))
          const top=daily.slice(1).map((h,i)=>Number((h-daily[i]).toFixed(2))).sort((a,b)=>b-a).slice(0,3)
          const bars=await query.locator('.qx-row b').allTextContents()
          assert.deepEqual(bars.map(v=>parseFloat(v)),top)
          await capture('Desktop-工时动态分析')
          await query.locator('select').selectOption('table')
          await click('应用到画布')
          assert.equal(await screen.locator('.qx-view[data-preview=false] tbody tr').count(),3)
          await click('撤销')
          assert.equal(await screen.locator('.qx-view').count(),0)
          await click('概览')
          console.log('PASS integrated computed hours verified from daily rows, chart and undo')
        }
        await selectLocal()
        await verifyWeKnora({page,desk,click,btn,capture,theme})
        continue
      }
      const picker=desk.getByRole('textbox',{name:'搜索员工'})
      await picker.waitFor()
      const matches=desk.locator('.rg-person')
      await matches.first().waitFor({timeout:21000})
      const code=await matches.first().locator('small').innerText()
      await picker.fill(code)
      await matches.first().click()
      const employee=btn('切换员工')
      await employee.waitFor({timeout:22000})
      assert.ok((await desk.locator('.px-id').innerText()).includes(code))
      await selectLocal()
      await verifyWeKnora({page,desk,click,btn,capture,theme,employeeOnly:true})
      const seen=new Set()
      for(const [i,key] of sections.entries()){
       await click(key)
       const tiles=desk.locator('[data-card]')
       const count=await tiles.count()
       assert.equal(count,[3,3,2,3,2][i])
       const expand=desk.getByRole('button',{name:'展开推荐问题',exact:true})
       if(await expand.isVisible())await expand.click()
       const before=await desk.locator('.hw-suggestions').innerText()
       assert.ok(!seen.has(before));seen.add(before)
       for(let j=0;j<count;j++){
        const tile=tiles.nth(j)
        await tile.locator('.hw-read').click()
        assert.equal(await tile.getAttribute('data-current'),'true')
        assert.ok((await desk.locator('.hw-chat strong').innerText()).length)
        await tile.locator('.wk-switch button[aria-pressed=false]').first().click()
        await click('撤销')
       }
       if(key==='工作投入')await capture('Desktop-'+theme+'员工投入')
      }
      await click('全部信息')
      assert.equal(await desk.locator('[data-card]').count(),13)
      const question=desk.getByRole('textbox',{name:'输入画像问题'})
      await question.fill('员工面谈提纲')
      await question.press('Enter')
      await desk.locator('.wk-document').waitFor()
      await click('关闭报告')
      await click('传统看板')
      assert.equal(await desk.locator('textarea,.hw-read,.hw-ai,.hw-tool').count(),0)
      await click('传统看板')
      await employee.click()
      await picker.clear()
      await matches.nth(1).click()
      await employee.waitFor({timeout:22000})
      assert.ok(!(await desk.locator('.px-id').innerText()).split(/\s+/).includes(code))
      assert.equal(await desk.locator('.hw-chat').count(),0)
      await click('返回花名册')
      await click('返回首页')
      console.log('PASS',theme,'employee switch, five dimensions, thirteen groups, chart actions and interview')
    }
  }
  await click('返回主会话')
  await desk.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  console.log('PASS return to main session')
} catch (error) {
  await capture('Desktop-failure').catch(() => {})
  throw error
} finally {
  if (bundledLocal && runner && runner.exitCode === null) {
    const session = await desktop?.newBrowserCDPSession().catch(() => undefined)
    await session?.send('Browser.close').catch(() => {})
    for (let i = 0; i < 45 && runner.exitCode === null; i++) await wait(200)
    if (runner.exitCode === null) {
      execFileSync(join(process.env.SystemRoot, 'System32', 'taskkill.exe'),
        ['/PID', String(runner.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    }
  } else if (runner && runner.exitCode === null) {
    const pid = Number(/started with Electron PID (\d+)/.exec(output)?.[1])
    if (Number.isSafeInteger(pid)) {
      const guard =
        "$p=Get-CimInstance Win32_Process -Filter 'ProcessId=" +
        pid +
        ' AND ParentProcessId=' +
        runner.pid +
        "'\n" +
        'if ($p -and $p.Name -eq "DCE SUPER HARNESS.exe" -and $p.ExecutablePath -like "*\\DCE-Preview-*\\DCE SUPER HARNESS.exe")'
      const close = (cmd) =>
        execFileSync('powershell.exe', ['-NoProfile', '-Command', guard + ' { ' + cmd + ' }'], {
          windowsHide: true,
        })
      close('[void](Get-Process -Id ' + pid + ').CloseMainWindow()')
      for (let i = 0; i < 45 && runner.exitCode === null; i++) await wait(200)
      if (runner.exitCode === null) close('Stop-Process -Id ' + pid)
    }
  }
  await desktop?.close().catch(() => {})
  if (exited) await exited
  assert.equal(dirname(await realpath(profile)), dir)
  assert.ok(basename(profile).startsWith('dce-preview-acceptance-hr-'))
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 450 })
}
