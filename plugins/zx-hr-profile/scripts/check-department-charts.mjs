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
  const [structure,staff,skills,hours]=names.map((_,i)=>cards.nth(i))
  assert.match(await structure.locator('header').innerText(),/2 项需关注/)
  assert.match(await staff.locator('header').innerText(),/正常/)
  assert.deepEqual(await structure.locator('.sr-pair b').allTextContents(),['10','12','6','4','4','4','2','1'])
  assert.equal(await structure.locator('.sr-pair[data-warn=true]').count(),3)
  assert.match(await structure.innerText(),/智能应用岗中级/)
  assert.equal(await staff.locator('.sr-stack').count(),4)
  assert.match(await staff.innerText(),/12\s*\/\s*20/)
  assert.match(await skills.innerText(),/智能应用开发缺少高级能力[\s\S]*培养[\s\S]*核心骨干[\s\S]*模型评测能力仍不完善/)
  assert.doesNotMatch(await skills.innerText(),/应用集成|优先验证/)
  assert.equal(await hours.locator('.oi-plot button').count(),6)
  assert.match(await hours.innerText(),/同班制 36 个部门中排第 1 位[\s\S]*1 人连续三个月高负荷/)
  assert.equal(await hours.locator('.di-average').count(),1)
  await hours.locator('.di-care summary').click()
  const person=await hours.locator('.di-care p').innerText()
  assert.ok(person.length>1)
  await hours.locator('.di-care summary').click()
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
      assert.equal(await card.locator('.di-findings .hr-insight-logo').count(),1)
      assert.ok(await card.locator('.di-finding p').count()>0&&await card.locator('.di-finding b').count()>0)
      assert.equal(await card.getByRole('button',{name:name+'维度详情'}).count(),1)
      assert.ok(await card.evaluate(el=>{
        const rect=q=>el.querySelector(q).getBoundingClientRect()
        const reading=rect('.di-findings'),fig=rect('figure')
        return fig.height>60&&(rect('.di-body').width>=1050?fig.right<=reading.left+1:fig.right<=reading.left+1||reading.bottom<=fig.top+1)
      }),name+' '+width)
      assert.deepEqual(await card.locator('figure,figure div,.di-findings').evaluateAll(ns=>ns.filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.clientWidth,n.scrollWidth])),[],name+' '+width)
      if(out&&width!==940)await card.screenshot({path:join(out,name+'-首页-'+(width||'桌面')+'.png'),animations:'disabled'})
    }
  }
  if(!desktop){
    await page.setViewportSize({width:1440,height:1000})
    await page.evaluate(()=>document.body.removeAttribute('data-ds-dark-theme'))
  }
  for(const [i,name] of names.entries()){
    await button(name+'维度详情').click()
    await at('.sr-review .sr-'+['roles','ages','ability','load'][i]).waitFor()
    await button('返回智询洞察').click()
    await cards.last().waitFor()
  }
  await button('汇报').click()
  await at('.oi-board[data-report=true] .di-card').last().waitFor()
  assert.equal(await cards.locator('.di-care').count(),0)
  assert.ok(!(await hours.innerText()).includes(person))
  assert.equal(await cards.locator('figure').count(),4)
  assert.equal(await cards.locator('.di-findings').count(),4)
  assert.equal(await cards.locator('button[aria-label$="维度详情"]').count(),0)
  await button('汇报').click()
  await at('.oi-board[data-report=false] .di-card').last().waitFor()
  await at('.v2-main:visible').first().evaluate(el=>el.scrollTop=0)
  console.log('PASS four department figures, one chart beside analysis, care privacy, four detail returns and report')
}
