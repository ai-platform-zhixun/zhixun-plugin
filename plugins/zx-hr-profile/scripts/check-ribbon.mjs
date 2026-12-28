import assert from 'node:assert/strict'
import {join} from 'node:path'

export async function checkRibbon({page, app, desk, out}) {
  const button = (name,root=page)=>root.getByRole('button',{name,exact:true})
  const verify = async (kind,names) => {
    const bar = desk.locator('.profile-ribbon')
    await desk.locator('.dc-open').first().waitFor({timeout:45000})
    const buttons = bar.locator('.pr-dimensions button[aria-pressed]')
    assert.equal(await bar.locator('.pr-dimensions button').first().innerText(),'智询')
    assert.equal(await desk.locator('.hw-top').count(),0)
    assert.deepEqual(await buttons.allTextContents(), ['智询洞察',...names])
    assert.doesNotMatch(await bar.innerText(),/概览|全部信息|人力资源规划|以岗找人/)
    for (const width of [1450,1060,760]) {
      await app.evaluate(({BrowserWindow},w)=>BrowserWindow.getAllWindows()[0].setContentSize(w,820),width)
      await page.waitForTimeout(200)
      assert.equal(await bar.locator('.pr-dimensions button[aria-pressed=true]').innerText(),'智询洞察')
      assert.ok(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.ok(await buttons.evaluateAll(nodes=>nodes.every(n=>{
        const icon=n.querySelector('svg')?.getBoundingClientRect()
        return icon?.bottom<=n.querySelector("span").getBoundingClientRect().top && icon?.width>=20 && n.clientHeight>=44 && n.scrollWidth<=n.clientWidth+1 &&
          parseFloat(getComputedStyle(n).fontSize)>=15
      })),kind+' '+width+'px 的维度按钮需清晰可读')
      if (out) await page.screenshot({path:join(out,kind+width+'.png')})
    }
    const nav=bar.locator('.pr-dimensions')
    await button(names[0],nav).focus()
    await page.keyboard.press('Enter')
    await desk.locator('.ly[data-dimension="'+names[0]+'"] .ly-reading').waitFor()
    await button('传统看板',bar).click()
    await desk.locator('.bd').first().waitFor()
    await button(names[0],nav).click()
    await button('返回看板',bar).click()
    await desk.locator('.bd').first().waitFor()
    await button('传统看板',bar).click()
    await desk.locator('.dc-open').first().waitFor()
    console.log('PASS',kind,'ribbon, keyboard, traditional dashboard and return')
  }
  await button('组织画像').click()
  await verify('组织',['组织结构','人员配置','组织能力','工时投入'])
  await button('返回首页').click()
  await button('员工画像').click()
  await desk.getByLabel('搜索员工').fill('高帆')
  await desk.locator('.rg-person').filter({hasText:'高帆'}).first().click()
  await verify('员工',['基本信息','关键历练','能力素质','成就信息','工作投入'])
}
