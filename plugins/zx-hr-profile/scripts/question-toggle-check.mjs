import assert from 'node:assert/strict'

// Exercise the visible input panel, not the separate follow-up links on the canvas.
export async function checkQuestionToggle(desk, insight, capture) {
  const name=insight?'洞察':'维度'
  const open=insight?'展开洞察对话':'展开智询'
  const close=insight?'收起洞察对话':'收起智询'
  const button=(root,label)=>root.getByRole('button',{name:label,exact:true})
  await button(desk,open).click()
  const rail=desk.locator('.hr-rail:visible')
  const chips=rail.locator(insight?'.ix-prompts button':'.hw-suggestions button')
  const toggle=rail.locator('.hr-question-toggle')
  const stop=button(rail,'停止生成')
  const collapsed=async()=>{
    assert.equal(await chips.count(),0,name+'会话已有消息时默认收起问题')
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  }
  await chips.first().waitFor()
  await chips.first().click()
  await stop.waitFor()
  await collapsed()
  await stop.waitFor({state:'hidden'})
  await collapsed()
  await capture(name+'回答后收起')
  await toggle.click()
  await chips.first().waitFor()
  assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  assert.ok(await chips.last().evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.hr-chat').getBoundingClientRect().bottom+2))
  await capture(name+'手动展开')
  await chips.first().click()
  await stop.waitFor()
  await collapsed()
  await stop.click()
  await collapsed()
  await button(rail,close).click()
  await button(desk,open).click()
  await collapsed()
  await button(rail,'新建对话').click()
  await chips.first().waitFor()
  assert.equal(await rail.locator('.hw-chat,[data-scoped-turn]').count(),0)
  await button(rail,close).click()
  console.log('PASS',name,'empty, generating, answered, manual expand, next send, stop, reopen and clear')
}
