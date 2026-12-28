import assert from 'node:assert/strict'

export async function checkLeadership({page,desk,capture,app}) {
  const button = (name, root=page) => root.getByRole('button',{name,exact:true})
  const click = (name, root) => button(name,root).click()
  const ribbon = desk.locator('.pr-dimensions')
  const group = ['组织结构','人员配置','组织能力','工时投入']
  const employee = ['基本信息','关键历练','能力素质','成就信息','工作投入']
  const resize = async (w,h) => {
    if (!app) return
    await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setContentSize(...size),[w,h])
    await page.waitForTimeout(200)
  }
  const snap = async label => {
    await page.mouse.move(1,1)
    await page.waitForTimeout(250)
    const overflow = await page.locator('.zx-hr :is(.hp-home,.hp-map,.hp-branches,.pr-dimensions,.dc-grid,.hr-content):visible')
      .evaluateAll(list=>list.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className))
    assert.deepEqual(overflow,[],label+' 不应出现横向滚动')
    await capture(label)
  }
  const checkCards = async names => {
    await desk.locator('.dc-open').first().waitFor({timeout:45000})
    assert.equal(await desk.locator('.dc-open').count(),3)
    assert.deepEqual(await ribbon.locator('button').allTextContents(),['智询洞察',...names])
    assert.equal(await desk.locator('details.rd-lead[open]').count(),0)
  }
  const open = async name => {
    await click(name,ribbon)
    const panel = desk.locator('.ly[data-dimension="'+name+'"]')
    await panel.locator('.ly-reading').waitFor()
    await panel.getByText('正在读取全面明细').waitFor({state:'hidden'})
    assert.equal(await panel.locator('.ly-explanation[open]').count(),0)
    return panel
  }
  await resize(1366,768)
  const home = page.locator('.hp-home:visible')
  await home.locator('.hp-unit').first().waitFor({timeout:45000})
  assert.equal(await home.locator('nav button').count(),3)
  assert.equal(await home.locator('.hp-unit').count(),7)
  assert.equal(await home.locator('.hp-departments button').count(),88)
  await snap('01-选择组织')
  await home.getByLabel('查找单位或部门').fill('不存在的单位')
  await click('清空搜索',home)
  await click('查看集团画像',home)
  await checkCards(group)
  assert.deepEqual(await desk.locator('.dc-change').allTextContents(),['较上月 +3 人','较上月 +6 项','较上月 +2.4 个百分点'])
  await snap('02-集团洞察')
  await click('查看重点工作依据',desk)
  const dialog = desk.locator('.rd-dialog[open]')
  await dialog.getByText(/10 月为演示补值/).first().waitFor()
  assert.match(await dialog.innerText(),/灾备演练/)
  await snap('03-工作依据')
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await click('展开智询',desk)
  await desk.getByLabel('输入画像问题').waitFor()
  await click('汇报模式',desk)
  await click('退出汇报',desk)
  await click('收起洞察对话',desk)
  for (const name of group) {
    await open(name)
    await snap('组织-'+name)
  }
  await resize(1060,740)
  const chart = await open('组织结构')
  await snap('04-窄窗组织结构')
  await chart.locator('.hp-chart-first [title="信息科技二部"]').click()
  await desk.locator('.ix-leader[data-example="dept"]').waitFor()
  await checkCards(group)
  await resize(1366,768)
  await snap('05-部门洞察')
  const team = await open('组织结构')
  await team.locator('.hp-members summary').click()
  await team.locator('.hp-members [data-member]').filter({hasText:'高帆'}).first().click()
  await checkCards(employee)
  await click('返回信息科技二部',desk)
  await click('返回首页',desk)
  await click('员工画像',home)
  await desk.locator('.rg-person').first().waitFor()
  await snap('06-花名册')
  await desk.getByLabel('搜索员工').fill('高帆')
  await desk.locator('.rg-person').filter({hasText:'高帆'}).first().click()
  await checkCards(employee)
  assert.equal(await desk.locator('.rd-profile .sig-group').count(),2)
  assert.equal(await desk.locator('.review360 .rv-role').count(),3)
  assert.match(await desk.locator('.dc-item').nth(1).innerText(),/2025 年度考核[\s\S]*较上年 \+5\.6 分/)
  await snap('07-员工洞察')
  for (const name of employee) {
    await open(name)
    await snap('员工-'+name)
  }
  await click('智询洞察',ribbon)
  if (app) {
    await page.evaluate(()=>document.body.toggleAttribute('data-ds-dark-theme',true))
    await page.locator('.zx-hr[data-dark="true"]').waitFor()
    await resize(1060,750)
    await snap('08-深色员工')
    await resize(1366,768)
    await page.evaluate(()=>document.body.toggleAttribute('data-ds-dark-theme',false))
  }
  await click('返回花名册',desk)
  assert.equal(await desk.getByLabel('搜索员工').inputValue(),'高帆')
  await click('组织画像',desk)
  await click('AI 分析引擎',home)
  const manager = page.locator('.dm:visible')
  await manager.locator('.ga-tag').first().waitFor()
  assert.equal(await manager.locator('.ga-tag').count(),36)
  await click('工作台首页',manager)
  await click('确认工作台首页',manager)
  await home.locator('.hp-unit').first().waitFor()
  console.log('PASS 7 units, 88 departments, 3 changes, evidence, chat, report, 9 dimensions, drill-down, 360, roster and 36 tags')
}
