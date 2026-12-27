import assert from 'node:assert/strict'

// One manager and one engineer. Follow the public directory, with no names or IDs in the script.
export async function checkRosterSamples({page,desk,capture}) {
  page.setDefaultTimeout(25000)
  await page.getByRole('button',{name:'员工画像',exact:true}).click()
  const items=[
    ['集团本部','商品一部','商品一部总监','农产品研究',3],
    ['飞创公司','交易产品一部','软件开发工程师','交易系统开发',0],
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
    const lead=await home.locator('.rd-lead').innerText()
    assert.equal(await home.locator('.rd-dim').count(),5)
    assert.match(lead,/近期分工/)
    assert.match(lead,/绩效与成果/)
    const task=lead.match(/“([^”]+)”/)?.[1]
    assert.ok(task)
    assert.doesNotMatch(lead,/undefined|NaN|本人|null ·|DCE试用/)
    await capture(unit+'员工洞察')
    for(const name of ['基本信息','关键历练','能力素质','成就信息','工作投入']){
      await desk.locator('.hw-tabs').getByRole('button',{name,exact:true}).click()
      const panel=desk.locator('.ly[data-dimension="'+name+'"]')
      await panel.locator('.ly-reading').waitFor()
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
  await desk.getByRole('button',{name:'返回首页',exact:true}).click()
}
