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
  await at('.pr-dimensions button:has-text("组织结构")').click()
  await at('.sr-review').waitFor()
  const text=()=>at('.sr-review').innerText()
  assert.match(await text(),/初级.*中级/s)
  assert.match(await text(),/中级少 2 人/)
  assert.match(await text(),/最多 2 名/)
  assert.equal(await page.locator('.sr-block').count(),4)
  assert.equal(await page.locator('.sr-reading').count(),4)
  for(const [width,dark] of [[1440,false],[1240,true],[940,false],[768,true]]){
    await page.setViewportSize({width,height:960})
    await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),dark)
    await page.waitForTimeout(220)
    const overflow=await page.locator('.sr-review,.sr-review *').evaluateAll(nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className).slice(0,8))
    assert.deepEqual(overflow,[])
    if(width>=1200)for(const id of ['roles','seats','managers','grades'])await snapshot('.sr-'+id,id+'-'+width)
  }
  assert.doesNotMatch(await text(),/数据库参考|知识库方案/)
  assert.match(await text(),/部门目标/)
  await at('.sr-exact summary').click()
  assert.match(await text(),/中级 4 人/)
  await at('.sr-exact summary').click()
  const layers=await page.locator('.sr-pair div,.sr-stack b').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundImage))
  assert(layers.length>6&&layers.every(x=>x.includes('gradient')))
  await button('返回智询洞察').click()
  await at('.oi-grid').waitFor()
  assert.match(await at('.oi-grid').innerText(),/2 项需关注/)
  await button('组织结构维度详情').click()
  await at('.sr-review').waitFor()
  assert.match(await text(),/中级少 2 人/)
  console.log('PASS department structure / local data / charts / themes / both entrances')
}
