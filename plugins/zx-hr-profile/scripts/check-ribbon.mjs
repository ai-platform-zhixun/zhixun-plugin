import assert from 'node:assert/strict'
import { join } from 'node:path'

const items = {
  员工: ['标签找人', '以岗找人', '以人找人', '以事找人', '人才对比', '绩效分析', '人才盘点'],
  组织: ['人力资源规划', '人员结构优化', '团队智能组建', '工作负荷诊断'],
}

export async function checkRibbon({ page, app, desk, out }) {
  const bar = desk.locator('.hr-ribbon')
  const tabs = bar.getByRole('tab')
  const panel = bar.getByRole('tabpanel')
  const select = (name) => bar.getByRole('tab', { name, exact: true })
  const button = (name) => desk.getByRole('button', { name, exact: true })
  const verify = async (name) => {
    assert.deepEqual(await tabs.allTextContents(), ['员工', '组织'])
    assert.equal(await select(name).getAttribute('aria-selected'), 'true')
    assert.deepEqual(await panel.getByRole('button').allTextContents(), items[name])
    assert.equal(await panel.locator('button:enabled .rb-big-icon svg path[d]').count(), items[name].length)
    assert.ok(await panel.getByRole('button').evaluateAll(buttons =>
      buttons.every(button => getComputedStyle(button).opacity === '1' && !button.title.includes('暂未开放'))))
    assert.equal(await bar.locator('.qx-utils,.qx-tools,.qx-date,.hw-tool,.ai-entry').count(), 0)
    assert.doesNotMatch(await bar.innerText(), /可视化|保存专题|更多|总结|报告|WeKnora/)
    const height = await panel.evaluate(e => [e.offsetHeight, e.scrollHeight - e.clientHeight])
    assert.deepEqual(height, [80, 0], '洞察和常规看板共用第二行功能栏')
    assert.ok(await panel.locator('button .rb-big-icon').evaluateAll(icons=>icons.every(icon=>{
      const r=icon.querySelector('svg').getBoundingClientRect()
      const b=icon.closest('button').getBoundingClientRect()
      return r.width>=18&&r.bottom<=b.bottom-12&&Math.abs((r.left+r.right-b.left-b.right)/2)<3
    })),'命令图标在文字上方居中')
    assert.ok(await bar.evaluate(e => e.scrollWidth <= e.clientWidth))
  }
  await page.getByRole('button', { name: '组织画像', exact: true }).click()
  await bar.waitFor()
  await verify('组织')
  await desk.locator('nav.hw-tabs').getByText('概览',{exact:true}).click()
  assert.equal(await desk.locator('.hr-rail:visible').count(),0)
  await button('展开智询').click()
  await desk.locator('textarea').fill('保留这段输入')
  // The overview itself loads the HQ branch and its department rosters asynchronously.
  await page.waitForFunction(()=>{
    const nodes=document.querySelectorAll('.hr-container .org-branch .org-dept:enabled')
    return nodes.length>0 && Array.from(nodes).every(b=>b.parentElement.querySelector('[data-member],.org-staff,p'))
  })
  const before = await page.evaluate(() => window.profileReads.length)
  for (const [width, dark] of [[1366, false], [360, false], [760, true]]) {
    await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 768), width)
    await page.evaluate(b => document.body.toggleAttribute('data-ds-dark-theme', b), dark)
    await page.locator('.zx-hr[data-dark="' + dark + '"]').waitFor()
    for (const name of Object.keys(items)) {
      await select(name).click()
      await verify(name)
      for (const command of await panel.getByRole('button').all()) await command.click()
      assert.equal(await select(name).getAttribute('aria-selected'), 'true')
      assert.equal(await desk.locator('textarea').inputValue(), '保留这段输入')
      const overflow = await panel.evaluate(e => e.scrollWidth > e.clientWidth)
      assert.equal(overflow,width===360)
      if (overflow) {
        await panel.evaluate(e => e.scrollLeft = e.scrollWidth)
        assert.ok(await panel.evaluate(e => e.lastElementChild.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1))
      }
      if (out && !overflow) await bar.screenshot({ path: join(out, name + '-' + width + '.png') })
    }
  }
  await select('组织').press('ArrowRight')
  await verify('员工')
  await panel.getByRole('button').first().press('Enter')
  assert.equal(await desk.locator('textarea').inputValue(), '保留这段输入')
  assert.equal(await page.evaluate(() => window.profileReads.length), before)
  await button('收起智询').click()
  await button('展开智询').click()
  assert.equal(await desk.locator('textarea').inputValue(), '保留这段输入')
  await button('传统看板').click()
  assert.equal(await bar.count(), 0)
  await button('传统看板').click()
  await button('返回首页').click()
  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  await desk.locator('.rg-person').first().click()
  await bar.waitFor()
  await verify('员工')
  await button('返回花名册').click()
  await desk.locator('.rg-person').first().waitFor()
  console.log('PASS 7 + 4 full-brightness no-op commands, category isolation, keyboard, themes, board, assistant and roster')
}
