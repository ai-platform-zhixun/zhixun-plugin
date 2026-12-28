import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function checkDepartmentCharts(page,out,desktop=false){
  const root=page.locator('.zx-hr:visible').first()
  const at=q=>root.locator(q)
  const button=name=>root.getByRole('button',{name,exact:true}).first()
  const cards=at('.oi-review .di-card')
  const names=['组织结构','人员配置','组织能力','工时投入']
  await at('.sr-briefs').first().waitFor()
  assert.equal(await cards.count(),4,'four department charts must be visible without opening details')
  const roleCard=cards.nth(0),grades=cards.nth(1),skills=cards.nth(2),hours=cards.nth(3)
  assert.match(await roleCard.locator('figure').innerText(),/智能产品部[\s\S]*应用工程师[\s\S]*10[\s\S]*10[\s\S]*9/)
  assert.deepEqual(await grades.locator('.sr-pair b').allTextContents(),['10','12','6','4','4','4'])
  assert.equal(await grades.locator('.sr-stack').count(),4)
  assert.match(await skills.locator('.sr-reading').innerText(),/模型评测.*3 人/)
  const choices=skills.locator('figure button')
  const before=await skills.locator('.sr-reading').innerText()
  await choices.nth(1).click()
  assert.notEqual(await skills.locator('.sr-reading').innerText(),before)
  assert.equal(await choices.nth(1).getAttribute('aria-pressed'),'true')
  await choices.first().click()
  assert.equal(await hours.locator('.oi-plot button').count(),6)
  assert.match(await hours.locator('figure').innerText(),/应用工程师[\s\S]*3\s*\/\s*10/)
  for(const width of desktop?[0]:[1440,1240,940,768]){
    if(width){
      await page.setViewportSize({width,height:1000})
      await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),width===1240||width===768)
      await page.waitForTimeout(210)
    }
    for(const [i,name] of names.entries()){
      const card=cards.nth(i)
      await card.scrollIntoViewIfNeeded()
      assert.equal(await card.locator('figure').count(),1)
      assert.equal(await card.locator('.sr-reading .hr-insight-logo').count(),1)
      assert.deepEqual(await card.locator('.sr-reading b').allTextContents(),['分析','建议'])
      assert.equal(await card.getByRole('button',{name:name+'维度详情'}).count(),1)
      assert.ok(await card.evaluate(el=>{
        const rect=q=>el.querySelector(q).getBoundingClientRect()
        const reading=rect('.sr-reading'),logo=rect('.sr-reading strong')
        return rect('figure').bottom<=reading.top+1&&rect('figure').height>60&&
          Math.abs(logo.top+logo.height/2-reading.top-reading.height/2)<3
      }),name+' '+width)
      assert.deepEqual(await card.locator('figure,figure div,.sr-reading').evaluateAll(ns=>ns.filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.clientWidth,n.scrollWidth])),[],name+' '+width)
      if(out&&width!==940)await card.screenshot({path:join(out,name+'-首页-'+(width||'桌面')+'.png'),animations:'disabled'})
    }
  }
  if(!desktop){
    await page.setViewportSize({width:1440,height:1000})
    await page.evaluate(()=>document.body.removeAttribute('data-ds-dark-theme'))
  }
  for(const [i,name] of names.entries()){
    await button(name+'维度详情').click()
    await at('.sr-review .sr-'+['roles','grades','ability','load'][i]).waitFor()
    await button('返回智询洞察').click()
    await cards.last().waitFor()
  }
  await button('汇报').click()
  await at('.oi-board[data-report=true] .di-card').last().waitFor()
  assert.equal(await cards.locator('figure').count(),4)
  assert.equal(await cards.locator('.sr-reading').count(),4)
  assert.equal(await cards.locator('button[aria-label$="维度详情"]').count(),0)
  await button('汇报').click()
  await at('.oi-board[data-report=false] .di-card').last().waitFor()
  await at('.v2-main:visible').first().evaluate(el=>el.scrollTop=0)
  console.log('PASS four department figures, evidence before analysis and advice, skill selection, four detail returns and report')
}
