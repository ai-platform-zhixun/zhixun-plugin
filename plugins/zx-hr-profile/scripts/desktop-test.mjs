// The only UI under test is the Windows installer payload. Never launch a separate browser.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { realpath, mkdtemp, rm, mkdir } from 'node:fs/promises'
import { resolve, dirname, basename, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { verifyWeKnora } from './weknora-desktop.mjs'
import { verifyHours } from './hours-desktop.mjs'
import { chromium } from 'playwright-core'
import { dimensions, names, prompts, questionsFor } from '../src/model.ts'

assert.equal(process.platform, 'win32')
const [checkout, input, expected] = process.argv.slice(2)
assert.ok(checkout && input && expected, 'Specify the RC2 checkout, installer and SHA256')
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
const profile = await mkdtemp(join(dir, 'dce-preview-acceptance-hr-'))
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
try {
  runner = spawn(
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
  runner.stderr.on('data', (data) => {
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
    assert.ok(runner.exitCode === null, 'Desktop exited before startup')
    if (
      await fetch(address + '/json/version', { signal: AbortSignal.timeout(800) }).then(
        (r) => r.ok,
        () => false,
      )
    )
      break
    await wait(400)
  }
  assert.ok(output.toLowerCase().includes(expected.toLowerCase()))
  assert.match(output, /started with Electron PID/)
  console.log('PASS installer digest and isolated Electron startup')
  // The main Electron window stays blank until the local welcome action completes.
  let skipped = false
  for (let i = 0; i < 120; i++) {
    assert.equal(runner.exitCode, null)
    const targets = await fetch(address + '/json/list').then((r) => r.json())
    if (skipped && targets.some((t) => t.url.startsWith('dsh-app://app/'))) break
    const welcome = targets.find((t) => t.type === 'page' && t.url.includes('/welcome.html'))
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
  console.log('PASS local preview entry')
  desktop = await chromium.connectOverCDP(address, { timeout: 30000 })
  for (let i = 0; i < 90 && !page; i++) {
    for (const target of desktop.contexts().flatMap((c) => c.pages())) {
      if (
        target.url().startsWith('dsh-app://app/') &&
        (await target
          .locator('.dsh-wt_publishedDrawer')
          .count()
          .catch(() => 0))
      )
        page = target
    }
    if (!page) await wait(350)
  }
  assert.ok(page && skipped, 'Missing isolated local desktop workspace, preview entry clicked=' + skipped)
  page.setDefaultTimeout(8000)
  const drawer = page.locator('.dsh-wt_publishedDrawer')
  const entry = drawer.getByRole('button', { name: /人力画像工作台|People Insights/ })
  const toggle = drawer.locator('.dsh-wt_publishedToggle[aria-expanded="false"]')
  if (await toggle.isVisible()) await toggle.click()
  const more = drawer.getByRole('button', { name: /更多工作台|More workbenches/ })
  if (!(await entry.isVisible()) && (await more.isVisible())) await more.click()
  await entry.waitFor()
  assert.equal(await entry.count(), 1)
  await entry.click()
  const desk = page.locator('.zx-hr')
  await desk.waitFor()
  await page.locator('[data-sidebar-collapsed][style*="--dsh-windows-sidebar-width"]').first().waitFor()
  const btn = (name) => desk.getByRole('button', { name, exact: true })
  const click = async (name) => btn(name).click()
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  console.log('PASS Windows RC2 drawer and main panel', expected)
  for (const theme of ['light', 'dark']) {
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
        await verifyWeKnora({page,desk,click,btn,capture,theme})
        continue
      }
      await desk.getByRole('main', { name: label }).waitFor()
      assert.equal(await desk.getByRole('dialog').count(), 0)
      assert.equal(await desk.locator('.ribbon-tabs button').count(), 2)
      assert.equal(await desk.locator('.hr-canvas .hr-dimensions button').count(), sections.length + 2)
      assert.equal(await desk.locator('.who h2').innerText(), names[kind])
      const identity = desk.locator('.identity')
      await identity.waitFor()
      assert.equal(await identity.locator('.hr-stat').count(), 2)
      assert.ok(
        await identity.evaluate((el) => {
          const area = el.closest('.hr-content')
          const padding = parseFloat(getComputedStyle(area).paddingTop)
          if (area.clientWidth - 2 * padding <= 930)
            return (
              el.getBoundingClientRect().bottom <=
              area.querySelector('.hr-canvas').getBoundingClientRect().top
            )
          const first = el.getBoundingClientRect()
          area.scrollTop = area.scrollHeight
          const offset = el.getBoundingClientRect().top - first.top
          area.scrollTop = 0
          return Math.abs(area.clientHeight - 2 * padding - first.height) < 2 && Math.abs(offset) < 2
        }),
        'profile fills the work area or sits above narrow charts',
      )
      const features = desk.getByRole('navigation', { name: '画像功能' })
      assert.equal(await features.getByRole('button').first().innerText(), '智询')
      assert.equal(await btn('概览').getAttribute('aria-pressed'), 'true')
      await click('智询')
      assert.equal(await desk.locator('.hr-rail').isVisible(), false)
      await click('智询')
      await desk.locator('.hr-rail').waitFor()
      for (const action of ['AI 趋势', 'AI 对比']) {
        const org = kind === '组织'
        const actionName = org ? (action === 'AI 趋势' ? 'AI 作息分析' : 'AI 工时对比') : action
        await click(org && action === 'AI 对比' ? actionName : action)
        assert.equal(await btn(actionName).getAttribute('aria-pressed'), 'true')
        assert.equal(
          await btn(kind === '组织' ? '工时投入' : '工作投入').getAttribute('aria-pressed'),
          'true',
        )
        if (org) {
          await desk.locator('.hw-groups').waitFor()
          if (action === 'AI 趋势') assert.equal(await desk.locator('.hw-chart[data-extra=true]').count(), 2)
          else assert.match(await desk.locator('.hw-ai h2').innerText(), /1\.2 小时/)
          continue
        }
        await desk.locator('.hr-series').first().waitFor()
        if (action === 'AI 对比') assert.equal(await desk.locator('.hr-series').count(), 2)
        await capture('Desktop-' + theme + kind + action)
      }
      await click('AI 总结')
      for (const section of sections) {
        await click('概览')
        const toggle = btn(section + ' AI 解读')
        const draft = desk.getByRole('textbox', { name: '输入画像问题' })
        await draft.fill('保留这条草稿')
        if (section === sections[0]) await click('智询')
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
        await toggle.click()
        assert.equal(await btn('概览').getAttribute('aria-pressed'), 'true')
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
        assert.equal(await desk.locator('.hr-reading').count(), 1)
        const linked = desk.locator('.hr-linked')
        await linked.waitFor()
        assert.equal(await linked.getAttribute('aria-label'), section + '解读')
        assert.deepEqual(
          await desk.locator('.ai-starter').allTextContents(),
          questionsFor(kind, section).map((q) => q.question),
        )
        if (section === sections.at(-1)) await capture('Desktop-' + theme + kind + '智询联动')
        if (await btn('全部显示').isVisible()) await btn('全部显示').click()
        await desk.locator('.hr-linked[aria-busy="false"]').waitFor()
        assert.equal(await linked.locator('p').innerText(), await desk.locator('.hr-reading p').innerText())
        assert.equal(await draft.inputValue(), '保留这条草稿')
        assert.equal(await desk.locator('.hr-turn').count(), 0)
        await toggle.click()
        assert.equal(await desk.locator('.hr-reading,.hr-linked').count(), 0)
        await toggle.press('Enter')
        await click('查看' + section + '详情')
        assert.equal(await btn(section).getAttribute('aria-pressed'), 'true')
      }
      for (const dim of ['概览', '全部信息', ...sections]) {
        await click(dim)
        assert.equal(await btn(dim).getAttribute('aria-pressed'), 'true')
        if (dim === '工时投入') {
          await verifyHours({ page, desk, click, btn, capture, theme })
          continue
        }
        assert.equal(await desk.locator('.hr-summary').count(), dim === '全部信息' ? sections.length + 1 : 1)
        if (dim !== '全部信息' && dim !== '概览') {
          const tools = features.getByRole('button')
          assert.equal(await tools.count(), 4)
          const original = await desk.locator('.hr-summary h2').innerText()
          for (const index of [2, 3]) {
            await tools.nth(index).click()
            assert.equal(await btn(dim).getAttribute('aria-pressed'), 'true')
            assert.notEqual(await desk.locator('.hr-summary h2').innerText(), original)
            await click('AI 总结')
            assert.equal(await desk.locator('.hr-summary h2').innerText(), original)
          }
        }
        assert.ok(await desk.locator('.hr-content [data-visual]').count(), dim)
        const bad = await desk
          .locator(
            '.hr-dimensions,.hr-content,.hr-card,.hr-grid,.ribbon-tabs,.ribbon-body,.hr-summary,.identity,.hr-rail',
          )
          .evaluateAll((items) =>
            items.filter((el) => el.scrollWidth > el.clientWidth + 2).map((el) => el.className),
          )
        assert.deepEqual(bad, [])
        if (dim === '全部信息' || dim === '工时投入') await capture('Desktop-' + theme + kind + dim)
      }
      await click('传统看板')
      assert.equal(await desk.locator('.ribbon-body,.ai-panel,.hr-summary,textarea').count(), 0)
      assert.ok(await desk.locator('.hr-content [data-visual]').count())
      await capture('Desktop-' + theme + kind + '传统看板')
      await click('传统看板')
      assert.equal(await btn(sections.at(-1)).getAttribute('aria-pressed'), 'true')
      await click('全部信息')
      for (const dim of sections) {
        await click('全部信息')
        await click(prompts[dim][0])
        if (dim === '工时投入') {
          await desk.locator('.hw-suggestions').waitFor()
          await click('部门上下班时间有什么变化？')
          assert.equal(await desk.locator('.hw-chart[data-extra=true]').count(), 2)
          await click('恢复默认')
          await click('新建对话')
          continue
        }
        await desk.locator('.hr-turn').waitFor()
        assert.equal(await btn(dim).getAttribute('aria-pressed'), 'true')
        const suggestions = desk.locator('.ai-starter')
        const list = questionsFor(kind, dim)
        assert.deepEqual(
          await suggestions.allTextContents(),
          list.slice(1).map((item) => item.question),
        )
        await click(list[1].question)
        assert.equal(await desk.locator('.hr-summary h2').innerText(), list[1].focus.title)
        await click('新建对话')
        assert.deepEqual(
          await suggestions.allTextContents(),
          list.map((item) => item.question),
        )
      }
      const input = desk.getByRole('textbox', { name: '输入画像问题' })
      await input.fill('天气')
      await input.press('Enter')
      await desk.getByRole('alert').waitFor()
      assert.equal(await input.inputValue(), '天气')
      await input.fill(kind === '组织' ? '部门工作时长' : '获得哪些奖项')
      await input.press('Enter')
      assert.equal(await btn(kind === '组织' ? '工时投入' : '成就信息').getAttribute('aria-pressed'), 'true')
      await click(kind === '组织' ? '工时投入' : '工作投入')
      await desk.locator('.hr-log summary').click()
      assert.equal(await desk.locator('.hr-log tbody tr').count(), 11)
      await input.fill('保留在当前对象')
      const other = kind === '组织' ? '员工' : '组织'
      await click('返回首页')
      await click(other + '画像')
      await desk.getByRole('main', { name: other + '画像' }).waitFor({timeout:22000})
      assert.equal(await input.inputValue(), '')
      assert.equal(await btn('概览').getAttribute('aria-pressed'), 'true')
      const session = await page.context().newCDPSession(page)
      try {
        await session.send('Emulation.setDeviceMetricsOverride', {
          width: 1024,
          height: 800,
          deviceScaleFactor: 1,
          mobile: false,
        })
        await desk.locator('.hr-content').waitFor()
        await capture('Desktop-' + theme + other + '1024')
        assert.equal(
          await desk.locator('.hr-content').evaluate((el) => el.scrollWidth > el.clientWidth + 2),
          false,
        )
      } finally {
        await session.send('Emulation.clearDeviceMetricsOverride')
        await session.detach()
      }
      await click('返回首页')
      console.log('PASS', theme, label, 'both modes', sections.join(' '), 'questions, range')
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
  if (runner && runner.exitCode === null) {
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
