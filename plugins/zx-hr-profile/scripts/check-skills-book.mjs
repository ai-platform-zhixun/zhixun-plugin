import assert from 'node:assert/strict'
import { join } from 'node:path'

// Capture only the scoped, fictional Feichuang department and a single skill table.
export async function checkSkillsBook({page,out}) {
  const click=name=>page.getByRole('button',{name,exact:true}).first().click()
  const directory=page.locator('.v2-directory:visible')
  const rows=directory.locator('tbody tr')
  const choose=name=>directory.locator('.rb-nav').getByRole('button',{name,exact:true}).click()
  const save=async (name,area)=>{
    if(out)await area.screenshot({path:join(out,name+'.png'),animations:'disabled'})
  }
  await choose('智能产品部')
  assert.deepEqual(await directory.locator('th').allTextContents(),['姓名','部门','岗位','职务','职级','专业方向','登记技能','集团新人'])
  assert.equal(await rows.count(),12)
  assert.equal(await rows.locator('.rb-default svg').count(),12)
  await save('飞创智能产品部花名册',directory)
  assert.equal(await rows.filter({hasText:'智能产品部'}).count(),12)
  await click('下一页')
  assert.equal(await rows.count(),10)
  await click('上一页')
  const {apply}=await import('../dist/index.js')
  let api
  apply({effect:f=>f(),get:()=>({fetch:{register:r=>{api=r;return ()=>{}}}})})
  const res=await api.fetch(new Request('http://localhost'+api.path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({path:[]})}))
  const ai=(await res.json()).directory.filter(m=>m.unit==='飞创公司'&&m.department==='智能产品部')
  const target=ai.findIndex(m=>m.specialty==='员工与组织画像开发')
  assert.ok(target>=0)
  for(let i=0;i<Math.floor(target/12);i++)await click('下一页')
  await rows.nth(target%12).locator('button').first().click()
  const desk=page.locator('.v2-shell:visible')
  const dimension=async label=>desk.locator('.pr-dimensions button').filter({hasText:label}).click()
  await dimension('关键历练')
  const rotation=desk.locator('table[aria-label="轮岗经历"]').first()
  const openEvidence=async table=>{
    const disclosure=table.locator('xpath=ancestor::details[1]')
    await disclosure.waitFor({state:'attached'})
    if(await disclosure.getAttribute('open')===null)
      await disclosure.locator('summary').first().click()
    await table.waitFor()
  }
  await openEvidence(rotation)
  assert.match(await rotation.innerText(),/数据产品部[\s\S]+数据分析岗[\s\S]+SQL[\s\S]+(?:人工智能应用工程师|智能应用岗)/)
  await save('员工轮岗经历',rotation.locator('xpath=ancestor::section[1]'))
  await dimension('能力素质')
  const provenance=desk.locator('table[aria-label="技能来源"]').first()
  await openEvidence(provenance)
  const content=await provenance.innerText()
  for(const stage of ['入职前','轮岗前','现岗','SQL','TypeScript'])assert.ok(content.includes(stage),stage)
  await save('轮岗员工技能来源',provenance.locator('xpath=ancestor::section[1]'))
  await desk.locator('.hr-back:visible').first().click()
  await directory.waitFor()
  console.log('PASS department navigation, pagination, appointment and skill provenance')
}
