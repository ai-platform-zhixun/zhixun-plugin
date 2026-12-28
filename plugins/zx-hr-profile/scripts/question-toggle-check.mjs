import assert from 'node:assert/strict'

// Exercise the visible input panel, not the separate follow-up links on the canvas.
export async function checkQuestionToggle(desk, insight, capture) {
  const name=insight?'洞察':'维度'
  const open='展开智询'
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
  const sent = performance.now()
  await chips.first().click()
  await stop.waitFor()
  await collapsed()
  const loading = rail.locator('.hr-loading:visible').first()
  await loading.waitFor()
  // Sample the visible transitions without the increasing delay of locator retries.
  const waitUntilGone = selector => rail.evaluate(async (el, query) => {
    const deadline = performance.now() + 10000
    while (el.querySelector(query)?.getClientRects().length) {
      if (performance.now() > deadline) throw new Error('回答超时 ' + query)
      await new Promise(resolve => setTimeout(resolve, 20))
    }
  }, selector)
  await waitUntilGone('.hr-loading')
  const first = performance.now() - sent
  await waitUntilGone('[aria-label="停止生成"]')
  await stop.waitFor({ state: 'hidden' })
  const total = performance.now() - sent
  assert.ok(first >= 900 && total >= 1650, name + '应先显示生成状态，再分段回答')
  console.log('PASS', name, '首段', Math.round(first), 'ms，回答完成', Math.round(total), 'ms')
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
