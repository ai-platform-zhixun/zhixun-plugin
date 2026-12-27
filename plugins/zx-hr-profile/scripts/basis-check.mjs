import assert from 'node:assert/strict'
import {exampleReading,examples} from '../src/executive-reading.ts'
import {assessment,period,work} from '../src/reading-basis.ts'

export async function checkBasis({desk,page,capture,app}){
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
    assert.doesNotMatch(await hero.innerText(),/演示|样稿|拟真|2026-12-19|undefined|NaN/)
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
    const top=await hero.locator('.rd-top .rd-tags').innerText()
    for(const [j,point] of r.lead.filter(p=>p.tag!=='骨干独立带队').entries()){
      assert.ok(top.includes(point.tag),r.name+' / '+point.tag)
      await lead.nth(j+offset).click()
      const dialog=hero.locator('dialog[open]')
      await dialog.locator('.rd-records').waitFor()
      assert.ok((await dialog.innerText()).includes(assessment(id,point.index).source))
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
      const topics=screen.locator('.tp-section')
      assert.ok(await topics.count()>=2)
      topicCount+=await topics.count()
      plotCount+=await topics.locator('.tp-plot').count()
      if(id==='staff-gao'&&i===0){
        const education=topics.first()
        assert.match(await education.locator('.tp-result').innerText(),/网络工程.*工商管理硕士/)
        assert.doesNotMatch(await education.locator('.tp-methods').textContent(),/替班|值守|冲突/)
      }
      if(id==='staff-zhang'&&i===4)assert.equal(await topics.first().locator('.tp-trend').count(),0)
      if((id==='group'||id==='dept')&&i===3){
        for(const [selector,expected] of [['.tp-compare',/百分点/],['.tp-months',id==='group'?/64 → 102 人次/:/6 → 12 人天/]]){
          const target=topics.locator('details:has('+selector+')')
          await target.locator('summary').click()
          assert.match(await target.locator(selector).innerText(),expected)
          await target.locator('summary').click()
        }
      }
      assert.ok(await topics.evaluateAll(items=>items.every(t=>t.querySelectorAll('p.tp-result').length===1&&
        t.querySelector('.tp-plot')&&t.querySelector('.tp-methods dd')&&t.querySelector('details li')&&
        t.scrollWidth<=t.clientWidth+1)),'子维度图、判断和依据 '+id+' '+d.name)
      if(['group','dept','staff-gao'].includes(id)){
        const sub=topics.first()
        await sub.locator('summary').click()
        await sub.locator('.tp-plot').first().click()
        await sub.locator('.tp-table table').first().waitFor()
        await sub.getByText('返回图表',{exact:true}).click()
        await sub.locator('summary').click()
        const depth=screen.locator('.ly-switch').first()
        for(const label of ['精简','全面']){
          await depth.getByRole('button',{name:label,exact:true}).click()
          await screen.getByText('正在读取全面明细').waitFor({state:'hidden'})
          assert.equal(await screen.locator('.tp-insight details[open]').count(),0)
          assert.equal(await screen.locator('.tp-context').count(),label==='全面'?await topics.count():0)
          const original=screen.locator('.tp-original')
          const charts=original.locator('.wk-grid > *')
          const totals={group:[20,31,20,28],dept:[20,31,20,28],'staff-gao':[15,17,21,19,19]}
          const expected=totals[id][i]
          assert.equal(await charts.count(),expected,id+d.name+label+' 原图表应和旧版全面一致')
          assert.ok(await charts.evaluateAll(items=>items.every(e=>e.getBoundingClientRect().height>0)))
          assert.equal(await screen.getByText('相关图表',{exact:true}).count(),0)
          assert.equal(await screen.locator('.tp-nav,.tp-band,.tp-contents').count(),0)
          assert.doesNotMatch(await screen.innerText(),/图表目录|回到目录/)
          assert.ok(await screen.evaluate(e=>{
            const first=e.querySelector('.tp-original .wk-grid > *')
            return first && first.getBoundingClientRect().top < e.querySelector('.tp-section').getBoundingClientRect().top
              && e.scrollWidth<=e.clientWidth+2
          }),id+d.name+label+' 原图表优先')
          if(i===3&&id==='group')assert.ok(await charts.evaluateAll(items=>
            items[0].getBoundingClientRect().right<=items[1].getBoundingClientRect().left))
        }
        await depth.getByRole('button',{name:'精简',exact:true}).click()
      }
      if(id.startsWith('staff-'))await desk.locator('.px-id .bd-face').waitFor()
      const proof=screen.locator('.ly-proof')
      if(i>0)await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
      await proof.waitFor()
      const text=await screen.locator('.canvas-reading').innerText()
      assert.ok(text.includes(summaries[i]),r.name+d.name+' '+text.slice(0,260))
      if(id==='staff-mu'&&i===3)assert.match(await screen.innerText(),/94.1/)
      if(id==='staff-jia'&&i===2){
        assert.match(text,/上级 3 人.*同级 5 人.*下级 8 人/s)
        await capture('林嘉宁能力反馈')
      }
      if(id==='staff-zhang'&&i===3)assert.doesNotMatch(await screen.innerText(),/92\.4|2025 年考核为优秀/)
      assert.ok(text.includes(period)&&text.includes(assessment(id,i).source))
      assert.doesNotMatch(text,/演示|样稿|拟真|2026-12-19|undefined|NaN/)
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
        const input=desk.locator('.hr-rail textarea').last()
        if(await input.count()){
          await input.fill('加班增加了多少')
          await input.press('Enter')
          await desk.locator('.hr-rail').getByText(/32 小时.*35 小时.*38 小时/).first().waitFor()
        }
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
  console.log('PASS',dimensions,'dimension routes,',points,'judgments and evidence,',topicCount,'topic readings,',plotCount,'plots')
}
