import assert from 'node:assert/strict'

export async function checkDimensionInsights({ page, app, desk, capture }) {
  const click = name => desk.getByRole('button', { name, exact: true }).click()
  const ix = desk.locator('.ix')
  const nav = ix.locator('.ix-structure')
  const ready = async () => {
    await ix.locator('.rd-lead').waitFor()
    const library=ix.locator('.rd-details[aria-expanded=false]')
    if (await library.count()) await library.click()
    await ix.locator('.ix-summary').waitFor()
  }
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
    const notes = layer.locator('.ly-group-insight')
    const curated = await layer.locator('.tp-section').count()
    const expected = curated || await layer.locator('.ly-section .wk-region').count()
    assert.ok(expected > 0)
    assert.equal(await notes.count(), expected)
    for (const item of await notes.all()) {
      assert.equal(await item.getByRole('heading', { name: '智询洞察', exact: true }).count(), 1)
      assert.ok((await item.locator('.ly-group-copy p').first().innerText()).trim().length > 10)
      assert.ok(await item.locator('details li').count())
      if(await item.locator('.tp-result').count()){
        const methods=await item.locator('.tp-methods dt').allTextContents()
        assert.ok(methods.length>0&&methods.length===new Set(methods).size&&methods.every(m=>['比较','拆分','关联','缺口'].includes(m)))
        assert.ok(await item.locator('.tp-methods dd').evaluateAll(rows=>rows.every(row=>row.textContent.trim().length>3)))
      }else if(await item.locator(".hr-insight-attention").count())assert.equal(await item.locator('p.hr-insight-attention > b').innerText(), '关注')
    }
    groupCount += expected
  }
  const check = async (dimension, expected, issue, interaction = false) => {
    await tabs.getByRole('button', { name: dimension, exact: true }).click()
    const layer = desk.locator('.ly[data-dimension="' + dimension + '"]')
    const reading = layer.getByRole('region', { name: dimension + ' 智询洞察' })
    await reading.waitFor()
    assert.doesNotMatch(await layer.innerText(),/比较前先核实|备份是否到位|核实技能应用|对照有效工作日和排班调整/)
    if(await reading.locator('.hr-insight-attention').count())assert.equal(await reading.locator('p.hr-insight-attention > b').innerText(), '关注')
    assert.match(await reading.innerText(), expected, issue)
    assert.doesNotMatch(await reading.innerText(), /null|undefined|NaN|上级 3 人反馈|下级 5 人反馈|计划轮岗 0 人/)
    assert.equal(await layer.locator('[data-example]').count(), 0)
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
    ['组织结构', /40 岁以下.*集团整体为 51\.6%/s],
    ['人员配置', /年内已轮岗.*计划轮岗 [1-9]\d* 人/s],
    ['组织能力', /培训.*项目/s],
    ['工时投入', /饱和度.*集团内部门中位数/s],
  ]
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 920))
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await ready()
  const summary=ix.locator('.ix-summary')
  assert.match(await ix.innerText(),/1,532|1532/)
  assert.equal(await ix.locator('.ix-leader[data-example="group"]').count(),1)
  assert.doesNotMatch(await ix.innerText(),/undefined|NaN|null/)
  assert.match(await ix.locator('.ix-canvas').innerText(),/24 个空编/)
  for (const [name,text] of [['编制与缺口',/核编 1,556 人，空编 24 个/],['接续与备份',/物业一年内 12 人中有 9 人已确定接替人/]]) {
    await ix.locator('.ix-topics').getByText(name,{exact:true}).click()
    await summary.getByText(name+' · 智询总结',{exact:true}).waitFor()
    assert.match(await ix.innerText(),text)
    assert.doesNotMatch(await ix.innerText(),/核准编制未接入|计划轮岗 0 人|undefined|NaN|null/)
    await click('返回全景')
    await ready()
  }
  await nav.getByRole('button', { name: '集团本部 洞察', exact: true }).click()
  await ready()
  const departments = await nav.locator('.ix-structure-nodes button').evaluateAll(items =>
    items.map(item => item.getAttribute('aria-label')),
  )
  assert.equal(departments.length, 23)
  for (const [index, name] of departments.slice(0, 3).entries()) {
    await nav.getByRole('button', { name, exact: true }).click()
    await ready()
    for (const [dimension, expected] of dimensions) {
      const work = index === 0 && dimension === '工时投入'
      const evidence={'组织结构':/40 岁以下员工占 30.8%/,'人员配置':/一线增加 3 人/,'组织能力':/独立完成的人数从 9 人增至 11 人/,'工时投入':/119.0%.*集团/s}
      const layer = await check(dimension, name.startsWith('信息科技二部')?evidence[dimension]:expected, name, work)
      if (dimension === '人员配置') {
        const rotation = layer.locator('.rot-panel')
        await rotation.waitFor()
        assert.match(await rotation.innerText(), /年内已轮岗.*至 2027 年底计划.*原岗接手待定/s)
      }
      if (work) {
        assert.match(await layer.locator('.canvas-reading').innerText(), /3 人连续 3 个月高负荷/)
        await layer.locator('.canvas-reading').scrollIntoViewIfNeeded()
        await capture('部门工时投入-智询洞察')
        assert.equal(await desk.locator('.hr-rail:visible').count(),0)
        await click('展开智询')
        const chat = desk.getByRole('log', { name: '画像会话' })
        await chat.getByRole('button', { name: '哪些员工投入较高？', exact: true }).click()
        await chat.getByText('智能生成中……', { exact: true }).waitFor()
        await chat.getByText(/陈岳 148.6%、高帆 145.2%、李安 138.7%/).waitFor()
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
    ['关键历练', /担任|现岗任职|起登记于/],
    ['360评价', /人参与，综合/],
    ['成就信息', /2023—2025 年考核 [^，]+ → [^，]+ → [^，]+，(?:2025 年 [0-9.]+ 分|中间年度缺记录)/s],
    ['工作投入', /个人饱和度.*同部门其他员工中位数/s],
  ]
  for (let i = 0; i < 3; i++) {
    await desk.locator('.rg-person').nth(i).click()
    await ready()
    for (const [dimension, expected] of people) {
      const skill = i === 0 && dimension === '360评价'
      const layer = await check(dimension, expected, String(i), skill)
      const reading = layer.locator('.canvas-reading')
      if (skill) {
        assert.match(await reading.innerText(), /人参与，综合/)
        assert.equal(await desk.locator('.hr-rail:visible').count(),0)
        await click('展开智询')
        const chat = desk.getByRole('log', { name: '画像会话' })
        assert.equal(await desk.getByText('无可用模型 · 重试', { exact: true }).count(), 0)
        await chat.getByRole('button', { name: '360评价里，大家看法一致吗？', exact: true }).click()
        await chat.getByText('智能生成中……', { exact: true }).waitFor()
        await chat.getByText('智能生成中……',{exact:true}).waitFor({state:'hidden'})
        await chat.filter({hasText:/专业判断|风险意识|沟通协作|主动担当|执行落实|改进创新/}).waitFor()
        assert.match((await chat.innerText()).replace(/\s/g,''),/人参与，综合|分差|相差|得分最高/)
        await reading.scrollIntoViewIfNeeded()
        await capture('员工360评价-智询洞察')
        await layer.locator('.ly-group-insight').first().scrollIntoViewIfNeeded()
        await capture('员工360评价-图组智询洞察')
      }
    }
    await click('返回花名册')
  }
  assert.equal(audited.size, 27)
  assert.equal(await page.evaluate(() => window.profileReads.includes('generate')), false)
  console.log('PASS ' + audited.size + ' dimension screens, ' + groupCount + ' chart group insights, zero AI requests')
}
