import assert from 'node:assert/strict'

export async function verifyWeKnora({ page, desk, click, btn, capture, theme }) {
  const input = desk.getByRole('textbox', { name: '输入画像问题' })
  const org = btn('选择组织')
  const open = async (value) => {
    await click('选择组织')
    await desk.locator('.wk-pop button').filter({ hasText: value }).first().click()
    await org.waitFor({ timeout: 22000 })
    assert.match(await org.innerText(), value)
  }
  const shot = async (n) => {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    await capture('WeKnora-' + theme + '-' + n)
    assert.equal(
      await desk.locator('.hr-content').evaluate((e) => e.scrollWidth > e.clientWidth + 2),
      false,
    )
    assert.doesNotMatch(await desk.innerText(), /运营支持部|交付组|运行组/)
  }
  const ask = async (s) => {
    await input.fill(s)
    await input.press('Enter')
    assert.equal(await input.inputValue(), '')
  }
  await org.waitFor({ timeout: 22000 })
  assert.match(await desk.innerText(), /1532 人/)
  assert.equal(await desk.locator('.wk-cross tbody tr').count(), 5)
  await shot('集团')
  for (const key of ['组织结构', '人员配置', '组织能力', '全部信息', '工时投入']) {
    await click(key)
    assert.equal(await btn(key).getAttribute('aria-pressed'), 'true')
  }
  assert.match(await desk.locator('.hw-stats').innerText(), /39.76/)
  assert.match(await desk.locator('.hw-stats').innerText(), /1531/)
  assert.equal(await desk.locator('.wk-log tbody tr').count(), 11)
  await shot('01')
  await click('每日人均工时 AI 解读')
  await desk.locator('.hw-compare').waitFor()
  await shot('02')
  await click('把每日工时换成热力图')
  assert.equal(await desk.locator('.hw-cells button').count(), 11)
  await shot('03')
  await ask('保留热力图，再加一张每天的平均下班时间趋势图。')
  await desk.locator('[data-visual=end]').waitFor()
  await shot('04')
  await ask('结合人员配置比较工时')
  await desk.locator('.wk-cross').waitFor()
  await shot('05')
  await click('保存专题')
  assert.match(await desk.locator('.hw-toast').innerText(), /已保存/)
  await click('恢复默认')
  await click('我的专题')
  await desk.locator('.hw-topic').first().waitFor()
  await shot('06')
  await desk.locator('.hw-topic').first().click()
  assert.equal(await desk.locator('.wk-log').count(), 0)
  await click('恢复默认')
  await click('传统看板')
  assert.equal(await desk.locator('textarea,.hw-tool,.hw-read,.hw-ai').count(), 0)
  await click('传统看板')
  await input.fill('切换范围清空草稿')
  await open(/集团本部/)
  assert.equal(await input.inputValue(), '')
  await click('组织结构')
  const text = await desk.locator('.hw-stats').innerText()
  for (const n of ['372', '294', '79.03%']) assert.ok(text.includes(n), n)
  await shot('本部')
  await open(/^交易部/)
  assert.match(await desk.locator('.hw-stats').innerText(), /14/)
  await click('工时投入')
  assert.match(await desk.locator('.hw-stats').innerText(), /39.59/)
  await shot('交易部')
  await click('我的专题')
  assert.equal(await desk.locator('.hw-topic').count(), 0)
  await page.keyboard.press('Escape')
  await open(/^集团整体/)
  await click('我的专题')
  await desk.locator('.hw-topic').first().click()
  assert.equal(await desk.locator('.wk-log').count(), 0)
  await desk.getByRole('button', { name: /WeKnora.*刷新/ }).click()
  await org.waitFor({ timeout: 22000 })
  assert.equal(await desk.locator('.wk-log tbody tr').count(), 11)
  await click('返回首页')
  console.log(
    'PASS WeKnora',
    theme,
    'MCP snapshot, four dimensions, six states, scope, board, refresh and topic isolation',
  )
}
