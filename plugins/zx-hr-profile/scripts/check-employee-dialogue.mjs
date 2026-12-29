import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function checkEmployeeDialogue(page,shell,out){
  const chat=shell.locator('.pf-chat'),board=shell.locator('.ep-board')
  const click=(locator,name)=>locator.getByRole('button',{name,exact:true}).first().click({timeout:6000})
  const prompt=chat.locator('.ep-prompts')
  const ask=async question=>{
    const input=chat.locator('textarea:visible,[contenteditable=true]:visible').first()
    await input.fill(question)
    await input.press('Enter')
  }
  const decision=key=>board.locator('[data-decision="'+key+'"]')
  const proof=async()=>board.locator('.ep-section').evaluateAll(els=>els.map(el=>Number(el.dataset.topic)))
  const screenshot=async name=>{
    if(!out)return
    const rect=await shell.boundingBox()
    if(rect)await page.screenshot({path:join(out,name+'.png'),clip:{...rect,height:Math.min(910,rect.height)},timeout:6000})
  }
  await prompt.waitFor({timeout:6000})
  assert.match(await chat.locator('small').first().innerText(),/拟真演示/)
  assert.equal(await prompt.locator('[role=group] button').count(),4)
  const questions=[]
  for(const tab of ['选人授权','任职评价','梯队建设','调配取舍']){
    await click(prompt,tab)
    questions.push(...await prompt.locator('.hw-suggestions button').allTextContents())
  }
  assert.equal(new Set(questions).size,20)
  await screenshot('推荐问题')
  const started=Date.now()
  await prompt.locator('.hw-suggestions button').first().click()
  await chat.locator('.hr-loading').first().waitFor({timeout:2200})
  await board.locator('.ep-wait[aria-busy=true]').waitFor({timeout:2000})
  assert.equal(await board.locator('.ep-decision').count(),0)
  await screenshot('等待联动')
  await decision('move').waitFor({timeout:8000})
  const duration=Date.now()-started
  assert.ok(duration>=1500)
  assert.deepEqual(await proof(),[2,5,1])
  assert.ok((await chat.innerText()).includes(await board.locator('.ep-judgement p:first-child').evaluate(el=>el.lastChild.textContent)))
  await screenshot('调配取舍')
  await board.locator('.ep-proof button').nth(1).click()
  assert.equal(await board.locator('.ep-section:focus').getAttribute('data-topic'),'5')
  await ask('这个判断的依据呢？')
  await board.locator('.ep-compare').waitFor({timeout:8000})
  assert.equal(await board.locator('.ep-compare tbody tr').count(),3)
  await screenshot('对照依据')
  await ask('那原部门怎么办？')
  await decision('backup').waitFor({timeout:8000})
  assert.deepEqual(await proof(),[2,1,0])
  await click(chat,'展开推荐问题')
  await click(prompt,'任职评价')
  await prompt.locator('.hw-suggestions button').last().click()
  await board.locator('.ep-wait').waitFor({timeout:2000})
  await page.waitForTimeout(1200)
  await page.keyboard.press('Escape')
  await decision('backup').waitFor({timeout:3000})
  await chat.locator('.ep-replay').first().click()
  await decision('move').waitFor({timeout:3000})
  if(!await chat.isVisible())await click(shell,'展开智询')
  await ask('把投入和敬业度放在一起看')
  await decision('sustain').waitFor({timeout:8000})
  assert.deepEqual(await proof(),[5,6,1])
  await screenshot('投入与回访')
  await click(decision('sustain'),'返回原画像')
  assert.equal(await board.locator('.ec-tile').count(),6)
  assert.equal(await board.locator('.ep-section').count(),0)
  await click(chat,'新建对话')
  assert.equal(await chat.locator('.ep-replay').count(),0)
  assert.equal(await prompt.locator('.hw-suggestions button').count(),5)
  console.log('PASS employee canvas',duration,'ms, 20 prompts, linked evidence, follow-up, interruption, replay and reset')
}
