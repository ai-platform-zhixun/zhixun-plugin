import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Measure the scrollport inside the host, including its real ribbon and wrapping tabs.
export async function checkProfileHeight({ page, desk, capture, app }) {
  const card = desk.locator('.px-id')
  const main = desk.locator('main.hr-content')
  const audit = []
  if (process.env.HR_EVIDENCE) await mkdir(process.env.HR_EVIDENCE, { recursive: true })
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  async function inspect(name, scrolled = false) {
    await settle()
    const state = await card.evaluate(async (el, down) => {
      const m = el.closest('main')
      m.scrollTop = down ? m.scrollHeight : 0
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const tab = m.querySelector('.hw-top').getBoundingClientRect()
      const view = m.getBoundingClientRect()
      const style = getComputedStyle(m)
      const outer = el.getBoundingClientRect()
      const width = m.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const last = el.querySelector('dl > div:last-child')
      el.scrollTop = 0
      const free = outer.bottom - last.getBoundingClientRect().bottom
      el.scrollTop = el.scrollHeight
      const visible = last.getBoundingClientRect().bottom <= outer.bottom + 1
      el.scrollTop = 0
      return { width, top: outer.top - tab.bottom, height: outer.height, scroll: m.scrollTop, range: m.scrollHeight - m.clientHeight,
        bottom: view.top + m.clientHeight - parseFloat(style.paddingBottom) - outer.bottom,
        overflow: m.scrollWidth - m.clientWidth, fields: el.querySelectorAll('dd').length,
        free, visible, internal: el.scrollHeight - el.clientHeight }
    }, scrolled)
    audit.push({ name, ...state })
    if (process.env.HR_EVIDENCE) await writeFile(join(process.env.HR_EVIDENCE, '资料卡边界.json'), JSON.stringify(audit, null, 2))
    assert.ok(state.fields >= 12 && state.visible && state.overflow <= 2, name + JSON.stringify(state))
    if (state.width > 780) {
      assert.ok(Math.abs(state.bottom) <= 2 && state.top >= -1 && state.top <= 10, name + JSON.stringify(state))
      assert.ok(state.free < 65, 'fields should use the available height')
    } else if (!scrolled) {
      assert.ok(state.height < 350 && state.top >= -1, name + JSON.stringify(state))
    }
    return state
  }
  async function open(name) {
    await desk.locator('.hw-tabs').getByRole('button', { name, exact: true }).click()
    await card.waitFor()
    if (name !== '概览') {
      const layer = desk.locator('.ly[data-dimension="' + name + '"]')
      await layer.locator('.ly-reading').waitFor()
      await layer.locator('.ly-section .wk-region').first().waitFor()
      await layer.getByText('正在读取全面明细').waitFor({ state: 'hidden' })
    }
    await inspect(name)
    const end = await inspect(name + '滚动', true)
    await main.evaluate(m => { m.scrollTop = 0 })
    return end
  }
  const resize = async (width, height) => {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size), [width, height])
    await page.waitForFunction(([w,h]) => Math.abs(innerWidth-w)<4 && Math.abs(innerHeight-h)<4, [width,height], { timeout: 5000 })
    await settle()
  }
  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  await desk.getByLabel('搜索员工').fill('高帆')
  await desk.locator('.rg-person').filter({ hasText: '高帆' }).first().click()
  await desk.locator('.ix-leader .rd-lead').waitFor()
  if (app) await resize(1450, 960)
  const first = await open('基本信息')
  await capture('员工基本信息满高')
  assert.ok(first.width > 780 && first.range > 0 && first.scroll > 0, JSON.stringify(first))
  await desk.getByRole('button', { name: '展开智询', exact: true }).click()
  await desk.locator('.hr-rail:visible').waitFor()
  await inspect('打开对话')
  await desk.getByRole('button', { name: '收起智询', exact: true }).click()
  await inspect('关闭对话')
  for (const name of ['关键历练', '360评价', '成就信息', '工作投入', '概览']) await open(name)
  await card.getByRole('button', { name: '查看完整基本信息' }).click()
  await desk.locator('.ly[data-dimension="基本信息"]').waitFor()
  if (app) {
    await page.evaluate(() => document.body.toggleAttribute('data-ds-dark-theme', true))
    await page.locator('.zx-hr[data-dark="true"]').waitFor()
    await resize(1240, 680)
    assert.ok((await inspect('短窗深色')).internal > 0)
    await capture('短窗深色')
    await resize(940, 820)
    await inspect('页签折行')
    await resize(760, 820)
    assert.ok((await inspect('窄窗摘要')).width <= 780)
    await capture('窄窗摘要')
    await page.evaluate(() => document.body.toggleAttribute('data-ds-dark-theme', false))
    await resize(1420, 900)
    await inspect('恢复宽窗')
  }
  await desk.getByRole('button', { name: '返回花名册', exact: true }).click()
  await desk.locator('.rg-person').first().waitFor()
  await desk.getByRole('button', { name: '返回首页', exact: true }).click()
  console.log('PASS employee card bounds', audit.length)
}
