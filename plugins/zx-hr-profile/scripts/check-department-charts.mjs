import assert from 'node:assert/strict'
import {join} from 'node:path'
export async function checkDepartmentCharts(page,out,desktop=false){
 const root=page.locator('.zx-hr:visible').first()
 const at=q=>root.locator(q)
 const click=name=>root.getByRole('button',{name,exact:true}).first().click()
 const cards=at('.oi-review [data-item]')
 const board=at('.oi-review')
 await at('.dm-section').first().waitFor()
 assert.equal(await board.locator('[data-evidence=staffing]').count(),0)
 assert.equal(await board.locator('[data-evidence=structure] .sr-block').count(),1)
 assert.match(await board.innerText(),/模型评测能力仍不完善[\s\S]*智能应用开发缺少高级能力/)
 assert.doesNotMatch(await board.innerText(),/优先验证|应用集成/)
 assert.deepEqual(await cards.evaluateAll(ns=>ns.map(n=>n.dataset.item)),['register','advanced','load','pressure','care','allocation'])
 assert.match(await board.innerText(),/连续 11 个月超线/)
 assert.match(await at('.ev-links').innerText(),/1 \/ 35/)
 assert.match(await at('.ev-grid').innerText(),/当日实际到岗\s*20\s*人[\s\S]*126.53[\s\S]*当日休假\s*1\s*人[\s\S]*当日出差\s*1\s*人/)
 assert.match(await at('.di-rank').innerText(),/集团饱和度排名/)
 assert.match(await at('.ev-saturation').innerText(),/126.53%\s*↑\s*17.71[\s\S]*年均\s*119.95%\s*↑\s*14.02/)
 assert.match(await at('.sr-load').innerText(),/重点关注[\s\S]*最高的 10%[\s\S]*负荷压力持续偏高[\s\S]*168[\s\S]*91[\s\S]*16 人[\s\S]*11 人/)
 assert.equal(await at('.dm-rank-history [data-risk=true]').count(),5)
 assert.equal(await at('.sr-load [data-priority=true]').isVisible(),true)
 assert.doesNotMatch(await at('.sr-load').innerText(),/跃升|升至|位居/)
 const names=at('.di-care')
 assert.equal(await names.locator('p').count(),0)
 await names.locator('button').click()
 const person=await names.locator('p').innerText()
 assert(person.length>1)
 await names.locator('button').click()
 const proofs=await cards.evaluateAll(ns=>ns.map(n=>[n.dataset.item,n.querySelector('figure').textContent,n.querySelector('.di-finding').textContent]))
 for(const width of desktop?[0]:[1440,1240,940,768]){
  if(width){
    await page.setViewportSize({width,height:1050})
    await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),width===1240||width===768)
    await page.waitForTimeout(180)
  }
  if(out)await at('.oi-grid .oi-summary').nth(1).screenshot({path:join(out,'运行卡-'+width+'.png')})
  assert.deepEqual(await at('.ev-grid span,.ev-grid strong,.ev-grid b').evaluateAll(ns=>ns.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className+n.textContent)),[],String(width))
  if(out&&width>=1240)await at('.oi-grid').screenshot({path:join(out,'首卡-'+width+'.png')})
  if(out&&width===1440)for(const key of ['capability','effort','structure'])await board.locator('[data-evidence='+key+']').screenshot({path:join(out,key+'-首页.png')})
  for(const item of await cards.all()){
    const key=await item.getAttribute('data-item')
    if(out&&width!==940)await item.screenshot({path:join(out,key+'-'+width+'.png'),animations:'disabled'})
    assert.deepEqual(await item.locator('figure,figure div,table,.di-findings').evaluateAll(ns=>ns.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>n.className)),[],key+' '+width)
    assert.equal(await item.locator('header [data-alert=true]').count(),1)
  }
 }
 if(!desktop){await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>document.body.removeAttribute('data-ds-dark-theme'))}
 for(const [i,label] of ['组织结构','人员配置','组织能力','工作投入'].entries()){
   if(i===1)await at('[data-team-row=人员配置]').click()
   else await click(label+'维度详情')
   await at('.sr-top').waitFor()
   await page.mouse.move(1,1)
   if(i>0){
    assert.equal(await at('.dm-review [data-item]').count(),8)
    assert.equal(await at(i===1?'.pf-summary':'.dm-review .sr-top + .dm-brief').count(),1)
    assert.equal(await at('.dm-review [data-problem=false] .di-findings').count(),0)
    assert.equal(await at('.dm-review [data-problem=true] .di-finding').count(),await at('.dm-review [data-problem=true]').count())
    assert.equal(await at('.dm-review figure').count(),8)
    if(out)await at(i===1?'.pf-summary':'.dm-review .dm-brief').screenshot({path:join(out,label+'-摘要.png')})
    for(const [id,graph,copy] of proofs){
      const item=at('.dm-review [data-item="'+id+'"]')
      if(!await item.count())continue
      assert.equal(await item.locator('figure').textContent(),graph)
      assert.equal(await item.locator('.di-finding').textContent(),copy)
    }
    if(out)await at(i===1?'.pf-section':'.dm-area').first().screenshot({path:join(out,label+'-详情.png')})
   }
   if(i===2){
     await at('.ca-heat tbody button').filter({hasText:'智能应用开发'}).click()
     assert.match(await at('.ca-note').innerText(),/开发/)
     assert.match(await at('.ca-score').first().innerText(),/低于要求\s*2 人/)
     await at('.ca-heat tbody button').filter({hasText:'模型评测'}).click()
     assert.match(await at('.ca-note').innerText(),/中高级/)
     assert.equal(await at('.ca-card').count(),8)
     if(out)await at('.dm-area').first().screenshot({path:join(out,'技能联动.png')})
   }
   await click('返回智询洞察')
   await cards.last().waitFor()
 }
 const tools=root.getByRole('tab',{name:'通用工具',exact:true})
 if(await tools.count()){
   await tools.click()
   assert.equal(await root.getByRole('button',{name:'上报文件生成',exact:true}).count(),1)
   await root.getByRole('tab',{name:'画像',exact:true}).click()
   assert.equal(await names.locator('p').count(),0)
   assert.ok(!(await board.innerText()).includes(person))
 }else{
 await click('汇报')
 await at('.oi-board[data-report=true] .di-card').last().waitFor()
 assert.equal(await names.count(),0)
 assert.equal(await at('.dm-questions').count(),0)
 assert.ok(!(await board.innerText()).includes(person))
 assert.equal(await board.locator('button[aria-label$="维度详情"]').count(),0)
 await click('汇报')
 await at('.oi-board[data-report=false] .di-card').last().waitFor()
 }
 await at('.v2-main:visible').first().evaluate(el=>el.scrollTop=0)
 console.log('PASS shared graphs, alert-only extraction, all detail routes, 24 analyses and privacy after return')
}
