import assert from 'node:assert/strict'
import { intent, topicsKey } from '../src/hours.ts'

export async function verifyHours({ page, desk, click, btn, capture, theme }) {
  const label = 'Desktop-' + theme + '组织工时-'
  const input = desk.getByRole('textbox', { name: '输入画像问题' })
  const flags = desk.locator('[data-hours]')
  async function ask(text) {
    assert.ok(intent(text))
    await input.fill(text)
    await input.press('Enter')
    assert.equal(await input.inputValue(), '')
  }
  async function check(n) {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    assert.equal(await desk.getAttribute('data-dark'), String(theme === 'dark'))
    const bad = await flags
      .locator(
        '.hw-body,.hw-stats,.hw-top,.hw-tabs,.hr-content,.hw-chart,.hw-ring-row,.hw-groups,.hw-ai,.hw-heat,.hw-compare,.hw-chat,.ribbon-body',
      )
      .evaluateAll((nodes) =>
        nodes.filter((el) => el.scrollWidth > el.clientWidth + 2).map((el) => el.className),
      )
    assert.deepEqual(bad, [], n + ' overflow')
    await capture(label + n)
  }
  if (await btn('恢复默认').isVisible()) await click('恢复默认')
  await click('新建对话')
  await desk.locator('.hw-bars').waitFor()
  assert.equal(await desk.locator('.identity').count(), 0)
  assert.equal(await desk.locator('.hw-tools,.hw-tool').count(), 7)
  assert.equal(await desk.locator('.hw-suggestions button').count(), 4)
  assert.match(await desk.locator('.hw-ai').innerText(), /8.58/)
  assert.match(await desk.locator('.hw-stats').innerText(), /235/)
  await check('01')
  await input.fill('保留工时草稿')
  await click('智询')
  await click('每日人均工时 AI 解读')
  await desk.locator('.hw-compare').waitFor()
  assert.equal(await input.inputValue(), '保留工时草稿')
  assert.match(await desk.locator('.hw-compare').innerText(), /26 分钟/)
  await check('02')
  await click('把每日工时换成热力图')
  assert.equal(await input.inputValue(), '保留工时草稿')
  assert.equal(await desk.locator('.hw-cells button').count(), 11)
  assert.equal(await desk.locator('.hw-cells b').innerText(), '—')
  await check('03')
  await ask('保留热力图，再加一张每天的平均下班时间趋势图。')
  await desk.locator('[data-visual=end]').waitFor()
  assert.equal(await desk.locator('.hw-heat').count(), 1)
  await check('04')
  await click('添加分析')
  await click('每日平均下班时间')
  assert.equal(await desk.locator('[data-visual=end]').count(), 1)
  await ask('结合人员配置，比较交付组和运行组的人数与工时。')
  await desk.locator('.hw-details').waitFor()
  assert.match(await desk.locator('.hw-details').innerText(), /20 人/)
  assert.match(await desk.locator('.hw-cross').innerText(), /1\.2 小时/)
  await check('05')
  await click('统计口径')
  await desk.locator('.hw-scope').waitFor()
  await page.keyboard.press('Escape')
  await click('保存为专题')
  await desk.locator('.hw-topic').first().waitFor()
  await click('恢复默认')
  await desk.locator('.hw-bars').waitFor()
  await desk.locator('.hw-topic').first().waitFor()
  assert.match(await desk.locator('.hw-toast').innerText(), /已保存/)
  await check('06')
  const snapshot = await page.evaluate((key) => localStorage.getItem(key), topicsKey)
  assert.ok(snapshot && !snapshot.includes('工时') && !snapshot.includes('运营支持部'))
  await desk.locator('.hw-topic').first().click()
  await desk.locator('.hw-cross').waitFor()
  await ask('保存两组对比专题，再恢复默认画像。')
  assert.equal(await desk.locator('.hw-topic').count(), 1)
  await click('返回首页')
  await click('组织画像')
  await click('工时投入')
  await click('我的专题')
  await desk.locator('.hw-topic').first().click()
  assert.equal(await desk.locator('.hw-details').count(), 1)
  await click('传统看板')
  assert.equal(await desk.locator('[data-hours],textarea,.hw-body,.hw-popup').count(), 0)
  await click('传统看板')
  await desk.locator('.hw-details').waitFor()
  await click('恢复默认')
  await click('新建对话')
  await click('切换图表')
  await click('按星期展示热力图')
  await click('切回折线图')
  await desk.locator('[data-visual=hours]').waitFor()
  await desk.locator('[data-visual=hours] g[role=button]').nth(6).press('Enter')
  assert.match(await desk.locator('.hw-day').innerText(), /22 条有效记录/)
  await click('关闭当日记录')
  await click('AI 作息分析')
  await desk.locator('[data-visual=start]').waitFor()
  await desk.locator('[data-visual=end]').waitFor()
  await click('AI 工时对比')
  assert.match(await desk.locator('.hw-ai h2').innerText(), /1\.2 小时/)
  await click('AI 交叉分析')
  await desk.locator('.hw-cross').waitFor()
  await click('恢复默认')
  await click('新建对话')
  await input.fill('分析去年工资')
  await input.press('Enter')
  await desk.getByRole('alert').waitFor()
  await click('新建对话')
  if (theme === 'dark') {
    const session = await page.context().newCDPSession(page)
    try {
      for (const w of [1440, 1280, 1024, 820]) {
        await session.send('Emulation.setDeviceMetricsOverride', {
          width: w,
          height: 840,
          deviceScaleFactor: 1,
          mobile: false,
        })
        await check('width-' + w)
      }
    } finally {
      await session.send('Emulation.clearDeviceMetricsOverride')
      await session.detach()
    }
  }
  console.log(
    'PASS Windows hours canvas',
    theme,
    'six states, persistence, drill-down, scope, board and recovery',
  )
}
