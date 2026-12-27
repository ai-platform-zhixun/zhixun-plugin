import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {exampleReading,examples} from '../src/executive-reading.ts'
import {assessment,period,work} from '../src/reading-basis.ts'

// Read the displayed groups independently so a changed role order, denominator
// or cached employee cannot pass by comparing two copies of the same object.
async function checkReview(screen,home,id) {
  const radar=screen.locator('.review360')
  const expected={'staff-jia':16,'staff-mu':11,'staff-zhou':12,'staff-gao':11,'staff-yue':10,'staff-li':7,'staff-zhang':8}
  assert.equal(await radar.count(),1,id)
  assert.equal(await radar.locator('button').count(),0)
  assert.equal(home.length,6,id)
  const roles=radar.locator('.rv-role[data-role]')
  const groups=await roles.evaluateAll(nodes=>nodes.map(n=>n.dataset.role))
  assert.deepEqual(groups,['staff-li','staff-zhang'].includes(id)?['上级','同级']:['上级','同级','下级'])
  assert.equal(await radar.locator('.rv-opinion q').count(),1)
  assert.equal(await radar.locator('svg').count(),groups.length)
  if(id==='staff-zhang')assert.match(await radar.innerText(),/跟岗反馈/)
  const totals=home.map(()=>0)
  let n=0
  for(const role of await roles.all()){
    const size=Number(await role.getAttribute('data-count'))
    assert.ok(size>=3,id)
    const values=await role.locator('.rv-score').allTextContents()
    assert.equal(values.length,6)
    values.forEach((value,i)=>{
      const score=Number(value)
      assert.ok(score>=0&&score<=100)
      totals[i]+=score*size
    })
    n+=size
  }
  assert.equal(n,expected[id],id)
  assert.deepEqual(totals.map(sum=>Math.round(sum/n*10)/10),home.map(Number),id)
  assert.deepEqual(await radar.locator('.rv-line strong').allTextContents(),home,id)
}

// Both depths must keep the original business groups. The optional baseline stays on the test machine.
async function checkPanels({screen,topics,id,name,title,index,baseline}){
  const depth=screen.locator('.ly-switch').first()
  const counts=id.startsWith('staff-')
    ? (id==='staff-zhang'?[15,17,21,19,18]:[15,17,21,19,19])
    : [20,31,20,28]
  const paths=screen.locator('.tp-original')
  const panels=paths.locator('.wk-grid > *')
  let reference=baseline?.[name]?.[title]?.全面?.groups
  // The only renamed panel is the personal contribution table. Preserve its exact position.
  reference=reference?.map(([group,titles])=>[group,titles.map(t=>t==='本人分工与成果'?'个人分工与成果':t)])
  // Follow-up coaching is now visible for Zhang as well. Keep every previous panel in order.
  if(reference&&id==='staff-zhang'&&title==='能力素质'){
    const qualifications=reference.find(([group])=>group==='资格记录')[1]
    if(!qualifications.includes('本轮 360 反馈'))qualifications.splice(2,0,'本轮 360 反馈')
  }
  if(baseline)assert.ok(reference,name+title+' 旧版图组清单缺失')
  for(const mode of ['精简','全面']){
    const key=name+' / '+title+' / '+mode
    await depth.getByRole('button',{name:mode,exact:true}).click()
    await screen.getByText('正在读取全面明细').waitFor({state:'hidden'})
    assert.equal(await screen.locator('.review360').count(),title==='能力素质'?1:0,key+' 只在员工第三维展示分组雷达图')
    assert.equal(await screen.locator('.tp-insight details[open]').count(),0,key)
    assert.equal(await screen.locator('.tp-context').count(),mode==='全面'?await topics.count():0,key)
    const jumps=screen.locator('.tp-jumps > div button')
    assert.equal(await jumps.count(),await screen.locator('[data-jump]').count(),key)
    assert.ok((await jumps.count())>=await paths.count(),key)
    assert.doesNotMatch((await screen.locator('.tp-context,.tp-result,.hr-reading-body').allInnerTexts()).join(' '),/÷|× 7|工作日分母|画像摘录/,key)
    assert.equal(await paths.locator('.tp-section').count(),await topics.count(),key+' 子维度必须匹配业务图组')
    assert.equal(await panels.count(),counts[index],key+' 原图表应和旧版全面一致')
    assert.doesNotMatch(await screen.innerText(),/本人|我的(?:工时|饱和度|绩效)|请选一项|建议你/,key)
    const descriptions=await screen.locator('.tp-context').allInnerTexts()
    assert.equal(new Set(descriptions).size,descriptions.length,key+' 相邻主题应有各自的管理判断')
    const groups=await paths.locator('.wk-region').evaluateAll(nodes=>nodes.map(node=>[
      node.dataset.area,Array.from(node.querySelectorAll('.wk-grid > *'),panel=>panel.innerText.split('\n')[0]),
    ]))
    if(reference)assert.deepEqual(groups,reference,key+' 业务图组、图表标题和顺序')
    else reference=groups
    assert.ok(await panels.evaluateAll(items=>items.every(e=>
      e.offsetWidth>0&&e.offsetHeight>0&&getComputedStyle(e).visibility==='visible')),key)
    assert.equal(await screen.getByText('相关图表',{exact:true}).count(),0,key)
    assert.equal(await screen.locator('.tp-nav,.tp-band,.tp-contents').count(),0,key)
    assert.doesNotMatch(await screen.innerText(),/图表目录|回到目录/,key)
    assert.ok(await screen.evaluate(e=>{
      const first=e.querySelector('.tp-original .wk-grid > *')
      return first && first.getBoundingClientRect().top < e.querySelector('.tp-section').getBoundingClientRect().top
        && e.scrollWidth<=e.clientWidth+2
    }),key+' 原图表优先')
    if(mode==='精简'){
      await jumps.nth(1).click()
      assert.ok(await screen.evaluate(node=>{
        const target=node.querySelectorAll('[data-jump]')[1]
        const top=node.querySelector('.tp-jumps').getBoundingClientRect().bottom
        return target.getBoundingClientRect().top>=top-1&&target.getBoundingClientRect().top<top+16
      }),key+' 跳转到第二组')
      if(id==='group'&&title==='工时投入'){
        await jumps.first().focus()
        await jumps.first().press('ArrowRight')
        assert.ok(await jumps.nth(1).evaluate(n=>n===n.ownerDocument.activeElement))
        await jumps.nth(1).press('Enter')
        await jumps.filter({hasText:'替班安排'}).click()
        assert.ok(await screen.locator('[data-jump]:focus').getAttribute('data-jump').then(label=>label.includes('现场接手')))
      }
      await screen.locator('.tp-up').click()
    }
    if(title==='工时投入'&&id==='group')assert.ok(await panels.evaluateAll(items=>
      items[0].getBoundingClientRect().right<=items[1].getBoundingClientRect().left),key+' 应双列排图')
  }
  await depth.getByRole('button',{name:'精简',exact:true}).click()
}

export async function checkBasis({desk,page,capture,app}){
  const baseline=process.env.HR_CHART_BASELINE?JSON.parse(await readFile(process.env.HR_CHART_BASELINE,'utf8')):undefined
  page.setDefaultTimeout(25000)
  const click=name=>desk.getByRole('button',{name,exact:true}).click()
  const select=async re=>{
    await click('选择组织')
    await desk.locator('.wk-pop').getByRole('button',{name:re}).click()
    await desk.locator('.rd-lead').waitFor()
  }
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,900))
  let dimensions=0,points=0,topicCount=0,plotCount=0
  const check=async id=>{
    const r=exampleReading(id)
    const hero=desk.locator('.ix-leader[data-example="'+id+'"]')
    await hero.waitFor()
    assert.doesNotMatch(await hero.innerText(),/演示|样稿|拟真|2026-12-19|undefined|NaN|本人|我的(?:工时|饱和度|绩效)/)
    if(id.startsWith('staff-')){
      assert.equal(await hero.locator('.rd-photo :is(svg,img)').count(),1)
      if(id==='staff-zhang')assert.match(await hero.innerText(),/2026.11 入职/)
    }
    const offset=id.startsWith('staff-')?2:0
    const lead=hero.locator('.rd-lead li button')
    const summaries=await hero.locator('.rd-summary').allInnerTexts()
    if(offset){
      const [degree,performance]={
        'staff-gao':['工商管理硕士','92.3 分'],'staff-li':['工学硕士','91.7 分'],
        'staff-zhou':['工程硕士','94.5 分'],'staff-mu':['工学硕士','94.1 分'],
        'staff-zhang':['理学学士','入职首年'],'staff-yue':['工商管理硕士','93.8 分'],
        'staff-jia':['工学硕士','到任前考核']
      }[id]
      assert.ok(summaries[0].includes(degree),id+' '+summaries[0])
      assert.ok((await lead.nth(1).innerText()).includes(performance),id+' '+summaries[3])
      assert.match(summaries[3],/考核/)
      if(['staff-mu','staff-zhou','staff-yue','staff-jia'].includes(id)){
        assert.match(await hero.innerText(),/连续三年优秀/)
        assert.equal(await hero.locator('.rd-annual [data-good=true]').count(),3)
      }
      if(id==='staff-mu')assert.match(await hero.innerText(),/年度晋升[\s\S]*技术创新奖/)
      if(id!=='staff-gao')await capture(r.name+'员工洞察')
      assert.equal(await lead.count(),5)
      assert.equal(await hero.locator('.rd-annual [role=listitem]').count(),id==='staff-zhang'?0:3)
      if(id==='staff-li')assert.match(await hero.innerText(),/三年两优/)
      for(const j of [0,1]){
        await lead.nth(j).click()
        const dialog=hero.locator('dialog[open]')
        await dialog.locator('.rd-records').waitFor()
        assert.match(await dialog.innerText(),j?/年度考核/:/教育经历/)
        if(id==='staff-gao'&&j===1)await capture('高帆年度绩效依据')
        await page.keyboard.press('Escape')
        points++
      }
    }
    const reviewScores=await hero.locator('.review360 .rv-line strong').allTextContents()
    const top=await hero.locator('.rd-top .rd-tags button').allInnerTexts()
    assert.ok(top.length>0&&top.length<=6,r.name+' 首页只保留核心标签')
    const states=await hero.locator('.rd-dim .rd-tags').evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('button'),b=>[b.innerText,b.dataset.meaning])))
    for(const [label,meaning] of states.flat())if(meaning==='预警')assert.ok(top.includes(label),label)
    if(id==='group'){
      assert.ok(!top.includes('获奖增多'))
      assert.ok(states[2].some(([label])=>label==='获奖增多'))
    }
    for(const [label,meaning,pattern] of ({
      group:[['两项延期','预警',/线路复测/]],dept:[['3人持续高负荷','关注',/夜班集中/]],
      'staff-gao':[['连续高负荷','预警',/8\.5/],['加班逐月增加','关注',/32.*35.*38/],['兼岗时间冲突','预警',/重叠 2 小时/]]
    })[id]??[]){
      const tag=hero.locator('.rd-top .rd-tags button').filter({hasText:label})
      assert.equal(await tag.getAttribute('data-meaning'),meaning)
      await tag.click()
      const dialog=hero.locator('dialog.signal-dialog[open]')
      await dialog.locator('dl').waitFor()
      assert.match(await dialog.innerText(),pattern)
      assert.ok((await dialog.innerText()).includes(r.name))
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'detached'})
    }
    const original=r.lead.filter(p=>p.tag!=='骨干独立带队')
    const pointsToCheck=offset?original.filter(p=>p.index!==3).map(p=>p.index===2?{index:2}:p):original
    if(offset&&!pointsToCheck.some(p=>p.index===2))pointsToCheck.unshift({index:2})
    for(const [j,point] of pointsToCheck.entries()){
      const detailed=states[point.index].some(([label])=>label===point.tag)
      if(offset&&point.index===2){
        assert.ok(states[2].some(([,meaning])=>meaning==='达标'))
        assert.match(await lead.nth(j+offset).innerText(),/能力素质/)
      }else assert.ok(top.includes(point.tag)||detailed,r.name+' / '+point.tag+' 必须在核心区或所属维度展示')
      await lead.nth(j+offset).click()
      const dialog=hero.locator('dialog[open]')
      await dialog.locator('.rd-records').waitFor()
      if(offset&&point.index===2)assert.match(await dialog.innerText(),/专业判断[\s\S]*风险意识/)
      else assert.ok((await dialog.innerText()).includes(assessment(id,point.index).source))
      if(id==='staff-gao'&&j===2){
        assert.match(await dialog.innerText(),/32 小时.*35 小时.*38 小时/s)
        await capture('高帆加班依据')
      }
      await dialog.getByRole('button',{name:'进入'+r.dimensions[point.index].name+'分析',exact:true}).waitFor()
      await page.keyboard.press('Escape')
      points++
    }
    for(const [i,d] of r.dimensions.entries()){
      if(i===0)await hero.locator('.rd-dim').first().getByRole('button',{name:'进入'+d.name+'分析'}).click()
      else await desk.locator('.hw-tabs').getByRole('button',{name:d.name,exact:true}).click()
      const screen=desk.locator('.ly[data-dimension="'+d.name+'"]')
      await screen.waitFor()
      assert.equal(await desk.locator('.rd-canvas').count(),0)
      await screen.locator('.ly-top').waitFor()
      await screen.locator('.hw-stats').first().waitFor()
      await screen.locator('.ly-section .wk-region').first().waitFor()
      assert.ok((await screen.locator('.ly-ai').innerText()).includes(d.name+' · 综合洞察'))
      await screen.getByText('正在读取全面明细').waitFor({state:'hidden'})
      const topics=screen.locator('.tp-section')
      assert.ok(await topics.count()>=2)
      topicCount+=await topics.count()
      plotCount+=await topics.locator('.tp-plot').count()
      if(id==='staff-gao'&&i===0){
        const education=screen.locator('.tp-section[data-section="教育与专业背景"]')
        assert.match(await education.locator('.tp-result').innerText(),/网络工程.*工商管理硕士/)
        assert.doesNotMatch(await education.locator('.tp-methods').textContent(),/替班|值守|冲突/)
      }
      if(id==='staff-zhang'&&i===4)assert.equal(await topics.first().locator('.tp-trend').count(),0)
      if((id==='group'||id==='dept')&&i===3){
        for(const [selector,expected] of [['.tp-compare',/百分点/],['.tp-months',id==='group'?/64 → 102 人次/:/6 → 12 人天/]]){
          // The plot is unmounted while the disclosure generates. Keep the section locator stable.
          const key=await topics.filter({has:screen.page().locator(selector)}).getAttribute('data-section')
          assert.ok(key)
          const target=screen.locator('.tp-section[data-section="'+key+'"] details')
          await target.locator('summary').click()
          await target.locator('.hr-loading').waitFor()
          await target.locator(selector).waitFor()
          assert.match(await target.locator(selector).innerText(),expected)
          await target.locator('summary').click()
          await target.locator(selector).waitFor({state:'attached'})
        }
      }
      assert.ok(await topics.evaluateAll(items=>items.every(t=>t.querySelectorAll('p.tp-result').length===1&&
        t.querySelector('.tp-plot')&&t.querySelector('.tp-methods dd')&&t.querySelector('details li')&&
        t.scrollWidth<=t.clientWidth+1)),'子维度图、判断和依据 '+id+' '+d.name)
      if(['group','dept','staff-gao'].includes(id)){
        const sub=topics.first()
        await sub.locator('summary').click()
        await sub.locator('.hr-loading').waitFor()
        await sub.locator('.tp-plot').first().click()
        await sub.locator('.tp-table').or(sub.locator('.hr-loading')).first().waitFor()
        await sub.locator('.tp-table table').first().waitFor()
        await sub.getByText('返回图表',{exact:true}).click()
        await sub.locator('summary').click()
      }
      if(offset&&i===2)await checkReview(screen,reviewScores,id)
      await checkPanels({screen,topics,id,name:r.name,title:d.name,index:i,baseline})
      if(id.startsWith('staff-'))await desk.locator('.px-id .bd-face').waitFor()
      const proof=screen.locator('.ly-proof')
      assert.equal(await proof.count(),0,'默认不展开计算依据')
      assert.deepEqual(await screen.locator('.ly-reading .rd-tags button').evaluateAll(bs=>bs.map(b=>[b.innerText,b.dataset.meaning])),states[i],id+d.name+' 首页与维度标签相同')
      await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
      await proof.waitFor()
      assert.doesNotMatch(await proof.innerText(),/本人|我的(?:工时|饱和度|绩效)/,r.name+d.name+' 依据')
      const text=await screen.locator('.canvas-reading').innerText()
      assert.ok(text.includes(summaries[i]),r.name+d.name+' '+text.slice(0,260))
      if(id==='staff-mu'&&i===3)assert.match(await screen.innerText(),/94.1/)
      if(id==='staff-jia'&&i===2){
        assert.match(text,/上级 3 人.*同级 5 人.*下级 8 人/s)
        await capture('林嘉宁能力反馈')
      }
      if(id==='staff-zhang'&&i===3)assert.doesNotMatch(await screen.innerText(),/92\.4|2025 年考核为优秀/)
      assert.ok(text.includes(period)&&(i===2&&offset?text.includes('各项按参与人数加权'):text.includes(assessment(id,i).source)))
      assert.doesNotMatch(text,/演示|样稿|拟真|2026-12-19|undefined|NaN|本人|我的(?:工时|饱和度|绩效)/)
      assert.doesNotMatch(await screen.innerText(),/\b(null|undefined|NaN)\b/,r.name+' '+d.name)
      assert.ok(await screen.evaluate(node=>node.scrollWidth<=node.clientWidth+2),'layout '+id+d.name)
      if(i===r.dimensions.length-1)assert.ok(text.includes(work(id).at(-1).rate.toFixed(1)+'%'))
      await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
      await proof.waitFor({state:'hidden'})
      if(id==='staff-gao'&&[0,3,4].includes(i)||id==='dept'&&[1,3].includes(i)||id==='group'&&i===2)await capture(r.name+d.name)
      if(id==='staff-gao'&&i===4){
        await click('全面')
        await click('人力视角')
        await screen.locator('.ly-reading[data-role="hr"]').waitFor()
        await screen.getByText('正在读取全面明细').waitFor({state:'hidden'})
        assert.ok((await screen.locator('.hw-stats').first().innerText()).includes(String(work(id).at(-1).hours)))
        await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
        await proof.getByText(/按个人实际承担/).waitFor()
        await click('展开智询')
        const input=desk.locator('.hr-rail textarea').last()
        await input.fill('加班增加了多少')
        await input.press('Enter')
        await desk.locator('.hr-rail').getByText(/32 小时.*35 小时.*38 小时/).first().waitFor()
      }
      dimensions++
    }
    await click('全部信息')
    await desk.locator('.wk-grid').first().waitFor()
    await click('概览')
    await desk.locator(id.startsWith('staff-')?'.ly.person-home':'.ly.org-home').waitFor()
    await click('智询洞察')
    await hero.waitFor()
    console.log('PASS',r.name,r.dimensions.length,'dimensions')
  }
  await page.getByRole('button',{name:'组织画像',exact:true}).click()
  await check('group')
  await select(/^集团本部\s+\d+ 人$/)
  await select(/^信息科技二部\s+52 人$/)
  await check('dept')
  await click('返回首页')
  await page.getByRole('button',{name:'员工画像',exact:true}).click()
  for(const {id,name} of examples.slice(2)){
    await desk.getByLabel('搜索员工').fill(name)
    await desk.locator('.rg-person').filter({hasText:name}).first().click()
    await check(id)
    await click('返回花名册')
  }
  assert.equal(dimensions,43)
  assert.equal(points,45)
  console.log('PASS',dimensions,'dimension routes,',dimensions*2,'board checks,',points,'judgments and evidence,',topicCount,'topic readings,',plotCount,'plots')
}
