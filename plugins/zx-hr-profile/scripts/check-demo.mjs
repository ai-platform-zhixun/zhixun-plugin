import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
const file = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 940 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message.slice(0, 170))
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('Network')
  })
  await page.goto(pathToFileURL(file).href)
  const click = async (label) => page.locator('#demo-bar').getByText(label, { exact: true }).click()
  for (const [name, dims] of [
    ['集团', ['组织概览', '组织结构', '人员配置', '组织能力', '工时投入']],
    ['员工画像', ['员工概览', '基本信息', '关键历练', '360评价', '成就信息', '工作投入']],
  ]) {
    await click(name)
    for (const [i, title] of dims.entries()) {
      if (i) await page.locator('nav.hw-tabs').getByText(title, { exact: true }).click()
      const frame = page.locator('.ly[data-dimension="' + title + '"]')
      await frame.waitFor()
      for (const mode of ['精简', '全面']) {
        await frame.locator('.ly-top').getByText(mode, { exact: true }).click()
        await frame.getByText('正在读取全面明细').waitFor({ state: 'hidden' })
        assert.equal(await frame.locator('[role=alert]').count(), 0)
        for (const role of ['领导视角', '人力视角']) {
          await frame.locator('.ly-top').getByText(role, { exact: true }).click()
          const brief = frame.locator('.ly-reading .hr-reading-body')
          await brief.waitFor()
          const caption = frame.locator('.ly-reading .ly-cap')
          assert.equal(await caption.innerText(), 'AI')
          const original = await brief.innerText()
          assert.doesNotMatch(original, /核对|核实|待确认|复核|undefined|NaN|目前无需特别关注/)
          const labels = await brief.locator('b').allTextContents()
          assert.deepEqual(labels, labels.length === 2 ? ['总结', '知悉'] : ['总结', '知悉', '关注'])
          await frame.locator('.ly-actions button').first().click()
          await frame.locator('.ly-actions').getByText('重新解读', { exact: true }).waitFor()
          assert.equal(await brief.innerText(), original)
          assert.equal(await caption.innerText(), 'AI')
        }
        assert.ok(await frame.locator('.wk-tile').count())
        if (mode === '全面' && ['360评价', '人员配置'].includes(title)) {
          await frame.locator('[data-panel]').first().scrollIntoViewIfNeeded()
          await page.screenshot({ path: join(dirname(file), title + '演示.png') })
        }
        console.log('PASS', title, mode)
      }
    }
  }
  for (const name of ['本部', '交易部', '子公司']) {
    await click(name)
    await page.locator('.ly[data-dimension="组织概览"]').waitFor()
    await page.locator('nav.hw-tabs').getByText('组织能力', { exact: true }).click()
    await page.locator('.ly-top').getByText('全面', { exact: true }).click()
    await page.getByText('部门重点工作 · 示例').waitFor()
    console.log('PASS', name)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
