import assert from 'node:assert/strict'

export async function checkDimensionInsights({ page, app, desk, capture }) {
  const click = name => desk.getByRole('button', { name, exact: true }).click()
  const ix = desk.locator('.ix')
  const nav = ix.locator('.ix-structure')
  const ready = () => ix.locator('.ix-summary').waitFor()
  const tabs = desk.locator('.hw-tabs')
  const audited = new Set()
  let groupCount = 0
  const regenerate = async (region, button) => {
    await button.click()
    const indicator = region.getByText('智能生成中……', { exact: true })
    await indicator.waitFor()
    await region.getByText('洞察已更新', { exact: true }).waitFor({ timeout: 5000 })
    assert.equal(await button.isEnabled(), true)
  }
  const checkGroups = async layer => {
    const notes = layer.locator('.ly-section .ly-group-insight')
    const expected = await layer.locator('.ly-section .wk-region').count()
    assert.ok(expected > 0)
    assert.equal(await notes.count(), expected)
    for (const item of await notes.all()) {
      assert.equal(await item.getByRole('heading', { name: '智询洞察', exact: true }).count(), 1)
      assert.ok((await item.locator('.ly-group-copy p').first().innerText()).trim().length > 10)
      assert.ok(await item.locator('details li').count())
      assert.equal(await item.locator('p.hr-insight-attention > b').innerText(), '关注')
    }
    groupCount += expected
  }
  const check = async (dimension, expected, issue, interaction = false) => {
    await tabs.getByRole('button', { name: dimension, exact: true }).click()
    const layer = desk.locator('.ly[data-dimension="' + dimension + '"]')
    const reading = layer.getByRole('region', { name: dimension + ' 智询洞察' })
    await reading.waitFor()
    assert.equal(await reading.locator('p.hr-insight-attention > b').innerText(), '关注')
    assert.match(await reading.innerText(), expected, issue)
    await checkGroups(layer)
    if (interaction) {
      await regenerate(reading, reading.getByRole('button', { name: '重新生成', exact: true }))
      const group = layer.locator('.ly-group-insight').first()
      await regenerate(group, group.getByRole('button', { name: /重新生成智询洞察/ }))
      assert.match(await reading.innerText(), expected)
      await group.locator('summary').click()
      await group.locator('details[open] li').first().waitFor()
    }
    audited.add(issue + dimension)
    return layer
  }
  const dimensions = [
    ['组织结构', /集团整体.*40 岁以下/s],
    ['人员配置', /年内已轮岗.*2027 年底计划轮岗.*集团整体/s],
    ['组织能力', /培训.*项目/s],
    ['工时投入', /饱和度.*集团内部门中位数/s],
  ]
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 920))
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await ready()
  await nav.getByRole('button', { name: '集团本部 洞察', exact: true }).click()
  await ready()
  const departments = await nav.locator('.ix-structure-nodes button').evaluateAll(items =>
    items.map(item => item.getAttribute('aria-label')),
  )
  assert.equal(departments.length, 3)
  for (const [index, name] of departments.entries()) {
    await nav.getByRole('button', { name, exact: true }).click()
    await ready()
    for (const [dimension, expected] of dimensions) {
      const work = index === 0 && dimension === '工时投入'
      const layer = await check(dimension, expected, name, work)
      if (work) {
        assert.match(await layer.locator('.canvas-reading').innerText(), /部门内投入较高的是.+127\.3%/)
        await layer.locator('.canvas-reading').scrollIntoViewIfNeeded()
        await capture('部门工时投入-智询洞察')
        const chat = desk.getByRole('log', { name: '画像会话' })
        await chat.getByRole('button', { name: '哪些员工投入较高？', exact: true }).click()
        await chat.getByText('智能生成中……', { exact: true }).waitFor()
        await chat.getByText(/部门内投入较高的是.+127\.3%/).waitFor()
        await layer.getByRole('button', { name: '全面', exact: true }).click()
        await layer.locator('.ly-section').nth(2).waitFor()
        await checkGroups(layer)
        await layer.getByRole('button', { name: '精简', exact: true }).click()
      }
    }
    await tabs.getByRole('button', { name: '智询洞察', exact: true }).click()
    await ready()
    await desk.locator('.px-path').getByText('集团本部', { exact: true }).click()
    await ready()
  }
  await click('返回首页')
  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  const people = [
    ['基本信息', /现岗任职.*最高学历/s],
    ['关键历练', /担任.*进度/s],
    ['能力素质', /上级 3 人反馈.*同级/s],
    ['成就信息', /连续.*考核良好及以上/s],
    ['工作投入', /本人饱和度.*同部门其他员工中位数/s],
  ]
  for (let i = 0; i < 3; i++) {
    await desk.locator('.rg-person').nth(i).click()
    await ready()
    for (const [dimension, expected] of people) {
      const skill = i === 0 && dimension === '能力素质'
      const criterion = i === 0 && dimension === '成就信息' ? /2025 年考核为良好.*2024 年缺可比记录/s : expected
      const layer = await check(dimension, criterion, String(i), skill)
      const reading = layer.locator('.canvas-reading')
      if (skill) {
        assert.match(await reading.innerText(), /下级 5 人反馈/)
        const chat = desk.getByRole('log', { name: '画像会话' })
        assert.equal(await desk.getByText('无可用模型 · 重试', { exact: true }).count(), 0)
        await chat.getByRole('button', { name: '上级、同级和下级分别怎么评价？', exact: true }).click()
        await chat.getByText('智能生成中……', { exact: true }).waitFor()
        await chat.getByText(/下级 5 人。肯定点/).waitFor()
        await reading.scrollIntoViewIfNeeded()
        await capture('员工能力素质-智询洞察')
        await layer.locator('.ly-group-insight').first().scrollIntoViewIfNeeded()
        await capture('员工能力素质-图组智询洞察')
      }
      if (dimension === '成就信息' && i === 1) assert.match(await reading.innerText(), /连续 4 年/)
      if (dimension === '成就信息' && i === 2) assert.match(await reading.innerText(), /最近 3 年为优秀/)
    }
    await click('返回花名册')
  }
  assert.equal(audited.size, 27)
  assert.equal(await page.evaluate(() => window.profileReads.includes('generate')), false)
  console.log('PASS ' + audited.size + ' dimension screens, ' + groupCount + ' chart group insights, zero AI requests')
}
