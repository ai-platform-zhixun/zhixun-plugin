import assert from 'node:assert/strict'

export async function checkExecutive({page,desk,capture,app}) {
  const resize=(w,h)=>app?.evaluate(({BrowserWindow},[width,height])=>BrowserWindow.getAllWindows()[0].setContentSize(width,height),[w,h])
  const click=name=>desk.getByRole('button',{name,exact:true}).click()
  page.setDefaultTimeout(20000)
  const hero=desk.locator('.ix-leader:visible')
  const layouts=[]
  async function checkReadingOrder(person){
    const sheet=await hero.evaluate(el=>{
      const rect=(selector,parent=el)=>parent.querySelector(selector)?.getBoundingClientRect()
      const heading=rect('.rd-core>.rd-title h3')
      const lead=rect('.rd-lead')
      const depth=rect('.rd-core>.rd-depth')
      const dims=[...el.querySelectorAll('.rd-board>.rd-dim')]
      const list=[...el.querySelectorAll('.rd-findings>section')]
      const gap=els=>els.slice(1).map((e,i)=>e.getBoundingClientRect().top-els[i].getBoundingClientRect().bottom)
      const events=rect('.rd-events'),firstEvent=rect('.rd-events>button')
      const verticalGaps=[...gap(dims),...gap(list)]
      return {
        title:el.querySelector('.rd-core>.rd-title h3')?.textContent,
        label:el.querySelector('.rd-depth summary')?.textContent,
        order:heading&&lead&&depth&&heading.bottom<lead.top&&lead.bottom<depth.top&&depth.bottom<rect('.rd-dim header').top,
        tags:dims.every(d=>rect('.rd-tags',d).top>=rect('header',d).bottom+5&&rect('.rd-summary',d).top>=rect('.rd-tags',d).bottom+5),
        flow:dims.every(d=>{
          const last=el.dataset.example==='group'?'.rd-analysis .rd-records':'.rd-next'
          const a=rect('.rd-analysis',d),g=rect('.rd-graphic',d)
          return (a.top>=g.bottom || a.left>=g.right)&&rect('.rd-analysis .rd-links',d).top>=rect(last,d).bottom
        }),
        rows:[...el.querySelectorAll('.rd-lead li button')].every(row=>{
          const style=getComputedStyle(row)
          const size=parseFloat(style.fontSize)
          // The open chat can reduce the reading area below the 1080 px breakpoint.
          return size>=13&&parseFloat(style.lineHeight)>=size*1.54&&
            parseFloat(style.paddingTop)>=5&&parseFloat(style.paddingBottom)>=5&&row.getBoundingClientRect().height>=size*1.54+9.9
        }),
        verticalGaps,vertical:list.length===3&&verticalGaps.every(n=>n>=-0.5),
        eventInset:firstEvent.left-events.left
      }
    })
    assert.equal(sheet.title,'智询洞察')
    assert.equal(sheet.label,person?'五维洞察':'四维洞察')
    assert.ok(sheet.order&&sheet.tags&&sheet.flow,'标题、评价、深度、维度、标签和图文分行 '+JSON.stringify(sheet))
    assert.ok(sheet.rows,'综合评价行距和行内留白 '+JSON.stringify(sheet))
    assert.ok(sheet.vertical,'四维、五维与发现、关注、动态均纵向阅读 '+JSON.stringify(sheet))
    assert.ok(Math.abs(sheet.eventInset)<3,'首条动态左对齐 '+JSON.stringify(sheet))
  }
  async function measure(id){
    await checkReadingOrder(id==='gao')
    const layout=await hero.evaluate(el=>{
      const main=el.closest('.hr-content')
      const page=el.closest('.ix-main')
      const chart=el.querySelector('.rd-graphic')
      const bottom=main.getBoundingClientRect().bottom
      const ribbon=el.closest('.hr-container').querySelector('.profile-ribbon')
      return {width:innerWidth,height:innerHeight,ribbon:ribbon?.offsetHeight,report:page.offsetHeight,
        scroll:main.scrollHeight-main.clientHeight,firstChart:Math.round(chart.getBoundingClientRect().top+main.scrollTop),
        visibleChart:Math.round(bottom-chart.getBoundingClientRect().top-main.scrollTop)}
    })
    layouts.push({id,...layout})
    console.log('READING',id,JSON.stringify(layout))
    const jump=hero.getByRole('navigation',{name:'页内直达'})
    const menu=hero.locator('.rd-depth summary')
    await menu.click()
    const labels=await jump.getByRole('button').allTextContents()
    assert.equal(labels.length,id==='gao'?7:6)
    await page.keyboard.press('Escape')
    assert.ok(!await jump.isVisible())
    assert.ok(await menu.evaluate(node=>node.ownerDocument.activeElement===node))
    for(const target of [labels.length-3,labels.length-2,labels.length-1]){
      if(!await jump.isVisible())await menu.click()
      await jump.getByRole('button').nth(target).click()
      assert.ok(!await jump.isVisible())
      const position=await hero.evaluate((el,i)=>{
        const main=el.closest('.hr-content')
        const rect=el.querySelectorAll('.rd-dim,.rd-findings,.rd-foot')[i].getBoundingClientRect()
        return {visible:rect.top>=main.querySelector('.hw-top').getBoundingClientRect().bottom-2&&rect.top<main.getBoundingClientRect().bottom,scrolled:main.scrollTop>0||main.scrollHeight<=main.clientHeight}
      },target)
      assert.ok(position.visible&&position.scrolled,'页内直达 '+id+labels[target])
      await hero.getByRole('button',{name:/回到顶部/}).click()
      assert.ok(await hero.evaluate(e=>e.closest('.hr-content').scrollTop<2))
    }
  }
  const ready=async id=>{
    await desk.locator('.ix-leader'+(id?'[data-example="'+id+'"]':':not([data-example])')+' .rd-lead').waitFor()
    assert.equal(await desk.getByRole('button',{name:/样稿演示|返回当前画像/}).count(),0)
    assert.equal(await desk.getByLabel('切换演示员工').count(),0)
  }
  const org=async (name,id)=>{
    await click('选择组织')
    await desk.locator('.wk-pop').getByRole('button',{name}).click()
    await ready(id)
  }
  const fits=async()=>{
    assert.equal(await hero.count(),1)
    assert.ok(await hero.evaluate(e=>[e,...e.querySelectorAll('button')].every(x=>x.scrollWidth<=x.clientWidth+2)))
    assert.doesNotMatch(await hero.innerText(),/undefined|NaN|Infinity/)
  }
  await resize(1440,900)
  await page.getByRole('button',{name:'组织画像',exact:true}).click()
  await ready('group')
  const chat=desk.locator('.ix-chat')
  const field=chat.getByLabel('输入画像问题')
  async function collapsed(){
    assert.equal(await chat.count(),0,'新画像默认收起对话')
    await desk.getByRole('button',{name:'展开洞察对话',exact:true}).waitFor()
  }
  await collapsed()
  await capture('集团默认收起')
  await click('展开洞察对话')
  await field.waitFor()
  assert.ok(await field.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  assert.ok(await desk.locator('.ix-head h2 img').evaluate(logo=>logo.complete&&logo.naturalWidth>0&&
    logo.src===logo.closest('.ix').querySelector('.ix-chat .ai-panel-title img')?.src))
  await capture('集团洞察对话')
  await click('收起洞察对话')
  if(app){
    await resize(920,760)
    await chat.waitFor({state:'hidden'})
    await click('展开洞察对话')
    await field.waitFor()
    await fits()
    await checkReadingOrder(false)
    await capture('窄窗对话')
    await click('收起洞察对话')
    await resize(1440,900)
  }
  await collapsed()
  await checkReadingOrder(false)
  await capture('集团阅读布局')
  async function checkEmphasis(dark) {
    const sample=await hero.evaluate(root=>{
      const rgb=el=>getComputedStyle(el).color.match(/\d+/g).map(Number)
      const texts=Array.from(root.querySelectorAll('.rd-lead strong,.rd-summary strong,.rd-meta strong'))
      const link=root.querySelector('.rd-see')
      return {ink:texts.map(rgb),link:link&&rgb(link)}
    })
    assert.ok(sample.ink.length,'综合评价中应有可扫读的加粗数据')
    const key=dark?[220,239,255]:[16,61,96]
    for(const color of sample.ink)assert.deepEqual(color,key,'数据强调使用独立的明暗配色')
    assert.notDeepEqual(sample.link,key,'交互链接与正文强调分色')
    assert.deepEqual(sample.link,dark?[142,186,255]:[24,89,187],'使用工作台链接蓝')
    await page.mouse.move(1,1)
    const primary=await desk.locator('.ix-head .ix-regenerate').evaluate(async el=>{
      await new Promise(resolve=>requestAnimationFrame(resolve))
      await Promise.allSettled(el.getAnimations().map(animation=>animation.finished))
      return getComputedStyle(el).backgroundColor
    })
    assert.equal(primary,'rgb(24, 89, 187)')
  }
  await checkEmphasis(false)
  const values=hero.locator('.rd-trend b')
  assert.ok(await values.count()>=3)
  assert.ok(await values.evaluateAll(cells=>cells.every(cell=>{
    const line=document.createRange()
    line.selectNodeContents(cell)
    const tops=Array.from(line.getClientRects(),rect=>rect.top)
    return tops.length>0&&Math.max(...tops)-Math.min(...tops)<4&&cell.offsetHeight<=18&&cell.offsetWidth>=cell.scrollWidth
  })),'趋势图数值必须在同一行完整显示')
  await measure('group')
  await capture('集团洞察')
  await fits()
  assert.match(await hero.innerText(),/飞创/)
  assert.equal(await hero.locator('.rd-next').count(),0)
  assert.doesNotMatch(await hero.innerText(),/年度优秀组织数|三家连续优秀|组织考核|骨干首次带队|首次牵头/)
  const capability=hero.locator('.rd-performance')
  assert.deepEqual(await capability.locator('tbody b').allTextContents(),['51 人','558 人','5 人','19 人'])
  await hero.locator('.rd-dim').nth(2).scrollIntoViewIfNeeded()
  await capture('集团组织能力')
  await capability.getByRole('button',{name:'统计口径'}).click()
  const exampleDialog=hero.locator('dialog[open]')
  await exampleDialog.getByText(/1,398 人/).first().waitFor()
  assert.match(await exampleDialog.innerText(),/1,398 人[\s\S]*51 人[\s\S]*507 人[\s\S]*37 人[\s\S]*27 人[\s\S]*5 人[\s\S]*14 人[\s\S]*10 名新人尚无考核记录/)
  await capture('绩效统计口径')
  await page.keyboard.press('Escape')
  const follow=hero.locator('.rd-prompts')
  const mainQuestions=['两项延期工作卡在哪一步？','哪些岗位需要提前交接？','连续优秀和优秀新人各有多少？','哪些岗位最需要安排替班？']
  assert.deepEqual(await follow.getByRole('button').allTextContents(),[...mainQuestions,'更多追问'])
  await follow.getByText('更多追问',{exact:true}).click()
  assert.doesNotMatch(await follow.innerText(),/飞创|飞泰|物业|商务运营/)
  await follow.scrollIntoViewIfNeeded()
  await capture('集团推荐追问')
  const replies=[/通信线路复测.*补访记录/,/3 月轮岗.*6 月退休/,/558 人.*51 人.*19 人.*5 人.*10 人/,/现场协调岗 2 人.*客户服务岗 1 人/]
  for(const [i,q] of mainQuestions.entries()){
    await follow.getByRole('button',{name:q,exact:true}).click()
    await chat.getByText(replies[i]).first().waitFor()
    await desk.locator('.ix[data-generating]').waitFor({state:'hidden'})
  }
  await capture('集团追问回答')
  await follow.getByText('收起问题',{exact:true}).click()
  await chat.getByRole('button',{name:'新建对话'}).click()
  await hero.getByRole('button',{name:/回到顶部/}).click()
  const summaries=()=>hero.locator('.rd-summary').allTextContents()
  const before=await summaries()
  assert.equal(before.length,4)
  assert.equal(await hero.locator('.rd-proof').count(),4)
  await click('精简版')
  await click('展开工时投入')
  assert.equal(await hero.locator('.rd-proof').count(),1)
  await click('完整版')
  assert.equal(await hero.locator('.rd-proof').count(),4)
  assert.deepEqual(await summaries(),before)
  await hero.locator('.rd-lead li button').last().click()
  await desk.locator('.ix-evidence').waitFor()
  await page.keyboard.press('Escape')
  await click('精简版')
  await click('只看综合评价')
  assert.equal(await hero.locator('.rd-summary').count(),0)
  await click('展开分维分析')
  await resize(1366,768)
  await fits()
  if (app) await capture('集团小屏')
  await resize(1440,900)
  await click('汇报模式')
  await chat.waitFor({state:'hidden'})
  await capture('集团汇报')
  await page.keyboard.press('Escape')
  await hero.locator('.rd-project').click()
  await click('查看信息科技二部')
  await ready('dept')
  await org(/^集团整体$/,'group')
  assert.deepEqual(await summaries(),before)
  await org(/^集团本部\s+\d+ 人$/)
  await fits()
  await capture('机构洞察')
  await click('追问智询')
  await desk.locator('.ix-chat').waitFor()
  await click('收起洞察对话')
  await click('展开工时投入')
  await hero.locator('.ix-metric-details').click()
  await desk.locator('.ix-evidence').waitFor()
  await page.keyboard.press('Escape')
  await org(/^信息科技二部\s+52 人$/,'dept')
  await collapsed()
  const dept=await summaries()
  assert.equal(dept.length,4)
  assert.match(await hero.innerText(),/分管领导 周明远/)
  await measure('dept')
  await capture('部门洞察')
  await hero.locator('.rd-project').click()
  await hero.locator('dialog[open]').getByText(/灾备切换演练/).waitFor()
  await page.keyboard.press('Escape')
  await click('完整版')
  assert.deepEqual(await summaries(),dept)
  const people=hero.locator('.rd-dim').nth(1)
  await people.getByRole('button',{name:'6 个月',exact:true}).click()
  assert.equal(await people.locator('.rd-trend button').count(),6)
  await people.getByLabel('人员变化指标').selectOption({label:'业务一线'})
  assert.match(await people.getByRole('status').innerText(),/44 人/)
  await people.locator('.rd-trend button').nth(4).click()
  assert.match(await people.getByRole('status').innerText(),/41 人/)
  await people.scrollIntoViewIfNeeded()
  await capture('部门人员趋势')
  await click('查看 3 人')
  await hero.getByRole('button',{name:/陈岳 · 技术交接/}).click()
  await ready('staff-yue')
  assert.equal((await summaries()).length,5)
  await click('完整版')
  await click('查看交接进度')
  await hero.getByText('郑莹',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await click('精简版')
  await capture('陈岳交接')
  await click('返回信息科技二部')
  await ready('dept')
  assert.deepEqual(await summaries(),dept)
  await click('工时投入')
  await desk.locator('.ly .ly-reading[data-specialist=true]').waitFor()
  await desk.locator('.ly .hw-stats').first().waitFor()
  await desk.locator('.ly-section .wk-region').first().waitFor()
  await capture('部门工时分析')
  await click('返回首页')
  await page.getByRole('button',{name:'员工画像',exact:true}).click()
  await desk.locator('.rg-person').first().click()
  await ready()
  await fits()
  assert.equal((await summaries()).length,5)
  await capture('其他员工洞察')
  await click('返回花名册')
  const search=desk.getByLabel('搜索员工')
  for(const [name,id] of [['林沐','mu'],['林嘉宁','jia'],['周远航','zhou'],['李安','li'],['张晨','zhang'],['陈岳','yue'],['高帆','gao']]){
    await search.fill(name)
    await desk.locator('.rg-person').filter({hasText:name}).first().click()
    await ready('staff-'+id)
    await collapsed()
    assert.equal(await hero.locator('.rd-top h3').innerText(),name)
    assert.equal(await hero.locator('.rd-top .bd-face').count(),1)
    assert.doesNotMatch(await hero.innerText(),/演示|样稿|拟真|本人|我的(?:工时|饱和度|绩效)/)
    assert.equal((await summaries()).length,5)
    await fits()
    if(id==='gao') break
    await click('返回花名册')
    await search.waitFor()
    assert.equal(await search.inputValue(),name)
  }
  await measure('gao')
  await capture('员工洞察')
  await hero.locator('.rd-lead li button').filter({hasText:'值班与演练时间冲突'}).click()
  await click('试排两小时替班')
  await hero.getByText(/仍需确认替班人选/).waitFor()
  await capture('替班试排')
  await page.keyboard.press('Escape')
  await click('精简版')
  await click('展开能力素质')
  const radar=hero.locator('.review360')
  await radar.scrollIntoViewIfNeeded()
  assert.match(await radar.innerText(),/11 人评价/)
  assert.equal(await radar.locator('svg .rv-dot').count(),18)
  assert.equal(await radar.locator('button').count(),0)
  assert.match(await radar.locator('q').innerText(),/撤单测试/)
  assert.match(await radar.innerText(),/提前发出验证清单/)
  assert.equal(await radar.locator('[data-role="同级"] .rv-score').nth(2).textContent(),'76')
  await capture('员工能力')
  await click('展开成就信息')
  await hero.locator('.rd-annual').scrollIntoViewIfNeeded()
  await capture('员工成就')
  await click('展开洞察对话')
  await field.fill('高帆的近三年绩效如何变化？')
  await field.press('Enter')
  await chat.getByText(/81.8.*86.7.*92.3/).first().waitFor()
  await desk.locator('.ix[data-generating]').waitFor({state:'hidden'})
  const prompt=hero.locator('.rd-prompts button').first()
  const question=await prompt.innerText()
  await prompt.click()
  await chat.getByText(question,{exact:true}).first().waitFor()
  await desk.locator('.ix[data-generating]').waitFor({state:'hidden'})
  await field.waitFor()
  await field.click()
  await field.pressSequentially('我的加班增加了多少')
  await field.press('Enter')
  await chat.getByText(/32 小时.*35 小时.*38 小时/).first().waitFor()
  await capture('员工洞察追问')
  await click('生成汇报')
  await click('完整汇报')
  assert.match(await hero.locator('pre').innerText(),/高帆[\s\S]*32、35、38 小时/)
  assert.doesNotMatch(await hero.locator('pre').innerText(),/演示|样稿|拟真|本人|我的(?:工时|饱和度|绩效)/)
  await page.keyboard.press('Escape')
  const text=await hero.locator('.rd-lead').innerText()
  await click('重新生成')
  await ready('staff-gao')
  assert.notEqual(await hero.locator('.rd-lead').innerText(),text)
  if (!app) return
  // Keep the first chart in sight without compressing the headings or tags.
  for (const x of layouts) {
    assert.ok(x.ribbon>=100&&x.ribbon<=126,'两行功能栏 '+x.id)
    assert.ok(x.visibleChart>=0,'首屏可见第一张图 '+x.id)
  }
  await page.evaluate(()=>document.body.setAttribute('data-ds-dark-theme',''))
  await page.locator('.zx-hr[data-dark="true"]').first().waitFor()
  await resize(980,820)
  await fits()
  await checkEmphasis(true)
  await capture('员工深色')
}
