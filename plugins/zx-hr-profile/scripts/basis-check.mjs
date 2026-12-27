import assert from 'node:assert/strict'
import {exampleReading,examples} from '../src/executive-reading.ts'
import {assessment,plain,period,work} from '../src/reading-basis.ts'

export async function checkBasis({desk,page,capture,app}){
  page.setDefaultTimeout(25000)
  const click=name=>desk.getByRole('button',{name,exact:true}).click()
  const select=async re=>{
    await click('选择组织')
    await desk.locator('.wk-pop').getByRole('button',{name:re}).click()
    await desk.locator('.rd-lead').waitFor()
  }
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,900))
  let dimensions=0,points=0
  const check=async id=>{
    const r=exampleReading(id)
    const hero=desk.locator('.ix-leader[data-example="'+id+'"]')
    await hero.waitFor()
    assert.doesNotMatch(await hero.innerText(),/演示|样稿|拟真|2026-12-19|undefined|NaN/)
    if(id.startsWith('staff-')){
      assert.equal(await hero.locator('.rd-photo :is(svg,img)').count(),1)
      if(id==='staff-zhang')assert.match(await hero.innerText(),/2026.11 入职/)
    }
    const top=await hero.locator('.rd-top .rd-tags').innerText()
    for(const [j,point] of r.lead.entries()){
      assert.ok(top.includes(point.tag),r.name+' / '+point.tag)
      await hero.locator('.rd-lead li button').nth(j).click()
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
      if(id.startsWith('staff-'))await desk.locator('.px-id .bd-face').waitFor()
      const proof=screen.locator('.ly-proof')
      if(i>0)await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
      await proof.waitFor()
      const text=await screen.locator('.canvas-reading').innerText()
      assert.ok(text.includes(plain(d.summary)),r.name+d.name)
      assert.ok(text.includes(period)&&text.includes(assessment(id,i).source))
      assert.doesNotMatch(text,/演示|样稿|拟真|2026-12-19|undefined|NaN/)
      assert.doesNotMatch(await screen.innerText(),/\b(null|undefined|NaN)\b/,r.name+' '+d.name)
      assert.ok(await screen.evaluate(node=>node.scrollWidth<=node.clientWidth+2),'layout '+id+d.name)
      if(i===r.dimensions.length-1)assert.ok(text.includes(work(id).at(-1).rate.toFixed(1)+'%'))
      await screen.locator('.ly-actions').getByText('查看依据',{exact:true}).click()
      await proof.waitFor({state:'hidden'})
      if(id==='staff-gao'&&[0,4].includes(i)||id==='dept'&&[1,3].includes(i)||id==='group'&&i===2)await capture(r.name+d.name)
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
  assert.equal(points,32)
  console.log('PASS',dimensions,'dimension routes,',points,'judgments and evidence')
}
