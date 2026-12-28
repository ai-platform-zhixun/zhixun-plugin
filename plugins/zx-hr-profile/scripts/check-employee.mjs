import assert from 'node:assert/strict'
import {join} from 'node:path'

// Limit this check and any local screenshots to the synthetic department.
export async function checkEmployee(page,out,{desktop=false}={}){
  const shell=page.locator('.zx-hr:visible').first()
  const at=selector=>shell.locator(selector)
  const click=(locator,name)=>locator.getByRole('button',{name,exact:true}).first().click({timeout:16000})
  const board=at('.ep-board')
  const save=async(name,locator=board)=>{
    if(out)await locator.screenshot({path:join(out,name+'.png'),animations:'disabled',timeout:10000})
  }
  await click(shell,'员工画像')
  await click(at('.rb-nav'),'飞创公司')
  await click(at('.rb-nav'),'智能产品部')
  const list=at('.rb-members tbody td:first-child button:visible')
  await list.first().waitFor()
  const desired=process.env.HR_EMPLOYEE_EXAMPLE
  if(desired){
    const target=list.filter({hasText:desired})
    if(!await target.count())await click(at('.rb-members'),'下一页')
    await target.click({timeout:8000})
  }else await list.first().click()
  await board.locator('.od-summary').waitFor({timeout:20000})
  const title=await board.locator('h1').innerText()
  const note=await board.locator('.od-summary p').textContent()
  assert.ok(note.length>=25)
  assert.equal(await board.locator('.oi-summary').count(),3)
  assert.equal(await board.locator('.ep-note').count(),7)
  assert.doesNotMatch(note,/无处分|唯一胜任|制定清单|安排交接|NaN/)
  if(desired){
    assert.match(note,/会议语音处理/)
    assert.match(note,/10 人/)
    assert.match(note,/牵头/)
    assert.equal(await board.locator('.ep-radar polygon').count(),7)
    assert.match(await board.locator('.ep-years').last().innerText(),/原岗/)
  }
  for(const [width,dark] of desktop?[[0,false]]:[[1440,false],[1240,true],[1024,false],[768,true],[480,false]]){
    if(!desktop){
      await page.setViewportSize({width,height:950})
      await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),dark)
    }
    await page.waitForTimeout(220)
    if(width===1440||!width)await save('员工画像',at('.v2-main:visible'))
    if(width===1240)await save('深色三卡',board.locator('.oi-grid'))
    const overflow=await board.locator('.oi-grid,.oi-summary,.ep-section,.ep-panel,.ep-note,.ep-field,.ep-scores,.ep-list,.ep-bar,.ep-years,.od-summary,.ep-choices,.ep-id,.oi-nav').evaluateAll(
      nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.clientWidth,n.scrollWidth]).slice(0,8))
    assert.deepEqual(overflow,[],String(width)+' '+JSON.stringify(overflow))
    console.log('PASS employee board',width,dark)
  }
  if(!desktop)await page.setViewportSize({width:1440,height:950})
  await board.locator('.oi-summary h2 button').first().click()
  assert.equal(await board.locator('.oi-nav,.oi-rail').count(),0)
  assert.equal(await board.locator('.ep-section:focus').getAttribute('aria-label'),'能力素质')
  const tabs=at('.pr-dimensions')
  const labels=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度']
  for(const label of labels){
    await click(tabs,label)
    await board.locator('.v2-judgment h3').filter({hasText:label}).waitFor({timeout:10000})
    assert.ok((await board.locator('.ep-note p').innerText()).length>=12)
    await save(label,board.locator('.ep-panel'))
    await board.locator('summary').click()
    if(desired)assert.ok(await board.locator('.v2-evidence:visible').count())
    await board.locator('summary').click()
    if(label==='能力素质'&&desired){
      await board.locator('.ep-choices button').nth(1).click()
      assert.equal(await board.locator('.ep-list>div').count(),2)
    }
    console.log('PASS',label)
  }
  await click(tabs,'智询洞察')
  await click(board,'追问智询')
  const input=at('.pf-chat textarea:visible,.pf-chat [contenteditable=true]:visible').first()
  await input.fill('跨部门调配要考虑什么？')
  await input.press('Enter')
  await at('.pf-chat .hr-transcript').getByText(/调配|支援|调入|调出/).last().waitFor()
  if(desired)await at('.pf-chat .hr-transcript').getByText(/会议语音处理/).last().waitFor()
  await click(at('.pf-chat'),'收起智询')
  await click(shell,'汇报')
  await board.locator('.v2-tile').first().waitFor()
  assert.equal(await board.locator('.v2-tile').count(),7)
  assert.equal(await board.locator('.od-summary p').textContent(),note)
  await save('领导汇报',board.locator('.ep-report'))
  await click(shell,'花名册')
  const another=list.filter({hasNotText:title})
  await another.first().click()
  await board.locator('h1').waitFor()
  assert.notEqual(await board.locator('h1').innerText(),title)
  assert.ok(!(await board.innerText()).includes(title))
  await click(shell,'花名册')
  await list.first().waitFor()
  console.log('PASS evidence, dialogue, report and employee isolation')
}
