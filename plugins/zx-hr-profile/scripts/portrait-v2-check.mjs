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
    assert.equal(await title.innerText(),name)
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
  await click('查看智能产品部画像')
  await compareTitle('智能产品部')
  assert.match(await shell.innerText(),/杜旭轩/)
  // The previous integrated installer still uses the 1.0.43 judgment view.
  const board=shell.locator('.oi-grid')
  const current=await board.count()>0
  if(app || process.env.HR_VERIFY_V2==='1')assert.ok(current,'Expected 1.0.44 or newer')
  if(!current)assert.match(await shell.innerText(),/萧晗和/)
  await capture('01-智能产品部')
  if(current){
    assert.deepEqual(await board.locator('h2').allTextContents(),['人员队伍','重点工作','运行情况'])
    assert.equal(await board.locator('table').count(),0)
  }
  const geometry=()=>shell.evaluate(el=>{
    const boxes=['.pr-title','.oi-grid','.oi-review'].map(q=>el.querySelector(q)?.getBoundingClientRect())
    return boxes.every((box,i)=>box&&(!i||box.top>=boxes[i-1].bottom-1))&&boxes[1].height<=300&& !el.querySelector('.oi-facts')
  })
  if(current){
    assert.ok(await geometry(),'Title, three small cards and analysis must coexist')
    const brief=await board.innerText()
    await click('深度洞察')
    assert.equal(await board.innerText(),brief)
    assert.match(await shell.locator('.oi-review').innerText(),/萧晗和/)
    await click('初步洞察')
    await click('结构图')
    await shell.locator('.oi-tree').waitFor()
    assert.doesNotMatch(await shell.locator('.oi-tree').innerText(),/杜旭轩|萧晗和/)
    await click('智询洞察')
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
  assert.match(await shell.innerText(),/归口部门/)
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
  assert.ok((await shell.innerText()).includes('C++'))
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
    assert.doesNotMatch(await shell.innerText(),/杜旭轩|萧晗和|智能产品部|成员名册/)
    await shell.locator('.oi-child').filter({hasText:'飞创公司'}).click()
    await compareTitle('飞创公司')
    assert.equal(await shell.locator('.oi-child').count(),14)
    assert.doesNotMatch(await shell.innerText(),/杜旭轩|萧晗和|成员名册/)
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
  await click('返回')
  await click('人力知识库')
  await page.getByLabel('查找岗位要求').fill('绩效')
  assert.ok(await shell.locator('tbody tr').count())
  await click('返回')
  await page.locator('.hp-unit').first().waitFor()
  console.log('PASS V2 · 4 org + 7 leadership dimensions, observed style and two engagement periods, navigation, refresh, roster, catalog, dark mode')
}
