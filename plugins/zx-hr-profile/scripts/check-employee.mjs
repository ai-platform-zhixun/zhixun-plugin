import assert from 'node:assert/strict'
import {join} from 'node:path'
import {checkEmployeeDialogue} from './check-employee-dialogue.mjs'

export async function checkEmployeeGrid(board){
  const summary=board.locator('.ex-leader')
  const cards=summary.locator('.ex-cards')
  const shape=()=>cards.evaluate(el=>{
    const boxes=Array.from(el.children,card=>card.getBoundingClientRect())
    return [new Set(boxes.map(b=>b.left)).size,new Set(boxes.map(b=>b.top)).size]
  })
  // Match the CSS container query even when the workbench is zoomed.
  const width=await board.evaluate(el=>new Promise(resolve=>{
    const observer=new ResizeObserver(([entry])=>{
      observer.disconnect()
      resolve(entry.contentRect.width)
    })
    observer.observe(el)
  }))
  const expected=width>=1160?[3,2]:width<=850?[1,6]:[2,3]
  assert.deepEqual(await shape(),expected)
  assert.equal(await summary.getAttribute('data-layout'),'three')
  if(width>900){
    const viewport=await board.evaluate(el=>{
      const main=el.closest('.v2-main'),rail=el.querySelector('.ed-side'),cards=el.querySelector('.ex-cards')
      if(!main||!rail||!cards)return null
      const side=rail.getBoundingClientRect(),grid=cards.getBoundingClientRect(),scale=side.height/rail.clientHeight
      const sizes=selector=>Array.from(cards.querySelectorAll(selector),n=>parseFloat(getComputedStyle(n).fontSize))
      return {height:main.clientHeight,rail:rail.clientHeight,separate:side.right<grid.left,
        bottom:(grid.bottom-side.bottom)/scale,titles:sizes('.ec-head b'),judgments:sizes('.ec-foot b'),
        overflow:Array.from(cards.children).some(c=>c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1)}
    })
    assert.ok(viewport,'employee overview requires a left identity rail')
    assert.equal(viewport.rail,viewport.height)
    assert.ok(viewport.separate&&!viewport.overflow)
    assert.ok(viewport.titles.every(n=>n>=18)&&viewport.judgments.every(n=>n>=16))
    if(width>=1160&&viewport.height>=620)assert.ok(viewport.bottom<=1,JSON.stringify(viewport))
  }
  const choice=board.locator('.ec-layout')
  if(await choice.isVisible()){
    assert.equal(await choice.locator('[data-columns=three]').getAttribute('aria-pressed'),'true')
    for(const [mode,grid] of [['two',[2,3]],['three',[3,2]]]){
      const button=choice.locator('[data-columns='+mode+']')
      await button.click()
      assert.equal(await button.getAttribute('aria-pressed'),'true')
      assert.deepEqual(await shape(),grid)
    }
  }
}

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
  await board.locator('.ec-pin').waitFor({timeout:20000})
  const title=await board.locator('h1').innerText()
  const note=await board.locator('.ex-cards').textContent()
  assert.deepEqual(await board.locator('.ec-head').allInnerTexts(),['关键历练','成就信息','工作投入','能力素质','性格特点','敬业度'])
  const pairs=board.locator('.ec-traits .ec-pairs')
  if(await pairs.count()){
    assert.deepEqual(await pairs.locator(':scope > div > small').allInnerTexts(),['优势','不足'])
    assert.doesNotMatch(await pairs.innerText(),/偏执|抑郁|焦虑/)
    assert.ok(await pairs.locator('span').evaluateAll(items=>items.every(el=>el.textContent!==el.title.split(' · ')[0])))
  }
  assert.equal(await board.locator('.ec-questions>div button').count(),6)
  assert.match(await board.locator('.ed-profile').innerText(),/最高学历/)
  assert.ok(note.length>=25)
  assert.equal(await board.locator('.ec-tile').count(),6)
  assert.equal(await board.locator('.ec-foot>:not(b)').count(),0)
  await checkEmployeeGrid(board)
  assert.doesNotMatch(note,/原岗成绩|参评 \d+ 年|两方各占|同版测评/)
  assert.equal(await board.locator('.ep-note').count(),0)
  assert.ok(await board.locator('.ex-career li').count())
  const career=board.locator('.ec-tile-2')
  const careerHead=career.locator('.ec-head')
  assert.equal(await careerHead.innerText(),'关键历练')
  if(desired){
    assert.equal(await board.locator('.ec-grade-chart time').count(),3)
    assert.equal(await board.locator('.ec-tile .ec-foot>b[data-tone]').count(),6)
    const tenure=career.locator('.ec-foot b')
    assert.match(await tenure.innerText(),/从业.+年 · 司龄 .+年/)
    const [titleBox,pathBox,tagBox]=await Promise.all([careerHead,career.locator('.ex-career'),tenure].map(el=>el.boundingBox()))
    assert.ok(Math.abs(titleBox.x-tagBox.x)<1&&tagBox.y>=pathBox.y+pathBox.height)
  }
  assert.doesNotMatch(await board.innerText(),/主责|复验|模拟自评|待办整理/)
  assert.doesNotMatch(note,/无处分|唯一胜任|制定清单|安排交接|NaN/)
  if(desired){
    const history=board.locator('.ec-history')
    assert.equal(await history.locator('time').count(),6)
    assert.equal(await history.locator('.ec-observation b').count(),6)
    assert.ok(await history.evaluate(el=>el.clientWidth>=el.parentElement.clientWidth*.9))
    const cloud=board.locator('.ec-cloud')
    assert.ok(await cloud.evaluate(el=>{
      const sizes=Array.from(el.querySelectorAll('text'),n=>parseFloat(getComputedStyle(n).fontSize))
      return el.clientHeight>=134&&sizes.length>5&&Math.max(...sizes)>=22&&Math.min(...sizes)>=14
    }))
    const legend=board.locator('.ec-cloud-key button').first()
    await legend.click()
    assert.ok(await cloud.locator('text[opacity="0.2"]').count())
    await legend.click()
    await board.locator('.ec-pin .ec-studio img').evaluate(img=>img.decode())
    await save('工作投入与技能',at('.v2-main:visible'))
    assert.match(note,/智能应用开发|大模型API集成/)
    assert.match(await board.locator('.ec-grade-chart').getAttribute('aria-label'),/原岗/)
    assert.ok(await board.locator('.ec-column b[title="原岗"]').count())
    assert.match(await board.locator('.ex-load').innerText(),/123\.1%/)
    assert.match(await board.locator('.ec-cloud').textContent(),/React/)
    assert.equal(await board.locator('.ex-leader table').count(),0)
    assert.match(await board.locator('.ec-engage').innerText(),/360° 评价[\s\S]*领导评价/)
  }
  for(const [width,dark] of desktop?[[0,false]]:[[1440,false],[1240,true],[1024,false],[768,true],[480,false]]){
    if(!desktop){
      await page.setViewportSize({width,height:950})
      await page.evaluate(on=>document.body.toggleAttribute('data-ds-dark-theme',on),dark)
    }
    await page.waitForTimeout(220)
    const misplaced=await board.locator('.ec-tile .ec-foot>b[data-tone]').evaluateAll(tags=>tags.flatMap(tag=>{
      const tile=tag.closest('.ec-tile'),header=tile.querySelector('.ec-head')
      const box=tag.getBoundingClientRect(),style=getComputedStyle(tag)
      const inset=tile.getBoundingClientRect().bottom-box.bottom
      return Math.abs(box.left-header.getBoundingClientRect().left)<1&&inset>=0&&inset<30&&
        parseFloat(style.fontSize)>=16&&Number(style.fontWeight)>=600?[]:[header.innerText]
    }))
    assert.deepEqual(misplaced,[])
    if(width===1440||!width)await save('员工画像',at('.v2-main:visible'))
    if(width===1240)await save('深色简况',board.locator('.ex-cards'))
    const overflow=await board.locator('.ex-cards,.ex-card,.ep-section,.ep-panel,.ep-note,.ep-field,.ep-scores,.ep-list,.ep-bar,.ep-years,.ec-pin,.ep-choices,.ep-id,.ep-labels,.ep-rate,.ep-axes,.ep-comments,.ep-observation,.ep-preferences').evaluateAll(
      nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.clientWidth,n.scrollWidth]).slice(0,8))
    assert.deepEqual(overflow,[],String(width)+' '+JSON.stringify(overflow))
    console.log('PASS employee board',width,dark)
  }
  if(!desktop)await page.setViewportSize({width:1440,height:950})
  const hasResult=await board.locator('.ex-traits').count()
  if(process.env.HR_VERIFY_FACTORS)assert.equal(hasResult,1)
  if(hasResult){
    await click(board,'性格特点')
    await board.locator('.ep-panel header h2').filter({hasText:'性格特点'}).waitFor()
    const scale=board.locator('button.ex-scale,.ep-factor-list button')
    const report=board.locator('.ar-report')
    if(desired&&await report.count()){
      assert.deepEqual(await report.locator('.ar-heading h3').allInnerTexts(),['综合评价','典型特征','能力分析','动力类型分析'])
      assert.equal(await report.locator('.ar-plot button').count(),17)
      assert.ok(await report.locator('.ar-plot button span').evaluateAll(labels=>
        labels.length===17&&labels.every(label=>getComputedStyle(label).writingMode==='horizontal-tb')))
      const broken=await report.locator('.ar-features article b').evaluateAll(headings=>headings.flatMap(heading=>{
        const name=document.createRange()
        name.selectNodeContents(heading.firstChild)
        const score=heading.querySelector('span').getBoundingClientRect()
        return name.getClientRects().length===1&&score.top>=name.getBoundingClientRect().bottom-1?[]:[heading.innerText]
      }))
      assert.deepEqual(broken,[])
      assert.equal(await report.locator('.ar-scales .ar-indicator p').count(),17)
      assert.equal(await report.locator('.ar-motives .ec-report-bar').count(),6)
      assert.equal(await report.locator('.ar-action article').count(),3)
      await report.locator('.ar-groups button').last().click()
      const health=report.locator('.ar-scales[aria-label="心理健康"]')
      assert.equal(await health.locator('.ar-indicator p').count(),3)
      assert.deepEqual(await health.locator('.ar-health-score>div:first-child b').allInnerTexts(),['人际信任','情绪状态','压力反应'])
      assert.doesNotMatch(await health.innerText(),/优势|待发展|不足|劣势|得分及等级/)
      assert.equal(await health.locator('[data-grade]').count(),0)
      assert.equal(await report.locator('.ar-plot button:not([data-grade])').count(),3)
      assert.doesNotMatch(await report.locator('.ar-findings').innerText(),/偏执|抑郁|焦虑/)
      assert.match(await health.innerText(),/偏执[\s\S]*抑郁[\s\S]*焦虑/)
      assert.doesNotMatch(await report.innerText(),/面试建议|答题真实性|掩饰性|可信度|关于报告|undefined|NaN/)
      await save('心理健康三项',health)
      console.log('PASS assessment report, 17 indicators, three visible health interpretations, six values and incentives')
    }
    assert.ok([5,10].includes(await scale.count()))
    await scale.last().click()
    assert.equal(await scale.last().getAttribute('aria-pressed'),'true')
    if(desired){
      assert.equal(await board.locator('.ep-ratings').count(),0)
      await click(at('.pr-dimensions'),'敬业度')
      assert.match(await board.locator('.ep-ratings').innerText(),/上级[\s\S]*同事/)
      assert.equal(await board.locator('.ex-bench table[aria-label="同事评价"]').count(),1)
      await board.locator('.ep-rate').filter({hasText:'沟通表达'}).click()
      assert.match(await board.locator('.ep-comments').innerText(),/同事.*4 人/)
    }
    await click(board,'返回综合洞察')
    console.log('PASS assessment and separate reviewer feedback')
  }
  await click(board,'能力素质')
  assert.equal(await board.locator('.ep-section').getAttribute('aria-label'),'能力素质')
  const tabs=at('.pr-dimensions')
  const labels=['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度']
  for(const label of labels){
    await click(tabs,label)
    await board.locator('.ep-panel header h2').filter({hasText:label}).waitFor({timeout:10000})
    assert.equal(await board.locator('.ep-note,.hr-insight-logo').count(),0)
    const rail=await board.locator('.ed-side').evaluate(el=>{
      const main=el.closest('.v2-main'),panel=el.closest('.ed-layout').querySelector('.ep-panel')
      const a=el.getBoundingClientRect(),b=panel.getBoundingClientRect()
      return {side:a.right<=b.left,height:a.height,viewport:main.clientHeight,top:a.top-main.getBoundingClientRect().top}
    })
    assert.ok(rail.side?Math.abs(rail.height-rail.viewport)<=1&&Math.abs(rail.top)<2:rail.height<=64,JSON.stringify(rail))
    if(desired&&label==='工作投入'){
      await board.locator('.ed-switch button').nth(1).click()
      assert.match(await board.locator('.ed-legend').innerText(),/核实工时[\s\S]*净应出勤/)
      await board.locator('.ed-switch button').first().click()
      await board.locator('.ed-points button').last().click()
      assert.match(await board.locator('.ed-detail').innerText(),/2026-11/)
      console.log('PASS employee rail and month selection',JSON.stringify(rail))
    }
    if(label==='基本信息'){
      const file=board.locator('.ex-file')
      for(const field of ['出生年月','参加工作','入职集团','教育经历','工作履历','近三年绩效']){
        assert.ok((await board.innerText()).includes(field),field)
      }
      assert.equal(await board.locator('details,.ep-preferences').count(),0)
      assert.equal(await file.locator('h4').filter({hasText:'个人资料'}).count(),0)
      await save(label,at('.v2-main:visible'))
      continue
    }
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
    await at('.pf-chat .hr-transcript').getByText(/性格测评/).last().waitFor({timeout:10000})
    await board.locator('[data-decision="style"]').waitFor({timeout:9000})
  }
  await input.fill('跨部门调配要考虑什么？')
  await input.press('Enter')
  await at('.pf-chat .hr-transcript').getByText(/调配|支援|调入|调出/).last().waitFor()
  if(desired)await at('.pf-chat .hr-transcript').getByText(/会议语音处理/).last().waitFor()
  await board.locator('[data-decision="move"]').waitFor({timeout:9000})
  await click(at('.pf-chat'),'收起智询')
  const presentation=await shell.getByRole('button',{name:'汇报',exact:true}).isVisible()
  if(presentation)await click(shell,'汇报')
  else await click(board.locator('[data-decision="move"]'),'返回原画像')
  await board.locator('.ex-leader').waitFor()
  assert.equal(await board.locator('.ec-tile').count(),6)
  assert.equal(await board.locator('.ex-cards').textContent(),note)
  assert.equal(await board.locator('.ep-section,.ep-decision').count(),0)
  assert.equal(await board.locator('.ec-questions').count(),presentation?0:1)
  await save(presentation?'领导汇报':'对话后返回原画像',board.locator('.ex-leader'))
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
      await click(board,'性格特点')
      await board.locator('.ep-panel .ep-personality').waitFor()
      const detail=board.locator('.ep-panel')
      const values=await detail.locator('.ep-factor-list b,button.ex-scale b').allTextContents()
      assert.ok([5,10].includes(values.length))
      results.add(values.join('-'))
      assert.match(await detail.innerText(),/性格测评|性格特点/)
      await click(at('.pr-dimensions'),'敬业度')
      const reading=await detail.innerText()
      if(kind==='manager'){
        assert.equal(await detail.locator('.ep-ratings').getAttribute('data-count'),'3')
        assert.match(reading,/人才辅导/)
        assert.match(reading,/下级/)
      }
      if(kind==='missing')assert.match(reading,/暂无符合展示条件的分组反馈|暂无可展示的分组评价/)
      if(kind==='neutral'&&values.length===5)assert.equal(await detail.locator('.ep-labels b').count(),0)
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
