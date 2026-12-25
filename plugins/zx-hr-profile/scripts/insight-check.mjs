import assert from 'node:assert/strict'
export async function checkInsights({ page, desk, capture, app }) {
  assert.ok(
    process.env.HR_SAMPLE && process.env.HR_DEPT,
    'Set HR_SAMPLE and HR_DEPT to a simulated employee with a reviewed project',
  )
  page.setDefaultTimeout(22000)
  const click = (name) => desk.getByRole('button', { name, exact: true }).click()
  const ix = desk.locator('.ix')
  const check = async (label) => {
    await ix.waitFor()
    assert.equal(await ix.evaluate((e) => e.scrollWidth <= e.clientWidth + 2), true)
    await capture((app ? '' : 'Desktop-') + label)
  }
  const view = (t) => ix.locator('.ix-topics').getByText(t, { exact: true }).click()
  const expect = (re) => ix.locator('.ix-summary').getByText(re).first().waitFor()
  let calls = 0
  page.on('request', (req) => {
    if (req.url().endsWith('api/zx-hr-profile/v1') && req.method() === 'POST' && req.postDataJSON()?.op === 'generate')
      calls++
  })
  if (app) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 920))
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await ix.waitFor({ timeout: 45000 })
  assert.deepEqual((await desk.locator('.hw-tabs button').allTextContents()).slice(0, 2), ['智询洞察', '概览'])
  assert.doesNotMatch(await ix.innerText(), /现有快照|补全演示|问一个问题|会前速读|印证/)
  assert.equal(
    await ix
      .locator('.ix-result')
      .evaluate((e) => e.firstElementChild.className === 'ix-summary' && e.children[1]?.className === 'ix-finds'),
    true,
  )
  assert.ok((await ix.locator('.ix-finds section[data-watch=true] > div').count()) >= 2)
  assert.match(await ix.innerText(), /22.27%/)
  assert.equal(await ix.locator('.ix-units>div button').count(), 7)
  await check('组织洞察')
  await ix.locator('.ix-kpi').first().click()
  await desk.getByRole('dialog').waitFor()
  await click('关闭依据')
  await view('编制与缺口')
  await expect(/核准编制/)
  assert.match(await ix.innerText(), /1,556/)
  await view('全景')
  await ix.locator('.ix-finds button').first().click()
  await desk.getByRole('dialog').waitFor()
  await click('关闭依据')
  await ix.locator('.ix-prompts button').first().click()
  await ix.locator('.ix-state').getByText('停止', { exact: true }).click()
  assert.equal(await ix.getAttribute('data-topic'), '全景')
  await ix.locator('.ix-chat .ix-prompts button').first().click()
  await ix.locator('.ix-state').getByText('上一步', { exact: true }).waitFor()
  assert.equal(await ix.getAttribute('data-topic'), '工作投入')
  await check('提问联动')
  await click('回到本期洞察')
  await ix.locator('.ix-units button').filter({ hasText: '集团本部' }).first().click()
  await ix
    .locator('.ix-head span')
    .getByText('集团本部', { exact: true })
    .or(ix.locator('.ix-head>span').filter({ hasText: '集团本部' }))
    .first()
    .waitFor()
  await check('本部洞察')
  await desk.locator('.px-path').getByText('集团整体', { exact: true }).click()
  await ix.locator('.ix-units').waitFor()
  await click('概览')
  await desk.locator('.ly.org-home').waitFor()
  await click('人员配置')
  await desk.locator('.ly').waitFor()
  await click('智询洞察')
  await click('传统看板')
  await ix.waitFor({ state: 'hidden' })
  await click('传统看板')
  await ix.waitFor()
  await click('返回首页')
  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  await desk.getByLabel('搜索员工').fill(process.env.HR_SAMPLE)
  await page.waitForTimeout(600)
  await desk
    .locator('tr')
    .filter({ hasText: process.env.HR_DEPT })
    .locator('.rg-person')
    .filter({ hasText: process.env.HR_SAMPLE })
    .first()
    .click()
  await ix.waitFor()
  assert.doesNotMatch(await ix.innerText(), /现有快照|补全演示|问一个问题|会前速读|印证/)
  assert.equal(
    await ix
      .locator('.ix-result')
      .evaluate((e) => e.firstElementChild.className === 'ix-summary' && e.children[1]?.className === 'ix-finds'),
    true,
  )
  assert.ok((await ix.locator('.ix-finds section[data-watch=true] > div').count()) >= 2)
  assert.match(await ix.innerText(), /退回完善/)
  await check('员工洞察')
  await view('考核与 360')

  await expect(/同级/)
  await check('员工反馈')
  await view('全景')

  if (app) {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(980, 820))
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''))
    await page.waitForTimeout(350)
    await check('窄窗深色')
  }
  await click('查看完整概览')
  await desk.locator('.ly.person-home').waitFor()
  await click('返回花名册')
  await click('返回首页')
  assert.equal(calls, 0)
  if (app) assert.equal(await page.evaluate(() => window.profileReads.includes('generate')), false)
  console.log('PASS dual insights, summary first, original overviews, topics, stops, model generation calls = 0')
}
