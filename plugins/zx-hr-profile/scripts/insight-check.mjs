import assert from 'node:assert/strict'

export async function checkInsights({ page, desk, capture, app }) {
  page.setDefaultTimeout(24000)
  const click = (name) => desk.getByRole('button', { name, exact: true }).click()
  const ix = desk.locator('.ix')
  const canvas = ix.locator('.ix-canvas')
  const generating = ix.locator('.ix-generating .hr-loading')
  const waitForGeneration = async () => {
    await generating.waitFor()
    assert.match(await generating.innerText(), /智能生成中/)
    assert.equal(await canvas.locator('.ix-summary').count(), 0)
  }
  const ready = async () => {
    await ix.locator('.rd-lead').waitFor()
    const library=ix.locator('.rd-details[aria-expanded=false]')
    if (await library.count()) await library.click()
    await canvas.locator('.ix-summary').waitFor()
    const headings = await canvas.getByRole('heading', { level: 3 }).allTextContents()
    assert.equal(headings[0], '分析依据')
    if (!(await canvas.locator('.ix-cross').count())) assert.deepEqual(headings.slice(1), ['优势', '变化', '需关注'])
    const overflow = await ix.evaluate((e) => {
      if (e.scrollWidth <= e.clientWidth + 2) return []
      const right = e.getBoundingClientRect().right
      return [...e.querySelectorAll('*')]
        .filter((node) => node.getBoundingClientRect().right > right + 3)
        .slice(0, 8)
        .map(
          (node) =>
            node.nodeName +
            ' ' +
            (node.closest('button')?.textContent ?? '') +
            ' ' +
            node.parentElement?.getAttribute('class') +
            ' ' +
            Math.round(node.getBoundingClientRect().right - right),
        )
    })
    if (overflow.length && process.env.HR_EVIDENCE)
      await page.screenshot({ path: process.env.HR_EVIDENCE + '/画布溢出定位.png' })
    assert.deepEqual(overflow, [])
    assert.doesNotMatch(await ix.innerText(), /现有快照|补全演示|问一个问题|会前速读|[高中低]印证/)
  }
  const shot = (label) => capture((app ? '' : 'Desktop-') + label)
  const backGroup = () => desk.locator('.px-path').getByText('集团整体', { exact: true }).click()
  const topic = (name) => ix.locator('.ix-topics').getByText(name, { exact: true }).click()
  const topicWait = (name) =>
    ix
      .locator('.ix-summary h3')
      .getByText(name + ' · 智询总结', { exact: true })
      .waitFor()
  const checkCrossDimensions = async (names, sectionNames, open) => {
    const cross = canvas.locator('.ix-cross')
    const labels = await cross.getByRole('heading', {level: 3}).allTextContents()
    assert.deepEqual(labels, sectionNames)
    const buttons = await cross.locator('.ix-cross-links button').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('aria-label')),
    )
    assert.deepEqual([...new Set(buttons)].sort(), names.map(name => '查看' + name + '依据').sort())
    assert.ok(await cross.locator('[data-watch="true"] .ix-finding-title').count())
    if (open) {
      await cross.getByRole('button', {name: '查看' + open + '依据', exact: true}).first().click()
      const reading = desk.getByRole('region', {name: open + ' 智询洞察', exact: true})
      await reading.locator('[aria-label="洞察依据"]').waitFor()
      await click('智询洞察')
      await ready()
    }
  }
  let calls = 0
  page.on('request', (req) => {
    if (req.url().endsWith('api/zx-hr-profile/v1') && req.method() === 'POST' && req.postDataJSON()?.op === 'generate')
      calls++
  })
  if (app) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 920))
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await waitForGeneration()
  await shot('智能生成中')
  await ready()
  assert.deepEqual((await desk.locator('.hw-tabs button').allTextContents()).slice(0, 2), ['智询洞察', '概览'])
  assert.match(await canvas.innerText(), /商务运营公司有 10 人/)
  assert.match(await canvas.innerText(), /年内净增|本月净增 2 人/)
  assert.match(await canvas.innerText(), /现岗不足三年的 66 人中，35 人已在集团工作满三年/)
  assert.match(await canvas.innerText(), /出差 287 人次/)
  assert.match(await canvas.innerText(), /技术 596 人/)
  await click('收起工时投入')
  const admin = ix.locator('.ix-benchmark-row').filter({ hasText: '行政服务公司' })
  assert.equal(await admin.locator('b').innerText(), '117.9%')
  assert.doesNotMatch(await canvas.innerText(), /优先核对.+的工作安排/)
  const watch = canvas.locator('.ix-finds [data-watch="true"]')
  assert.ok(await watch.locator('strong.ix-finding-title').count())
  assert.ok(await watch.locator('p strong.hr-insight-number').count())
  const watchStyle = () => watch.locator(':scope > div').first().evaluate(node => {
    const style = getComputedStyle(node)
    return { width: Number.parseFloat(style.borderInlineStartWidth), accent: style.borderInlineStartColor,
      scale: window.devicePixelRatio }
  })
  const light = await watchStyle()
  // Chromium snaps borders to device pixels at fractional Windows display scales.
  const snapped = Math.floor(3 * light.scale + 0.001) / light.scale
  assert.ok(Math.abs(light.width - 3) < 0.01 || Math.abs(light.width - snapped) < 0.01)
  if (app) {
    await watch.scrollIntoViewIfNeeded()
    await shot('需关注-浅色')
    await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''))
    await page.locator('.zx-hr[data-dark="true"]').first().waitFor()
    assert.notEqual((await watchStyle()).accent, light.accent)
    await shot('需关注-深色')
    await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'))
    await page.locator('.zx-hr[data-dark="true"]').first().waitFor({ state: 'hidden' })
    await canvas.locator('.ix-summary').scrollIntoViewIfNeeded()
  }
  assert.equal(await ix.locator('.ix-kpi').filter({ hasText: '11 月有效工时' }).locator('.ix-delta span').innerText(), '↑')
  assert.equal(await ix.locator('.ix-kpi').filter({ hasText: '折算饱和度' }).locator('.ix-delta').count(), 0)
  assert.equal(await ix.locator('.ix-structure-nodes button').count(), 7)
  const units = await ix
    .locator('.ix-structure-nodes button')
    .evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
  await shot('组织画布')
  await canvas.locator('.ix-finds button').first().click()
  await desk.getByRole('dialog').waitFor()
  await click('关闭依据')
  const firstGeneration = await ix.getAttribute('data-generation')
  await ix.locator('.ix-prompts').getByRole('button', { name: '工时为什么变化？' }).click()
  await waitForGeneration()
  await ix.locator('.ix-state').getByText('停止', { exact: true }).click()
  assert.equal(await ix.getAttribute('data-topic'), '全景')
  assert.equal(await ix.getAttribute('data-generation'), firstGeneration)
  await ix.getByRole('button',{name:'展开推荐问题'}).click()
  await ix.locator('.ix-chat .ix-prompts').getByRole('button', { name: '工时为什么变化？' }).click()
  await waitForGeneration()
  await topicWait('工作投入')
  assert.match(await ix.locator('.ix-question-chart').innerText(), /总工时增量由什么带来/)
  await shot('图文共同生成')
  const beforeRegeneration = await ix.getAttribute('data-generation')
  await click('重新生成')
  await waitForGeneration()
  assert.equal(await ix.getAttribute('data-generating'), 'regenerate')
  await topicWait('工作投入')
  assert.notEqual(await ix.getAttribute('data-generation'), beforeRegeneration)
  await ix.getByRole('button',{name:'展开推荐问题'}).click()
  await ix.locator('.ix-chat .ix-prompts').getByRole('button', { name: '各单位的工时饱和度差多少？' }).click()
  await waitForGeneration()
  await ix.locator('.ix-question-chart').getByText('集团各单位的工时饱和度对照').waitFor()
  await ix.locator('.ix-question-chart').getByRole('button', { name: '下钻生成 集团本部', exact: true }).click()
  await waitForGeneration()
  await ix.locator('.ix-question-chart').getByText('本部三个部门的工时饱和度').waitFor()
  await shot('图表下钻生成')
  await ix.locator('.ix-question-chart').getByRole('button', { name: '下钻生成 信息科技二部', exact: true }).click()
  await waitForGeneration()
  await ix.locator('.ix-question-chart').getByText('信息科技二部的工时饱和度对照').waitFor()
  await click('返回全景')
  await backGroup()
  await ready()
  await ix.locator('.ix-prompts').getByRole('button', { name: '哪些部门出差更频繁？' }).click()
  await waitForGeneration()
  await topicWait('出差与调配')
  assert.match(await ix.locator('.ix-question-chart').innerText(), /出差较频繁部门/)
  // All travel views count departures in November, including trips returning in December.
  assert.match(await canvas.innerText(), /商品一部出差 21 次/)
  assert.match(await canvas.innerText(), /集团本部 · 21 次 \/ 40 人/)
  assert.match(await canvas.innerText(), /52\.5 次 \/ 百人/)
  assert.match(await canvas.innerText(), /期货衍生品部/)
  await shot('部门出差对照')
  await click('回到本期洞察')
  await topic('编制与缺口')
  await topicWait('编制与缺口')
  assert.match(await canvas.innerText(), /1,520 → 1,532 人/)
  assert.match(await canvas.innerText(), /核编 1,556 人，空编 24 个/)
  assert.doesNotMatch(await ix.innerText(), /核准编制未接入/)
  await click('返回全景')
  await ready()
  await ix
    .locator('.ix-output')
    .getByRole('button', { name: /下钻生成 .*有效工时/ })
    .first()
    .click()
  await waitForGeneration()
  assert.equal(await ix.getAttribute('data-generating'), 'drill')
  await topicWait('工作投入')
  await click('返回全景')
  for (const unit of units) {
    await ix.locator('.ix-structure').getByRole('button', { name: unit, exact: true }).click()
    await ready()
    assert.ok(await ix.locator('.ix-structure-root').innerText())
    if (unit === '集团本部 洞察') {
      const department = ix.locator('.ix-structure-nodes button')
      assert.equal(await department.count(), 23)
      const names = await department.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
      await shot('本部结构')
      for (const name of names.slice(0, 3)) {
        await ix.locator('.ix-structure').getByRole('button', { name, exact: true }).click()
        await ready()
        assert.match(await ix.locator('.ix-kpi').first().innerText(), /折算饱和度/)
        assert.match(await ix.locator('.ix-structure-nodes').innerText(), /工作组/)
        if (name.startsWith('信息科技二部')) {
          assert.match(await canvas.innerText(), /9 人增至 11 人/)
          assert.match(await canvas.innerText(), /连续 3 个月每月加班超过 30 小时/)
          assert.doesNotMatch(await canvas.innerText(), /127.3%|工作组 · 暂无登记/)
          await canvas.locator('.ix-finds button').last().click()
          await desk.getByRole('dialog').getByText(/8,802\.7/).first().waitFor()
          await click('关闭依据')
        } else {
          await checkCrossDimensions(['组织结构','人员配置','组织能力','工时投入'], ['整体情况','近期变化','需关注'])
          assert.match(await canvas.innerText(), /本科及以上.*集团整体/s)
          assert.match(await canvas.innerText(), /折算饱和度.*集团内部门中位数/s)
          assert.match(await canvas.innerText(), /年内已轮岗 \d+ 人.*至次年末计划轮岗 \d+ 人/s)
        }
        assert.equal(await ix.locator('.ix-chat').count(),0)
        await click('展开洞察对话')
        await ix.locator('.ix-chat .ix-prompts').getByRole('button', { name: '部门饱和度怎么变化？' }).click()
        await topicWait('工作投入')
        assert.match(await canvas.innerText(), /饱和度/)
        await click('回到本期洞察')
        await shot('部门画布-' + (names.indexOf(name) + 1))
        await desk.locator('.px-path').getByText('集团本部', { exact: true }).click()
        await ready()
      }
    }
    await backGroup()
    await ready()
  }
  await click('概览')
  await desk.locator('.ly.org-home[data-dimension="组织概览"]').waitFor()
  await click('人员配置')
  await desk.locator('.ly').waitFor()
  await click('智询洞察')
  await ready()
  await click('传统看板')
  await ix.waitFor({ state: 'hidden' })
  await click('传统看板')
  await ready()
  await click('返回首页')

  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  const employees = new Set()
  for (let i = 0; i < 3; i++) {
    const row = desk.locator('.rg-person').nth(i)
    const name = await row.innerText()
    employees.add(name)
    await row.click()
    await ready()
    assert.deepEqual((await desk.locator('.hw-tabs button').allTextContents()).slice(0, 2), ['智询洞察', '概览'])
    assert.ok(await canvas.locator('.ix-summary li').count())
    await checkCrossDimensions(['基本信息','关键历练','能力素质','成就信息','工作投入'], ['岗位与历练','能力与成果','面谈关注'],
      i === 0 ? '能力素质' : undefined)
    assert.match(await canvas.innerText(), /同部门其他员工中位数|部门可比样本不足/)
    assert.match(await canvas.innerText(), /人参与，综合/)
    assert.ok(await canvas.locator('.ix-finds [data-watch="true"] strong.ix-finding-title').count())
    assert.match(await canvas.innerText(), /工作负荷与部门比较/)
    assert.doesNotMatch(await canvas.innerText(), /分角色反馈未登记|预设反馈/)
    await shot('员工画布-' + (i + 1))
    assert.equal(await ix.locator('.ix-chat').count(),0)
    await click('展开洞察对话')
    if (i === 0) {
      await ix.locator('.ix-prompts').getByRole('button', { name: '考核与 360 反馈怎样？' }).click()
      await waitForGeneration()
      await topicWait('考核与 360')
      assert.match(await canvas.innerText(), /考核与 360 · 智询总结/)
      assert.match(await ix.locator('.ix-question-chart').innerText(), /六项表现/)
      await shot('员工360生成')
      await click('回到本期洞察')
    }
    await ix.locator('.ix-prompts').getByRole('button', { name: '最近有什么变化？' }).click()
    await topicWait('近期变化')
    await click('回到本期洞察')
    if (i === 0 && app) {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(980, 820))
      await page.evaluate(() => document.body.setAttribute('data-ds-dark-theme', ''))
      await ready()
      await shot('画布窄窗深色')
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 920))
      await page.evaluate(() => document.body.removeAttribute('data-ds-dark-theme'))
    }
    await click('查看完整概览')
    await desk.locator('.ly.person-home').waitFor()
    await click('返回花名册')
  }
  assert.equal(employees.size, 3)
  await desk.locator('.rg-person').nth(3).click()
  await ready()
  assert.equal(await ix.locator('.ix-leader').count(), 1)
  await click('返回花名册')
  await click('返回首页')
  assert.equal(calls, 0)
  if (app) assert.equal(await page.evaluate(() => window.profileReads.includes('generate')), false)
  console.log(
    'PASS one canvas, group, seven units, three departments, four directory employees and zero model calls',
  )
}
