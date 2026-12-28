import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function checkStructure(page,out){
  page.setDefaultTimeout(12000)
  const button=name=>page.getByRole('button',{name,exact:true})
  const at=selector=>page.locator(selector).first()
  const snapshot=async(selector,name)=>{
    if(out)await at(selector).screenshot({path:join(out,name+'.png'),animations:'disabled'})
  }
  await button('查看智能产品部画像').click()
  await at('.oi-grid').waitFor()
  await snapshot('.oi-grid','洞察三卡')
  assert.match(await at('.od-summary').innerText(),/应用岗.*连续三个月高负荷/)
  assert.match(await at('.sr-briefs').innerText(),/岗位和部门可同时达标/)
  await snapshot('.od-summary','综合洞察')
  await snapshot('.sr-briefs','两维研判')
  await at('.pr-dimensions button:has-text("组织结构")').click()
  await at('.sr-review').waitFor()
  const text=()=>at('.sr-review').innerText()
  assert.doesNotMatch(await text(),/职级配置/)
  assert.match(await text(),/最多 2 名/)
  assert.equal(await page.locator('.sr-block').count(),3)
  for(const id of ['roles','seats','managers'])await snapshot('.sr-'+id,id+'-1440')
  await button('返回智询洞察').click()
  await button('人员配置维度详情').click()
  await at('.sr-grades').waitFor()
  assert.match(await text(),/年龄结构.*新老员工搭配/s)
  assert.match(await text(),/初级.*中级/s)
  assert.match(await text(),/中级少 2 人/)
  assert.equal(await page.locator('.sr-block').count(),3)
  assert.equal(await page.locator('.sr-reading').count(),3)
  for(const [width,dark] of [[1440,false],[1240,true],[940,false],[768,true]]){
    await page.setViewportSize({width,height:960})
    await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),dark)
    await page.waitForTimeout(220)
    const overflow=await page.locator('.sr-review,.sr-review *').evaluateAll(nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className).slice(0,8))
    assert.deepEqual(overflow,[])
    const alignment=await page.locator('.sr-reading').evaluateAll(rows=>{
      const mid=node=>{const r=node.getBoundingClientRect();return r.top+r.height/2}
      const brand=document.querySelector('.pr-dimensions button[aria-expanded] img')?.src
      return rows.map(row=>{
        const label=row.querySelector('strong')
        const logo=label.querySelector('img')
        return {logo:!!brand&&logo?.src===brand&&logo.naturalWidth>0,
          centered:Math.abs(mid(label)-mid(row))<=1&&!!logo&&Math.abs(mid(logo)-mid(label))<=1}
      })
    })
    assert.deepEqual(alignment,Array(3).fill({logo:true,centered:true}))
    console.log('PASS insight logo and vertical center',width,dark)
    if(width===1440)await snapshot('.sr-grades .sr-reading','智询洞察')

    if(width>=1200)for(const id of ['grades','ages','tenure'])await snapshot('.sr-'+id,id+'-'+width)
  }
  assert.doesNotMatch(await text(),/数据库参考|知识库方案/)
  assert.match(await text(),/部门目标/)
  await at('.sr-scenario summary').click()
  assert.match(await at('.sr-scenario').innerText(),/11 人.*55%.*5 人.*25%.*4 人.*20%/s)
  await snapshot('.sr-scenario','方案测算')
  await at('.sr-scenario summary').click()
  await at('.sr-exact summary').click()
  assert.match(await text(),/中级 4 人/)
  await at('.sr-exact summary').click()
  const layers=await page.locator('.sr-pair div,.sr-stack b').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundImage))
  assert(layers.length>6&&layers.every(x=>x.includes('gradient')))
  await button('返回智询洞察').click()
  await at('.oi-grid').waitFor()
  assert.match(await at('.oi-grid').innerText(),/2 项需关注/)
  for(const [name,first,parts] of [['组织能力','ability',['ability','register','training']],['工时投入','load',['load','pressure','allocation']]]){
    await at('.pr-dimensions button:has-text("'+name+'")').click()
    await at('.sr-'+first).waitFor()
    assert.equal(await page.locator('.sr-reading').count(),3)
    if(first==='ability'){
      assert.match(await text(),/9 条.*7 人/s)
      await button('全部技能').click()
      await at('.ev-skill button:nth-of-type(2)').click()
    }else assert.match(await text(),/817 小时/)
    for(const width of [1440,1240,940,768]){
      await page.setViewportSize({width,height:960})
      await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),width===1240||width===768)
      await page.waitForTimeout(230)
      assert.deepEqual(await page.locator('.sr-review,.sr-body,.sr-block,.ev-split').evaluateAll(ns=>ns.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[])
      if(width>=1200)for(const id of parts)await snapshot('.sr-'+id,id+'-'+width)
    }
    await button('返回智询洞察').click()
    await at('.oi-grid').waitFor()
  }
  await button('组织结构维度详情').click()
  await at('.sr-roles').waitFor()
  console.log('PASS department structure / local data / charts / themes / both entrances')
}
