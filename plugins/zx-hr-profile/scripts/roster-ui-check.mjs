import assert from 'node:assert/strict'

// One manager and one engineer. Follow the public directory, with no names or IDs in the script.
export async function checkRosterSamples({page,desk,capture}) {
  page.setDefaultTimeout(25000)
  await page.getByRole('button',{name:'员工画像',exact:true}).click()
  const items=[
    ['集团本部','商品一部','商品一部总监','农产品研究',3],
    ['飞创公司','交易产品部','软件开发工程师','交易系统开发',0],
  ]
  for(const [unit,dept,post,specialty,groups] of items){
    const accounts=desk.locator('.rg-person')
    await accounts.first().waitFor()
    await desk.locator('button[title="'+unit+'"]').click()
    await desk.locator('button[title="'+dept+'"]').click()
    await desk.locator('th').filter({hasText:'轮岗'}).first().waitFor()
    const row=desk.locator('tr').filter({has:page.getByText(post,{exact:true})}).first()
    await row.locator('.rg-person').click()
    const home=desk.locator('.ix-leader')
    await home.locator('.rd-lead').waitFor()
    await home.locator('details.rd-lead > summary').click()
    const lead=await home.locator('.rd-lead').innerText()
    assert.equal(await home.locator('.rd-dim').count(),5)
    assert.match(lead,/近期分工/)
    assert.match(lead,/绩效与成果/)
    const task=lead.match(/“([^”]+)”/)?.[1]
    assert.ok(task)
    assert.doesNotMatch(lead,/undefined|NaN|本人|null ·|DCE试用/)
    await capture(unit+'员工洞察')
    assert.match(lead,unit==='飞创公司'?/2023 年考核.*2026 年 11 月/:/2025 年考核.*2026 年 11 月/)
    const annual=home.locator('.rd-profile .rd-tags button').filter({hasText:/2023年|2025年|三年/}).first()
    await annual.click()
    const tag=desk.locator('dialog.signal-dialog[open] dl')
    await tag.waitFor()
    assert.match(await tag.innerText(),/年度绩效考核/)
    await page.keyboard.press('Escape')
    await home.locator('.rd-lead li').nth(3).locator('button').click()
    const basis=desk.locator('dialog.ix-evidence[open] .ix-facts')
    await basis.waitFor()
    assert.ok((await basis.innerText()).includes(task))
    assert.doesNotMatch(await basis.innerText(),/当前范围没有足够的记录|\*/)
    await page.keyboard.press('Escape')
    if(unit==='飞创公司'){
      await home.locator('.rd-foot').getByRole('button',{name:'生成汇报',exact:true}).click()
      const report=home.locator('dialog[open]')
      await report.getByRole('button',{name:'完整汇报',exact:true}).click()
      await report.locator('pre').waitFor()
      const content=await report.locator('pre').innerText()
      assert.ok(content.includes(task))
      assert.doesNotMatch(content,/当前范围没有足够的记录|本月无出差|担任参与人/)
      await page.keyboard.press('Escape')
      await home.locator('.rd-prompts').getByRole('button',{name:'这项工作下一步看什么？',exact:true}).click()
      const reply=desk.locator('.ix-chat [role="log"]')
      await reply.getByText(task,{exact:false}).first().waitFor()
      await desk.locator('.ix[data-generating]').waitFor({state:'hidden'})
      assert.doesNotMatch(await reply.innerText(),/暂不支持|暂无预设/)
      assert.equal(await reply.locator('.ix-prompts button').count(),0)
      await capture(unit+'员工追问')
      await desk.getByLabel('收起洞察对话',{exact:true}).click()
    }
    for(const name of ['基本信息','关键历练','能力素质','成就信息','工作投入']){
      await desk.locator('.pr-dimensions').getByRole('button',{name,exact:true}).click()
      const panel=desk.locator('.ly[data-dimension="'+name+'"]')
      await panel.locator('.ly-reading').waitFor()
      await panel.locator('.ly-explanation:not([open]) summary').first().click()
      if(name==='能力素质'){
        const radar=panel.locator('.review360')
        await radar.locator('q').waitFor()
        assert.ok((await radar.locator('q').innerText()).includes(task))
        const n=await radar.locator('svg').count()
        assert.ok(groups?n===groups:n===2||n===3)
        await capture(unit+'能力素质')
      }else if(name==='关键历练'){
        assert.ok((await panel.innerText()).includes(specialty))
      }else if(name==='成就信息'){
        assert.ok((await panel.innerText()).includes(task))
        await capture(unit+'成就信息')
      }
      assert.doesNotMatch(await panel.locator('.ly-reading').first().innerText(),/undefined|NaN|本人|null ·/)
    }
    await desk.getByRole('button',{name:'返回花名册',exact:true}).click()
    await accounts.first().waitFor()
    console.log('PASS sampled employee',unit,dept,post,'profile and five dimensions')
  }
  await page.getByRole('button',{name:'工作台首页',exact:true}).click()
  await page.locator('.hp-unit').first().waitFor()
  assert.equal(await page.locator('.hp-unit').count(),7)
}
