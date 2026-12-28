import assert from 'node:assert/strict'
import { checkQuestionToggle } from './question-toggle-check.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Measure the scrollport inside the host, including its real ribbon and wrapping tabs.
export async function checkProfileHeight({ page, desk, capture, app }) {
  const card = desk.locator('.px-id')
  const main = desk.locator('main.hr-content')
  const audit = []
  if (process.env.HR_EVIDENCE) await mkdir(process.env.HR_EVIDENCE, { recursive: true })
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  async function inspect(name, scrolled = false) {
    await settle()
    const state = await card.evaluate(async (el, down) => {
      const m = el.closest('main')
      m.scrollTop = down ? m.scrollHeight : 0
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const tab = m.querySelector('.hw-top').getBoundingClientRect()
      const view = m.getBoundingClientRect()
      const style = getComputedStyle(m)
      const outer = el.getBoundingClientRect()
      const width = m.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const last = el.querySelector('dl > div:last-child')
      el.scrollTop = 0
      const free = outer.bottom - last.getBoundingClientRect().bottom
      el.scrollTop = el.scrollHeight
      const visible = last.getBoundingClientRect().bottom <= outer.bottom + 1
      el.scrollTop = 0
      return { width, top: outer.top - tab.bottom, height: outer.height, scroll: m.scrollTop, range: m.scrollHeight - m.clientHeight,
        bottom: view.top + m.clientHeight - parseFloat(style.paddingBottom) - outer.bottom,
        overflow: m.scrollWidth - m.clientWidth, fields: el.querySelectorAll('dd').length,
        free, visible, internal: el.scrollHeight - el.clientHeight }
    }, scrolled)
    audit.push({ name, ...state })
    if (process.env.HR_EVIDENCE) await writeFile(join(process.env.HR_EVIDENCE, '资料卡边界.json'), JSON.stringify(audit, null, 2))
    assert.ok(state.fields >= 12 && state.visible && state.overflow <= 2, name + JSON.stringify(state))
    if (state.width > 780) {
      assert.ok(Math.abs(state.bottom) <= 2 && state.top >= -1 && state.top <= 10, name + JSON.stringify(state))
      assert.ok(state.free < 65, 'fields should use the available height')
    } else if (!scrolled) {
      assert.ok(state.height < 350 && state.top >= -1, name + JSON.stringify(state))
    }
    return state
  }
  async function open(name) {
    await desk.locator('.pr-dimensions').getByRole('button', { name, exact: true }).click()
    await card.waitFor()
    if (name !== '概览') {
      const layer = desk.locator('.ly[data-dimension="' + name + '"]')
      await layer.locator('.ly-reading').waitFor()
      await layer.locator('.ly-section .wk-region').first().waitFor()
      await layer.getByText('正在读取全面明细').waitFor({ state: 'hidden' })
    }
    await inspect(name)
    const end = await inspect(name + '滚动', true)
    await main.evaluate(m => { m.scrollTop = 0 })
    return end
  }
  const resize = async (width, height) => {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size), [width, height])
    await page.waitForFunction(([w,h]) => Math.abs(innerWidth-w)<4 && Math.abs(innerHeight-h)<4, [width,height], { timeout: 5000 })
    await settle()
  }
  const tab28 = async name => {
    await desk.locator('.pr-dimensions').getByRole('button', {name,exact:true}).click()
    const panel = desk.locator('.ly[data-dimension="'+name+'"]')
    await panel.locator('.ly-reading').waitFor()
    return panel
  }
  async function checkSignalRows(root, label) {
    const result=await root.locator('.rd-tags,.sc-facets').evaluateAll(list=>list.map(node=>{
      const rows=[...node.querySelectorAll('.sig-group')]
      const buttons=[...node.querySelectorAll('button[data-meaning]')]
      const kinds=new Set(buttons.map(b=>['预警','关注'].includes(b.dataset.meaning)?'关注':'特点'))
      return {
        count:kinds.size,
        valid:rows.length===kinds.size && rows.every((row,i)=>{
          const group=row.getAttribute('aria-label')
          const chips=[...row.querySelectorAll('button')]
          return chips.length>0 && chips.every(b=>group===(['预警','关注'].includes(b.dataset.meaning)?'关注':'特点'))
            && (i===0 || row.getBoundingClientRect().top>=rows[i-1].getBoundingClientRect().bottom)
        }) && node.scrollWidth<=node.clientWidth+2,
      }
    }))
    assert.ok(result.length>0 && result.every(r=>r.valid),label+' 特点和关注必须分行且不留空行')
    assert.ok(result.some(r=>r.count===2),label+' 缺少两类标签')
  }
  async function checkEmployeeTraits(){
    const home=desk.locator('.ix-leader')
    const header=await home.locator('.rd-profile .sig-items button').allTextContents()
    for(const tag of ['风险意识强','加班逐月增加','连续高负荷','兼岗时间冲突'])assert.ok(header.includes(tag),tag)
    assert.ok(header.length<=6)
    const ability=home.locator('.rd-dim').filter({has:page.locator('.review360')})
    const labels=await ability.locator('.sig-items button').allTextContents()
    for(const text of ['风险意识强','有担当精神','判断准确','善查遗漏','沟通协作有分歧'])assert.ok(labels.includes(text),text)
    await ability.evaluate(el=>el.scrollIntoView({block:'start'}))
    await settle()
    await capture('员工特点与关注')
    await ability.getByRole('button',{name:'有担当精神，达标，查看依据',exact:true}).click()
    const dialog=desk.locator('dialog.signal-dialog[open]')
    await dialog.locator('dd').first().waitFor()
    assert.match(await dialog.innerText(),/主动担当 90\.2 分。上级 92 分、同级 89 分、下级 90 分/)
    await capture('担当精神依据')
    await dialog.getByRole('button',{name:'关闭标签依据'}).click()
    return labels
  }
  async function checkInsightLauncher(label) {
    const button = name => desk.getByRole('button', { name, exact: true })
    const opener = button('展开智询')
    const panel = desk.locator('.ix-chat')
    const collapsed = async () => {
      assert.equal(await desk.locator('.hr-rail:visible').count(), 0)
      assert.equal(await opener.count(), 1, label + '和维度共用唯一智询入口')
      assert.equal(await desk.getByText('展开对话', { exact: true }).count(), 0)
      assert.equal(await opener.innerText(), '智询')
      assert.ok(await opener.evaluate(async el => {
        const logo = el.querySelector('img')
        await logo?.decode()
        return el === el.closest('.hw-top')?.firstElementChild && logo?.naturalWidth > 0 &&
          logo.src.startsWith('data:image/png') &&
          el.getBoundingClientRect().right <= el.closest('.hw-top').querySelector('.hw-org').getBoundingClientRect().left
      }), label + '入口应在对象选择器左侧并使用智询标识')
    }
    await collapsed()
    await checkSignalRows(desk.locator('.ix-leader'),label)
    await capture(label+'左侧智询')
    await opener.click()
    await panel.getByLabel('输入画像问题').waitFor()
    await settle()
    assert.equal(await desk.locator('.hr-rail:visible').count(), 1)
    assert.equal(await opener.count(), 0)
    assert.ok(await panel.getByLabel('输入画像问题').evaluate(el => el === document.activeElement || el.contains(document.activeElement)))
    await capture(label+'对话展开')
    await button('汇报模式').click()
    assert.equal(await panel.count(), 0)
    assert.equal(await opener.count(), 0)
    await button('退出汇报').click()
    await panel.waitFor()
    await button('收起洞察对话').click()
    await collapsed()
    await button('汇报模式').click()
    assert.equal(await opener.count(), 0)
    await button('退出汇报').click()
    await collapsed()
    console.log('PASS', label, 'shared left launcher, focus, collapse and report restore')
  }
  const checkBoard = async screen => {
    const toggle = desk.getByRole('button',{name:'传统看板',exact:true})
    await toggle.click()
    await desk.locator('.bd[data-screen="'+screen+'"]').waitFor()
    assert.equal(await desk.locator('.ly[data-dimension]').count(),0)
    await toggle.click()
    await desk.locator('.ix-leader .rd-lead').waitFor()
  }
  await page.getByRole('button',{name:'组织画像',exact:true}).click()
  await desk.locator('.ix-leader .rd-lead').waitFor()
  await checkInsightLauncher('组织洞察')
  await checkQuestionToggle(desk,true,capture)
  const structure28=await tab28('组织结构')
  await structure28.locator('.ly-explanation summary').first().click()
  await structure28.getByText(/35 人/).first().waitFor()
  assert.doesNotMatch(await structure28.locator('.ly-reading').innerText(),/过半在飞创|技术支援/)
  await capture('组织结构研判')
  await checkBoard('group')
  const checkTravelOrder = async (dimension, first, travel) => {
    const panel = await tab28(dimension)
    await panel.getByText('正在读取全面明细').waitFor({state:'hidden'})
    const map = panel.locator('.hr-travel')
    await map.waitFor()
    assert.equal(await map.count(), 1)
    const boards = panel.locator('.tp-original')
    assert.equal(await boards.first().getAttribute('data-jump'), 'panel-' + first)
    assert.equal(await map.evaluate(el => el.closest('.tp-original')?.dataset.jump), 'panel-' + travel,
      '目的地地图只能补充原差旅图组')
    const region = panel.locator('[data-jump="panel-' + travel + '"]')
    const charts = region.locator('.wk-tile')
    assert.ok(await charts.count() > 0, '保留差旅原图表')
    assert.ok(await region.evaluate(el => {
      const map = el.querySelector('.hr-travel')
      return [...el.querySelectorAll('.wk-tile, .tp-insight')].every(chart =>
        !!(chart.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING))
    }), '差旅原图表和解读之后才显示目的地地图')
    await capture(dimension+'原始图组顺序')
    return map
  }
  const travel28=await checkTravelOrder('工时投入','工时与作息','出差与休假')
  await travel28.locator('.travel-dot').first().waitFor()
  assert.match(await travel28.locator('header').innerText(),/287 人次/)
  assert.equal(await travel28.locator('.travel-dot').count(),await travel28.locator('.travel-list button').count())
  const cityButton=travel28.locator('.travel-list button').filter({hasText:'上海'})
  await cityButton.click()
  assert.match(await travel28.locator('.travel-details').innerText(),/上海.*48 人次/)
  await travel28.scrollIntoViewIfNeeded()
  await capture('出差地图')
  await travel28.locator('.travel-dot[aria-label^="郑州"]').click()
  assert.match(await travel28.locator('.travel-details').innerText(),/郑州.*51 人次/)
  await travel28.getByRole('button',{name:'1—11 月',exact:true}).click()
  assert.doesNotMatch(await travel28.locator('header').innerText(),/\b287 人次/)
  await checkBoard('group')
  await desk.getByRole('button',{name:'返回首页',exact:true}).click()
  await page.getByRole('button', { name: '员工画像', exact: true }).click()
  await desk.getByLabel('搜索员工').fill('高帆')
  await desk.locator('.rg-person').filter({ hasText: '高帆' }).first().click()
  await desk.locator('.ix-leader .rd-lead').waitFor()
  if (app) await resize(1450, 960)
  await checkInsightLauncher('员工洞察')
  const traits=await checkEmployeeTraits()
  const gaofan=await tab28('能力素质')
  await checkSignalRows(gaofan,'能力素质')
  const shown=await gaofan.locator('.ly-reading .sig-items button').allTextContents()
  assert.ok(traits.every(label=>shown.includes(label)))
  await capture('能力素质标签')
  console.log('PASS 360 feedback traits, evidence and grouped labels')
  const radar28=gaofan.locator('.review360')
  await radar28.locator('q').waitFor()
  assert.equal(await radar28.locator('svg').count(),3)
  assert.equal(await radar28.locator('button').count(),0)
  assert.match(await radar28.locator('q').innerText(),/撤单测试/)
  assert.equal(await radar28.locator('.rv-opinion small').filter({hasText:'意见归纳'}).count(),2)
  await radar28.scrollIntoViewIfNeeded()
  await capture('三组评价')
  await checkQuestionToggle(desk,false,capture)
  await checkBoard('employee')
  const myMap=await checkTravelOrder('工作投入','工时与打卡','差旅与休假')
  await myMap.getByRole('button',{name:'1—11 月',exact:true}).click()
  await myMap.locator('.travel-dot').first().waitFor()
  await myMap.scrollIntoViewIfNeeded()
  await capture('个人出差地图')
  await checkBoard('employee')
  console.log('PASS group and employee board reset, grouped reviews and city destinations')
  const first = await open('基本信息')
  await capture('员工基本信息满高')
  assert.ok(first.width > 780 && first.range > 0 && first.scroll > 0, JSON.stringify(first))
  await desk.getByRole('button', { name: '展开智询', exact: true }).click()
  await desk.locator('.hr-rail:visible').waitFor()
  await inspect('打开对话')
  await desk.getByRole('button', { name: '收起智询', exact: true }).click()
  await inspect('关闭对话')
  for (const name of ['关键历练', '能力素质', '成就信息', '工作投入']) await open(name)
  await card.getByRole('button', { name: '查看完整基本信息' }).click()
  await desk.locator('.ly[data-dimension="基本信息"]').waitFor()
  if (app) {
    await page.evaluate(() => document.body.toggleAttribute('data-ds-dark-theme', true))
    await page.locator('.zx-hr[data-dark="true"]').waitFor()
    await resize(1240, 680)
    assert.ok((await inspect('短窗深色')).internal > 0)
    await capture('短窗深色')
    await resize(940, 820)
    await inspect('页签折行')
    await resize(760, 820)
    assert.ok((await inspect('窄窗摘要')).width <= 780)
    await capture('窄窗摘要')
    await page.evaluate(() => document.body.toggleAttribute('data-ds-dark-theme', false))
    await resize(1420, 900)
    await inspect('恢复宽窗')
  }
  await desk.getByRole('button', { name: '返回花名册', exact: true }).click()
  await desk.locator('.rg-person').first().waitFor()
  await page.getByRole('button', { name: '工作台首页', exact: true }).click()
  await page.locator('.hp-link').first().waitFor()
  assert.equal(await page.locator('.hp-link').count(),7)
  console.log('PASS employee card bounds', audit.length)
}
