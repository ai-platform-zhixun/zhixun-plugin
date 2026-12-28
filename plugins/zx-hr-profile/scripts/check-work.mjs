import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function checkWork(page,out,desktop=false){
  const root=page.locator('.zx-hr:visible').first()
  const at=q=>root.locator(q)
  const click=name=>root.getByRole('button',{name,exact:true}).first().click()
  const save=async(q,name)=>{if(out)await at(q).first().screenshot({path:join(out,name+'.png'),animations:'disabled'})}
  const enter=async()=>{
    await click('查看智能产品部画像')
    await at('.wp-card').waitFor()
    await at('.wp-card h2 button').click()
    await at('[data-topic="2"]:focus').waitFor()
    assert.equal(await at('.od-stack>section:last-child .wp-grid').count(),1)
    assert.equal(await at('.pr-dimensions button:has-text("重点工作")').count(),0)
  }
  const open=async()=>{
    await click('人力知识库')
    await click('知识管理')
    await at('.kb-config .chooseBtn').waitFor()
    await click('岗位与人员')
    await click('重点工作')
    await at('.we-form').waitFor()
  }
  const back=async()=>{
    await click('工作台首页')
    await click('确认工作台首页')
    await at('.hp-unit').first().waitFor()
  }
  await enter()
  assert.equal(await at('.wp-row').count(),13)
  assert.equal(await at('.wp-group').count(),5)
  assert.match(await at('.wp-reading').innerText(),/模型评测.*3 人.*验证/s)
  for(const width of desktop?[0]:[1440,1240,940,768,1720]){
    if(width){
      await page.setViewportSize({width,height:1080})
      await page.evaluate(dark=>document.body.toggleAttribute('data-ds-dark-theme',dark),width===1240||width===768)
      await page.waitForTimeout(200)
    }
    assert.deepEqual(await at('.wp-grid,.wp-row,.wp-detail,.wp-kpis,.wp-card,.wp-skills,.wp-direction,.wp-tools').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[],String(width))
    if(!width||width===1440||width===1240||width===768)await save('[data-topic="2"]','重点工作-'+(width||'桌面'))
  }
  await at('.wp-skills button').filter({hasText:'模型评测'}).first().click()
  assert.equal(await at('.wp-row').count(),4)
  await at('.wp-tools select').selectOption('知识工程')
  assert.equal(await at('.wp-row').count(),2)
  assert.match(await at('.wp-reading').innerText(),/知识工程.*同名记录/)
  await at('.wp-tools select').selectOption('')
  await click('工作台首页')
  await open()
  await save('.da-sheet','配置重点工作')
  const skill=at('.we-item input[aria-label="事项所需技能"]').first()
  await skill.fill('应用集成、代码检索')
  await at('.we-item input[aria-label="阶段目标"]').first().fill('验证两个试点系统的代码检索')
  await click('应用到组织画像')
  await back()
  await enter()
  assert.match(await at('.wp-grid').innerText(),/验证两个试点系统的代码检索/)
  assert.match(await at('.wp-source').innerText(),/代码检索/)
  await click('工作台首页')
  await open()
  await click('恢复原方案')
  await click('应用到组织画像')
  await back()
  await enter()
  assert.doesNotMatch(await at('.wp-grid').innerText(),/验证两个试点系统的代码检索/)
  await click('工作台首页')
  console.log('PASS five directions, thirteen priorities, skill filter, knowledge edits, return and reset')
}
