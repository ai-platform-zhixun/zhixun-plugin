import assert from 'node:assert/strict'

export async function checkDemo({ page, desk }) {
  let generation = 0
  page.on('request', request => {
    if (request.url().endsWith('api/zx-hr-profile/v1') && request.postDataJSON()?.op === 'generate') generation++
  })
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await desk.locator('nav.hw-tabs:visible').getByText('概览', { exact: true }).click({ timeout: 40000 })
  const rail = desk.locator('.hr-rail:visible')
  const field = rail.getByLabel('输入画像问题')
  const log = rail.getByRole('log')
  await rail.getByText('本地演示', { exact: true }).waitFor()
  assert.equal(await rail.locator('select.px-model,button.px-model').count(), 0)
  assert.equal(await field.getAttribute('contenteditable'), 'true')
  async function ask(text) {
    await field.click()
    await field.pressSequentially(text)
    await field.press('Enter')
    await rail.getByLabel('停止生成',{exact:true}).waitFor()
  }
  await ask('统计人员状态')
  const turn = log.locator('[data-scoped-turn]').last()
  await turn.getByText(/当前组织在册/).first().waitFor()
  const first = await turn.innerText()
  await rail.getByLabel('提问',{exact:true}).waitFor()
  assert.match(await turn.innerText(), /在岗率 [\d.]+%/)
  assert.ok((await turn.innerText()).length > first.length)
  assert.equal(await log.locator('[aria-haspopup=dialog]').count(), 0)
  await ask('你是什么模型？')
  await rail.getByLabel('停止生成',{exact:true}).click()
  await rail.getByLabel('新建对话').click()
  await page.waitForTimeout(1800)
  assert.equal(await log.locator('[data-scoped-turn]').count(), 0)
  assert.equal(generation, 0)
  console.log('PASS native local demo, incremental status, no picker, usage or generation, stop, clear')
}
