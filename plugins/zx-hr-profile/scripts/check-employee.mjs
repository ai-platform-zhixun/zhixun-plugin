import assert from 'node:assert/strict'
import {join} from 'node:path'
import {checkEmployeeDialogue} from './check-employee-dialogue.mjs'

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
    if(await board.locator('.ep-five').count()){
      assert.equal(await board.locator('.ep-axes polygon').count(),6)
      assert.equal(await board.locator('.ep-rate').count(),4)
    }else assert.equal(await board.locator('.ep-radar polygon').count(),7)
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
    const overflow=await board.locator('.oi-grid,.oi-summary,.ep-section,.ep-panel,.ep-note,.ep-field,.ep-scores,.ep-list,.ep-bar,.ep-years,.od-summary,.ep-choices,.ep-id,.ep-labels,.ep-rate,.ep-axes,.ep-comments,.ep-observation,.ep-preferences').evaluateAll(
      nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.clientWidth,n.scrollWidth]).slice(0,8))
    assert.deepEqual(overflow,[],String(width)+' '+JSON.stringify(overflow))
    console.log('PASS employee board',width,dark)
  }
  if(!desktop)await page.setViewportSize({width:1440,height:950})
  const factors=board.locator('.ep-five')
  const hasResult=await factors.count()
  if(process.env.HR_VERIFY_FACTORS)assert.equal(hasResult,1)
  if(hasResult){
    await click(board,'查看性格测评和协作评价')
    await board.locator('.v2-judgment h3').filter({hasText:'性格特点'}).waitFor()
    assert.equal(await board.locator('.ep-factor-list button').count(),5)
    await board.locator('.ep-factor-list button').last().click()
    assert.equal(await board.locator('.ep-factor-list button').last().getAttribute('aria-pressed'),'true')
    if(desired){
      assert.match(await board.locator('.ep-note p').innerText(),/模拟自评.*上级.*5.0.*同事.*3.2/)
      await board.locator('.ep-rate').filter({hasText:'沟通表达'}).click()
      assert.match(await board.locator('.ep-comments').innerText(),/同事.*4 人/)
    }
    await click(board,'返回综合洞察')
    console.log('PASS E44 · labels, five factors and reviewer feedback')
  }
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
  if(process.env.HR_VERIFY_DIALOGUE==='1')await checkEmployeeDialogue(page,shell,out)
  const input=at('.pf-chat textarea:visible,.pf-chat [contenteditable=true]:visible').first()
  if(hasResult){
    await input.fill('性格测评和他人评价怎么看？')
    await input.press('Enter')
    await at('.pf-chat .hr-transcript').getByText(/模拟自评/).last().waitFor({timeout:10000})
    await board.locator('[data-decision="style"]').waitFor({timeout:9000})
  }
  await input.fill('跨部门调配要考虑什么？')
  await input.press('Enter')
  await at('.pf-chat .hr-transcript').getByText(/调配|支援|调入|调出/).last().waitFor()
  if(desired)await at('.pf-chat .hr-transcript').getByText(/会议语音处理/).last().waitFor()
  await board.locator('[data-decision="move"]').waitFor({timeout:9000})
  await click(at('.pf-chat'),'收起智询')
  await click(shell,'汇报')
  await board.locator('.v2-tile').first().waitFor()
  assert.equal(await board.locator('.v2-tile').count(),7)
  assert.equal(await board.locator('.od-summary p').textContent(),note)
  if(hasResult)assert.match(await board.locator('.ep-report').innerText(),/模拟自评/)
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
  if(!desktop&&process.env.HR_VERIFY_PEOPLE){
    const cases=JSON.parse(process.env.HR_VERIFY_PEOPLE)
    const results=new Set()
    for(const [i,{department,name,kind,width}] of cases.entries()){
      await page.setViewportSize({width,height:width<960?2000:1320})
      await page.evaluate(dark=>document.body.toggleAttribute('data-ds-dark-theme',dark),i%2===0)
      await click(at('.rb-nav'),department)
      await list.first().waitFor()
      const next=at('.rb-members').getByRole('button',{name:'下一页',exact:true})
      const person=list.filter({hasText:name})
      for(let n=0;n<5&&!await person.count()&&await next.count()&&await next.isEnabled();n++)await next.click()
      await person.first().click({timeout:8000})
      await board.locator('h1').filter({hasText:name}).waitFor({timeout:15000})
      await click(board,'查看性格测评和协作评价')
      await board.locator('.v2-judgment').waitFor()
      const detail=board.locator('.ep-panel')
      const values=await detail.locator('.ep-factor-list b').allTextContents()
      assert.equal(values.length,5)
      results.add(values.join('-'))
      const reading=await detail.locator('.ep-note').innerText()
      assert.match(reading,/模拟自评/)
      if(kind==='manager'){
        assert.equal(await detail.locator('.ep-ratings').getAttribute('data-count'),'3')
        assert.match(reading,/人才辅导.*下级.*接任/)
      }
      if(kind==='missing')assert.match(reading,/暂无可展示的分组评价/)
      if(kind==='neutral')assert.equal(await detail.locator('.ep-labels b').count(),0)
      const overflow=await detail.locator('.ep-personality,.ep-field,.ep-axes,.ep-rate,.ep-ratings,.ep-factor-list,.ep-note,.ep-observation').evaluateAll(
        nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+3).map(n=>n.className))
      assert.deepEqual(overflow,[])
      await save('试运行-'+kind,detail)
      await click(shell,'花名册')
      await list.first().waitFor()
      console.log('PASS distinct profile',kind,width)
    }
    assert.equal(results.size,cases.length)
  }
}
