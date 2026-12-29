import { checkKnowledgeEntry } from './check-knowledge-entry.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

export async function checkV2({page,app,out}) {
  page.setDefaultTimeout(10000)
  const btn=name=>page.locator('.zx-hr').getByRole('button',{name,exact:true}).first()
  const click=name=>btn(name).click()
  const shell=page.locator('.v2-shell')
  const title=page.locator('.v2-title h1')
  const tabs=shell.locator('.pr-dimensions button span')
  const compareTitle=async name=>{
    await title.filter({hasText:name}).waitFor()
    const subject=await title.innerText()
    if(subject.includes(' - '))assert.equal(subject,'飞创公司 - '+name)
    else assert.equal(subject,name)
  }
  const dimensions=async labels=>{
    assert.deepEqual(await tabs.allTextContents(),['智询洞察',...labels])
    for (const label of labels) {
      await click(label)
      assert.equal((await shell.locator('.v2-judgment h3').innerText()).trim(),label)
      assert.ok(await shell.locator('.v2-judgment p').innerText())
    }
  }
  const resize=(w,h)=>app?app.evaluate(({BrowserWindow},[w,h])=>BrowserWindow.getAllWindows()[0].setContentSize(w,h),[w,h])
    :page.setViewportSize({width:w,height:h})
  const capture=async name=>{
    await page.waitForTimeout(260)
    assert.ok(await shell.evaluate(e=>e.clientWidth>=e.scrollWidth-1&&e.clientHeight>450))
    if(out)await shell.screenshot({path:join(out,name+'.png')})
  }
  await resize(1500,900)
  if(app || process.env.HR_VERIFY_LIGHT_ENTRY==='1'){
    const start=page.locator('.hp-home:visible .hp-start')
    const entries=start.locator('.hp-entry')
    const dark=await page.evaluate(()=>document.body.hasAttribute('data-ds-dark-theme'))
    await entries.first().waitFor()
    assert.deepEqual(await entries.locator('strong').allTextContents(),['组织画像','员工画像','人力知识库'])
    assert.deepEqual(await entries.locator('b').allTextContents(),['查看集团','打开花名册','浏览知识库'])
    const states=app?[[1440,900,false],[1366,768,false],[1024,740,true],[735,740,false],[375,812,true],[320,740,false]]:[[1500,900,dark]]
    try{
      for(const [w,h,night] of states){
        await resize(w,h)
        await page.evaluate(v=>document.body.toggleAttribute('data-ds-dark-theme',v),night)
        await page.waitForTimeout(220)
        const result=await entries.evaluateAll(async buttons=>{
          const first=getComputedStyle(buttons[0],'::before').backgroundImage
          const asset=new Image()
          asset.src=first.slice(5,-2)
          await asset.decode()
          return {
            size:[asset.naturalWidth,asset.naturalHeight],
            offline:first.startsWith('url("data:image/png;base64,'),
            positions:buttons.map(node=>getComputedStyle(node,'::before').backgroundPositionY),
            valid:buttons.every(node=>{
              const r=node.getBoundingClientRect(), title=node.querySelector('strong').getBoundingClientRect()
              return getComputedStyle(node,'::before').backgroundImage===first &&
                title.left>=r.left && title.right<=r.right+1 && title.bottom<=r.bottom+1 &&
                r.height>=80 && node.scrollWidth<=node.clientWidth+1
            })
          }
        })
        assert.deepEqual(result.size,[1254,1254])
        assert.deepEqual(result.positions,['0%','50%','100%'])
        assert.ok(result.offline&&result.valid,'Entry artwork or title overflow at '+w)
        if(out)await start.screenshot({path:join(out,'光影-'+w+(night?'-深色':'')+'.png'),animations:'disabled'})
      }
    }finally{
      await page.evaluate(v=>document.body.toggleAttribute('data-ds-dark-theme',v),dark)
      await resize(1500,900)
      await page.waitForTimeout(180)
    }
    console.log('PASS three offline photo entries, labels, actions and bounds',states.length)
  }
  if(await page.locator('.hp-modes').getByRole('button',{name:'左侧导航',exact:true}).count()){
    const {checkFocus}=await import('./profile-focus-check.mjs')
    return checkFocus({page,out,resize})
  }
  await click('查看智能产品部画像')
  await compareTitle('智能产品部')
  assert.match(await shell.innerText(),/杜旭轩/)
  // The previous integrated installer still uses the 1.0.43 judgment view.
  const board=shell.locator('.oi-grid')
  const topics=shell.getByRole('navigation',{name:'洞察主题'})
  const review=shell.locator('.oi-review')
  const navButton=name=>topics.getByRole('button',{name,exact:true})
  const checkNav=async labels=>{
    assert.deepEqual(await topics.getByRole('button').allTextContents(),labels)
    assert.doesNotMatch(await shell.innerText(),/初步洞察|深度洞察|四维洞察|精简版|完整版/)
    assert.equal(await topics.locator('[aria-pressed=true]').innerText(),labels[0])
  }
  const checkDirect=async()=>{
    assert.equal(await topics.count(),0)
    assert.equal(await shell.locator('.oi-rail,.oi-nav').count(),0)
    assert.equal(await review.locator(':scope > .od-stack').count(),1)
  }
  const card=label=>board.getByRole('button',{name:label,exact:true})
  const navigation=!!app||process.env.HR_VERIFY_NAV==='1'||await topics.count()>0
  const current=await board.count()>0
  const layered=await shell.locator('.od-board').count()>0
  if(app || process.env.HR_VERIFY_V2==='1')assert.ok(current,'Expected 1.0.44 or newer')
  if(!current)assert.match(await shell.innerText(),/萧晗和/)
  await capture('01-智能产品部')
  if(current){
    assert.deepEqual(await board.locator('h2').allTextContents(),layered?['人员队伍','运行情况','重点工作']:['人员队伍','重点工作','运行情况'])
    assert.equal(await board.locator('table').count(),0)
  }
  const geometry=()=>shell.evaluate(el=>{
    const boxes=['.pr-title','.oi-grid','.oi-review'].map(q=>el.querySelector(q)?.getBoundingClientRect())
    return boxes.every((box,i)=>box&&(!i||box.top>=boxes[i-1].bottom-1))&&boxes[1].height<=(el.querySelector('.od-board')?360:300)&& !el.querySelector('.oi-facts')
  })
  if(current){
    assert.ok(await geometry(),'Title, three small cards and analysis must coexist')
    const brief=await board.innerText()
    if(layered){
      assert.equal(await title.innerText(),'飞创公司 - 智能产品部')
      await checkDirect()
      assert.equal(await shell.locator('.od-summary').count(),0)
      assert.ok(await shell.locator('.dm-questions button').count())
      assert.deepEqual(await review.locator('[data-topic="0"] .od-text h3').allTextContents(),['组织结构','人员配置','组织能力'])
      assert.match(brief,/与上月比/)
      assert.match(brief,/与去年同期比/)
      await board.locator('h2 button').first().click()
      await capture('20-部门构成')
      await card('运行情况').focus()
      await page.keyboard.press('Enter')
      await review.locator('[data-topic="1"]:focus').waitFor()
      assert.match(await review.innerText(),/与集团平均值/)
      await board.locator('h2 button').last().click()
      await review.locator('[data-topic="2"]:focus').waitFor()
      assert.match(await review.innerText(),/萧晗和/)
      await card('人员队伍').click()
      assert.equal(await board.innerText(),brief)
    }else if(navigation){
      await checkNav(['近期交付','队伍构成','能力梯队','负荷出勤'])
      assert.match(await review.innerText(),/萧晗和/)
      await board.locator('h2 button').first().click()
      assert.equal(await review.locator('.oi-wheel').count(),2)
      assert.equal(await navButton('队伍构成').getAttribute('aria-pressed'),'true')
      await capture('20-部门构成')
      await navButton('能力梯队').focus()
      await page.keyboard.press('Enter')
      assert.ok(await review.locator('.oi-skill').count())
      await board.locator('h2 button').last().click()
      assert.equal(await review.locator('.oi-plot button').count(),6)
      await navButton('队伍构成').click()
      assert.equal(await board.innerText(),brief)
    }
    await click(layered?'查看组织结构':'结构图')
    await shell.locator('.oi-tree').waitFor()
    assert.doesNotMatch(await shell.locator('.oi-tree').innerText(),/杜旭轩|萧晗和/)
    if(await shell.locator('.oi-plan-tree').count()){
      const select=name=>shell.getByRole('navigation',{name:'选择明细'}).getByRole('button',{name,exact:true}).click()
      const rows=name=>shell.getByRole('table',{name,exact:true}).locator('tbody tr')
      assert.equal(await rows('岗位职责').count(),4)
      await capture('11-组织结构')
      await select('应用分工')
      assert.equal(await rows('应用分工').count(),5)
      await capture('12-应用分工')
      await select('管理跨度')
      assert.equal(await rows('管理跨度').count(),4)
      await capture('13-管理跨度')
      await click('人员配置')
      assert.equal(await rows('岗位配置').count(),4)
      await capture('14-人员配置')
      await select('年度规划')
      await capture('15-年度规划')
      await select('接续盘点')
      assert.match(await shell.innerText(),/授权评审/)
      assert.doesNotMatch(await shell.innerText(),/试岗|推广/)
      await capture('16-接续盘点')
      await click('萧晗和')
      await compareTitle('萧晗和')
      await click('基本信息')
      assert.match(await shell.innerText(),/授权评审/)
      await capture('17-岗位内授权')
      await click('智能产品部')
      await compareTitle('智能产品部')
      await click('人员配置')
      await select('人员构成')
      await capture('18-人员构成')
      await resize(1024,740)
      await select('接手依据')
      await capture('19-窄窗接续')
      await resize(1500,900)
    } else assert.notEqual(process.env.HR_VERIFY_PLAN,'1')
    await click('智询洞察')
    if(layered)await card('重点工作').click()
    else if(navigation)await navButton('近期交付').click()
    await click('交付明细')
    assert.ok(await shell.locator('table[aria-label="下月交付"]').count())
  }
  await dimensions(['组织结构','人员配置','组织能力','工时投入'])
  await click('组织能力')
  await capture('02-组织能力')
  await click('萧晗和')
  await compareTitle('萧晗和')
  assert.match(await shell.innerText(),/从专家接手到独立完成/)
  await capture('03-员工画像')
  await dimensions(['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度'])
  assert.doesNotMatch(await shell.innerText(),/仅本人|本人演示/)
  assert.match(await shell.innerText(),/主动担责/)
  assert.match(await shell.innerText(),/授权范围/)
  assert.equal(await shell.locator('table').first().locator('tbody tr').count(),5)
  await capture('07-敬业度')
  await click('性格特点')
  assert.doesNotMatch(await shell.innerText(),/仅本人|本人演示/)
  assert.match(await shell.innerText(),/审慎求证/)
  assert.match(await shell.innerText(),/归口部门|依赖关系/)
  assert.ok(await shell.locator('table').count())
  await capture('08-性格特点')
  await click('关键历练')
  assert.match(await shell.innerText(),/杜旭轩/)
  await capture('04-关键历练')
  await click('能力素质')
  await capture('05-能力素质')
  await resize(1024,740)
  const initiallyDark=await page.evaluate(()=>document.body.hasAttribute('data-ds-dark-theme'))
  await page.evaluate(()=>document.body.toggleAttribute('data-ds-dark-theme',true))
  await page.locator('.zx-hr[data-dark=true]').waitFor()
  await capture('06-窄窗深色')
  await page.evaluate(dark=>document.body.toggleAttribute('data-ds-dark-theme',dark),initiallyDark)
  await resize(1500,900)
  await click('智能产品部')
  await compareTitle('智能产品部')
  assert.equal(await btn('组织能力').getAttribute('aria-pressed'),'true')
  await click('成员 20')
  await click('集团新人')
  assert.match(await shell.locator('.v2-directory>.v2-tablehead').innerText(),/10 人/)
  await click('集团新人')
  await page.getByLabel('搜索员工').fill('许雨源')
  await click('许雨源')
  await compareTitle('许雨源')
  await click('能力素质')
  assert.match(await shell.innerText(),/C\+\+|Python|推理优化/)
  await click('花名册')
  assert.equal(await page.getByLabel('搜索员工').inputValue(),'许雨源')
  await click('返回')
  await compareTitle('智能产品部')
  await click('展开智询')
  await page.getByLabel('查询画像依据').fill('并行')
  await page.locator('.v2-answer').first().click()
  await click('汇报')
  assert.equal(await page.locator('.v2-dimlist[data-report=true] button').count(),4)
  await click('智询洞察')
  const summary=current?board:shell.locator('.v2-judgment')
  const before=await summary.innerText()
  await click('重新生成')
  await compareTitle('智能产品部')
  assert.equal(await summary.innerText(),before)
  await click('工作台首页')
  await click('组织画像')
  await compareTitle(current?'大连商品交易所集团画像':'大连商品交易所集团')
  assert.match(await shell.innerText(),/1,532/)
  if(current){
    assert.ok(await geometry())
    assert.equal(await shell.locator('.oi-child').count(),7)
    const groupDelivery=navigation?await board.locator('.oi-donut strong').last().innerText():null
    if(layered){
      await checkDirect()
      await capture('21-直属单位对比')
      assert.equal(await board.locator('.oi-donut strong').first().innerText(),'99.4%')
      assert.match(await board.innerText(),/287/)
      assert.match(await board.innerText(),/岗位缺编/)
      for(const index of [0,1,2]){
        await board.locator('h2 button').nth(index).click()
        await review.locator('[data-topic="'+index+'"]:focus').waitFor()
      }
      await capture('22-本月交付')
      await review.getByRole('button',{name:'对比各组织交付'}).click()
      for(const label of ['运行','流动','构成','交付','编制']){
        await review.getByRole('group',{name:'对比指标'}).getByRole('button',{name:label}).click()
        assert.equal(await review.locator('.oi-child').count(),7)
      }
    }else if(navigation){
      await checkNav(['单位对比','人员流动','重点工作','运行情况'])
      const rows=review.locator('.oi-rows')
      const first=board.locator('.oi-summary').first()
      if(await first.locator('.oi-flow').count())assert.deepEqual(await first.locator('.oi-flow b').allTextContents(),['16','10'])
      await capture('21-直属单位对比')
      for(const [i,header] of ['净调入','下月交付','本月投入率'].entries()){
        await board.locator('h2 button').nth(i).click()
        assert.equal(await rows.getAttribute('data-view'),String(i+1))
        assert.ok((await rows.locator('.oi-columns').innerText()).includes(header))
        assert.equal(await topics.getByRole('button').nth(i+1).getAttribute('aria-pressed'),'true')
        assert.equal(await rows.locator('.oi-child').count(),7)
      }
      await navButton('重点工作').click()
      assert.match(await review.innerText(),/7 项未按期验收/)
      await capture('22-本月交付')
      await navButton('单位对比').click()
    }
    assert.doesNotMatch(await shell.innerText(),/杜旭轩|萧晗和|智能产品部|成员名册/)
    await shell.locator('.oi-child').filter({hasText:'飞创公司'}).click()
    await compareTitle('飞创公司')
    const exchange=!!await shell.locator('.oi-child').filter({hasText:'测试一部'}).count()
    if(navigation)assert.equal(groupDelivery,exchange?'96.2%':'96%')
    if(process.env.HR_VERIFY_SERVICES==='1')assert.ok(exchange)
    assert.equal(await shell.locator('.oi-child').count(),exchange?16:14)
    if(layered)await checkDirect()
    else if(navigation)await checkNav(['部门对比','人员流动','重点工作','运行情况'])
    assert.doesNotMatch(await shell.innerText(),/杜旭轩|萧晗和|成员名册/)
    if(exchange){
      const select=name=>shell.getByRole('navigation',{name:'选择明细'}).getByRole('button',{name,exact:true}).click()
      const table=name=>shell.getByRole('table',{name,exact:true})
      for(const [department,scope,n] of [['测试一部','日终重跑',5],['测试二部','会员权限',5],['交易产品部','峰值延迟',8]]){
        await shell.locator('.oi-child').filter({hasText:department}).click()
        await compareTitle(department)
        if(layered){
          await resize(1500,1450)
          for(const label of ['运行情况','重点工作','运行情况']){
            await card(label).click()
            await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
            await review.locator('[data-topic="'+(label==='运行情况'?1:2)+'"]:focus').waitFor()
          }
          await resize(1500,900)
          await shell.locator('.v2-main').evaluate(el=>el.scrollTop=0)
        }
        if(layered&&department==='测试二部'&&process.env.HR_VERIFY_BOARD==='1'){
          assert.match(await shell.innerText(),/非功能测试工程师缺 1 人/)
          await capture('38-满编错配')
        }
        await click('组织结构')
        assert.equal(await table('职责与岗位').locator('tbody tr').count(),n)
        if(department==='测试一部')await capture('31-测试一部组织结构')
        await select('送测与验收')
        assert.ok((await table('送测与验收').innerText()).includes(scope))
        await capture('32-'+department+'送测与验收')
        if(department==='测试二部'){
          await click('组织能力')
          await select('技能核对')
          const stable=table('技能核对').locator('tbody tr').filter({hasText:'稳定性测试'})
          assert.deepEqual(await stable.locator('td').allTextContents(),['稳定性测试','4','0','4'])
          await stable.scrollIntoViewIfNeeded()
          await capture('37-测试二部技能核对')
        }
        await click('人员配置')
        assert.equal(await table('岗位配置').locator('tbody tr').count(),n)
        await capture('33-'+department+'人员配置')
        if(department==='测试一部'){
          await select('在册人员')
          await click('下一页')
          const member=table('在册人员').locator('tbody tr').filter({hasText:'非功能测试工程师'}).first().getByRole('button')
          const who=(await member.innerText()).trim()
          await member.click()
          await compareTitle(who)
          await click('能力素质')
          assert.match(await shell.innerText(),/性能测试/)
          assert.match(await table('本人申报').innerText(),/稳定性测试/)
          await table('本人申报').scrollIntoViewIfNeeded()
          await capture('34-非功能测试技能')
          await click('关键历练')
          assert.match(await shell.innerText(),/响应分位|恢复时间/)
          await capture('35-非功能测试证据')
          await click(department)
          await compareTitle(department)
        }
        await click('工作台首页')
        await click('查看飞创公司画像')
        await compareTitle('飞创公司')
      }
    }
    await shell.locator('.oi-child').filter({hasText:'智能产品部'}).click()
    await compareTitle('智能产品部')
    assert.match(await shell.innerText(),/杜旭轩/)
  }
  await click('工作台首页')
  await click('查看飞创公司画像')
  await compareTitle('飞创公司')
  assert.match(await shell.innerText(),/402/)
  await click('工作台首页')
  await click('员工画像')
  assert.match(await shell.innerText(),/1532 人/)
  if(process.env.HR_VERIFY_SERVICES==='1'){
    await page.getByLabel('所属单位').selectOption({label:'飞创公司'})
    await page.getByLabel('所属部门').selectOption({label:'测试二部'})
    await page.getByLabel('搜索员工').fill('稳定性测试')
    assert.match(await shell.innerText(),/4 人/)
    assert.equal(await shell.locator('tbody tr').count(),4)
    await capture('36-花名册技能筛选')
  }
  await click('返回')
  await checkKnowledgeEntry({page})
  await page.locator('.hp-unit').first().waitFor()
  console.log('PASS V2 · 4 org + 7 leadership dimensions, observed style and two engagement periods, navigation, refresh, roster, catalog, dark mode')
}
