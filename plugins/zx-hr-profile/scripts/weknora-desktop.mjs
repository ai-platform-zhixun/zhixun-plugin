import assert from 'node:assert/strict'

import { actions } from '../src/regions.ts'
import { groups, tabs, catalog } from '../src/studio.ts'

async function verifyRegions({ desk, btn, click, capture, theme }, kind) {
  const input = desk.getByRole('textbox', { name: '输入画像问题' })
  async function ask(text) {
    await input.fill(text)
    await input.press('Enter')
    assert.equal(await input.inputValue(), '')
  }
  const card = (id) => desk.locator('[data-card="' + id + '"]')
  const current = async (id, m, part = 0) => {
    const target = card(id)
    assert.equal(await target.getAttribute('data-current'), 'true', id + ' not selected')
    assert.equal(await target.getAttribute('data-part'), String(part), id + ' wrong series')
    if (m) assert.equal(await target.getAttribute('data-mode'), m, id + ' wrong visual')
    const value = await desk.locator('.hw-chat strong').innerText()
    assert.ok(value.length > 1 && !/NaN|undefined|null/.test(value), id + ' invalid answer')
  }
  const cases =
    kind === 'org'
      ? [
          ['请按职级展示人数分布', 'posts', 'bar', 1],
          ['请对比未来和累计的轮岗计划', 'rotation', 'metrics', 0],
          ['查看年度考核明细', 'reviews', 'table', 1],
          ['按星期展示每日人均工时热力图', 'hours', 'heat', 0],
        ]
      : [
          ['用条形图对比司龄和现岗年限', 'service', 'bar', 0],
          ['按时间轴展示历任岗位', 'history', 'timeline', 0],
          ['列出资格证书清单', 'cert', 'list', 0],
          ['看看我的任务明细', 'results', 'table', 1],
          ['帮我画下班时间的折线图', 'duty', 'line', 3],
        ]
  let count = 0,
    total = 0
  for (const [i, ids] of groups(kind).entries()) {
    const tab = i + 1
    await click(tabs[kind][tab])
    const tools = actions(kind, tab)
    assert.ok((await desk.locator('[data-area]').count()) >= 2)
    assert.equal(await btn('AI 对比').count(), 0)
    for (const a of tools) {
      await click(a.label)
      await current(a.id, a.mode, a.part)
      count++
    }
    await click('恢复默认')
    for (const id of ids) {
      await ask(catalog[id].ask)
      await current(id)
      total++
    }
    await click('恢复默认')
    const [q, id, m, part] = cases[i]
    await ask(q)
    await current(id, m, part)
    if (id === 'duty' && (await card(id).locator('.hw-plot').count()))
      assert.equal(await card(id).locator('.hw-plot').getAttribute('data-visual'), 'end')
    if (id === 'rotation') assert.match(await desk.locator('.hw-chat strong').innerText(), /135.*789.*654/)
    const peers = async () =>
      desk
        .locator('[data-card]')
        .evaluateAll(
          (nodes, k) =>
            nodes.filter((n) => n.dataset.card !== k).map((n) => [n.dataset.card, n.dataset.mode, n.dataset.part]),
          id,
        )
    const stable = await peers()
    if (m !== 'table') {
      await ask('把这张图换成表格')
      await current(id, 'table', part)
      assert.deepEqual(await peers(), stable)
    }
    await ask('总结本区')
    const active = desk.locator('[data-area][data-focused=true]')
    await active.locator('.wk-reason').waitFor()
    assert.ok((await active.innerText()).includes('统计依据'))
    await ask('本区有哪些需要核查？')
    assert.ok((await desk.locator('.hw-chat p').last().innerText()).length > 3)
    if (i === 1) await capture('WeKnora-' + theme + '-' + kind + '-区域解读')
    const outside = async () =>
      desk
        .locator('[data-area][data-focused=false] [data-card]')
        .evaluateAll((nodes) => nodes.map((n) => [n.dataset.card, n.dataset.mode, n.dataset.part]))
    const before = await outside()
    await ask('查看本区数据明细')
    assert.equal(await active.locator('[data-card]:not([data-mode="table"])').count(), 0)
    assert.deepEqual(await outside(), before)
    assert.equal(await desk.locator('.hr-content').evaluate((e) => e.scrollWidth > e.clientWidth + 2), false)
    await click('恢复默认')
  }
  console.log(
    'PASS',
    theme,
    kind,
    count,
    'specific tools',
    total,
    'typed questions, variants, region evidence and isolation',
  )
  await click('概览')
}
export async function verifyWeKnora({ page, desk, click, btn, capture, theme, employeeOnly }) {
  if (employeeOnly) return verifyRegions({ desk, btn, click, capture, theme }, 'person')
  const input = desk.getByRole('textbox', { name: '输入画像问题' })
  const org = btn('选择组织')
  const open = async (value) => {
    await click('选择组织')
    await desk.locator('.wk-pop button').filter({ hasText: value }).first().click()
    await org.waitFor({ timeout: 22000 })
    assert.match(await org.innerText(), value)
  }
  const shot = async (n) => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
    await capture('WeKnora-' + theme + '-' + n)
    assert.equal(await desk.locator('.hr-content').evaluate((e) => e.scrollWidth > e.clientWidth + 2), false)
    assert.doesNotMatch(await desk.innerText(), /运营支持部|交付组|运行组/)
  }
  const ask = async (s) => {
    await input.fill(s)
    await input.press('Enter')
    assert.equal(await input.inputValue(), '')
  }
  await org.waitFor({ timeout: 22000 })
  assert.match(await desk.innerText(), /1532 人/)
  assert.equal(await desk.locator('.px-bars button').count(),5)
  assert.equal(await desk.locator('.px-tile').count(),4)
  await shot('集团')
  await verifyRegions({ desk, btn, click, capture, theme }, 'org')
  const card = (id) => desk.locator('[data-card="' + id + '"]')
  const mode = async (id, m) => assert.equal(await card(id).getAttribute('data-mode'), m, id)
  await click('硕士及以上有多少人？')
  await mode('education', 'bar')
  assert.match(await desk.locator('.hw-chat strong').innerText(), /594 人.*38.77%/)
  await click('换成环形图')
  await mode('education', 'ring')
  await mode('ages', 'bar')
  await shot('学历环图')
  await ask('再换成表格')
  await mode('education', 'table')
  await click('学历结构 环形图')
  await mode('education', 'ring')
  await click('AI 可视化')
  await click('条形图')
  await mode('education', 'bar')
  await ask('把学历结构换成环形图')
  await mode('education', 'ring')
  await ask('年龄结构按人数排序')
  await mode('education', 'ring')
  await mode('ages', 'bar')
  await ask('换成表格')
  await mode('ages', 'table')
  await shot('年龄明细')
  await ask('目前有多少人在岗？')
  assert.match(await desk.locator('.hw-chat strong').innerText(), /1430 人/)
  await click('人员状态 环形图')
  await ask('把人员变动换成环形图')
  await mode('moves', 'bar')
  await mode('status', 'ring')
  assert.match(await desk.locator('.hw-toast').innerText(), /不支持/)
  await ask('360测评覆盖多少人')
  assert.match(await desk.locator('.hw-chat strong').innerText(), /96 人/)
  await mode('coverage', 'bar')
  await click('查看任务和研究文稿')
  await mode('outputs', 'metrics')
  await ask('换成表格')
  await mode('outputs', 'table')
  await click('组织结构')
  await mode('ages', 'table')
  await mode('education', 'ring')
  await ask('哪天下班最晚？')
  await mode('end', 'line')
  await ask('把这张图换成表格')
  await mode('end', 'table')
  await mode('hours', 'line')
  await click('恢复默认')
  await ask('比较两个周二的工时')
  assert.match(await desk.locator('.hw-chat strong').innerText(), /12-08.*12-15/)
  await click('恢复默认')
  for (const key of ['组织结构', '人员配置', '组织能力', '全部信息', '工时投入']) {
    await click(key)
    assert.equal(await btn(key).getAttribute('aria-pressed'), 'true')
  }
  assert.match(await desk.locator('.hw-stats').innerText(), /40.4/)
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
  const groups = new Set()
  for (const title of ['组织结构', '人员配置', '组织能力', '工时投入']) {
    await click(title)
    const tiles = desk.locator('[data-card]')
    for (const id of await tiles.evaluateAll((nodes) => nodes.map((n) => n.dataset.card))) {
      if (['compare', 'travel', 'start', 'end'].includes(id)) continue
      const tile = card(id)
      groups.add(id)
      await tile.locator('.hw-read').click()
      assert.equal(await tile.getAttribute('data-current'), 'true', id)
      assert.ok((await desk.locator('.hw-chat strong').innerText()).length > 1)
      assert.ok((await desk.locator('.hw-suggestions button').count()) >= 3)
      const change = tile.locator('.wk-switch button[aria-pressed="false"]').first()
      const prev = await tile.getAttribute('data-mode')
      await change.click()
      assert.notEqual(await tile.getAttribute('data-mode'), prev, id)
      await click('撤销')
      await mode(id, prev)
    }
  }
  assert.equal(groups.size, 14)
  await ask('未来和累计轮岗计划差多少？')
  assert.match(await desk.locator('.hw-chat strong').innerText(), /135.*789/)
  await ask('我想重点看看各部门之间的工时差异')
  await ask('把部门对比改成热力图，按星期一到星期五展示')
  await mode('compare', 'heat')
  await shot('部门热图')
  await click('同级周工时 箱线图')
  await mode('compare', 'box')
  await shot('工时箱线')
  await click('更多')
  await click('查看分析历史')
  assert.ok((await desk.locator('[data-place=history] button').count()) > 1)
  await page.keyboard.press('Escape')
  await click('更多')
  await click('保存分析方法')
  await click('我的专题')
  await click('分析方法')
  await desk.locator('.hw-topic').filter({ hasText: '重新执行' }).first().click()
  await org.waitFor({ timeout: 22000 })
  await mode('compare', 'box')
  await click('分析人群')
  await click('有资格登记')
  await click('有360测评')
  await click('应用筛选')
  await org.waitFor({ timeout: 22000 })
  assert.match(await desk.locator('.wk-scope').first().innerText(), /71 人/)
  await shot('人群交集')
  await click('分析人群')
  await click('清除筛选')
  await org.waitFor({ timeout: 22000 })
  await click('工时投入')
  await input.fill('切换范围清空草稿')
  await open(/集团本部/)
  assert.equal(await input.inputValue(), '')
  await click('组织结构')
  await mode('education', 'bar')
  await mode('ages', 'bar')
  assert.equal(await desk.locator('.hw-chat').count(), 0)
  const text = await desk.locator('.hw-stats').innerText()
  for (const n of ['372', '294', '79.03%']) assert.ok(text.includes(n), n)
  await shot('本部')
  await open(/^交易部/)
  assert.match(await desk.locator('.hw-stats').innerText(), /14/)
  await click('工时投入')
  assert.match(await desk.locator('.hw-stats').innerText(), /40.39/)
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
