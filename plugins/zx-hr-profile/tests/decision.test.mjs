import { assertHoursBasis } from '../src/decision.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readGuide } from '../src/bridge.mjs'
import { guideIds, usesExamples } from '../src/methods.ts'
import { chooseExamples, checkAction, monthComparison } from '../src/decision.ts'

test('每个维度按用户角色选取案例，不展示另一个角色的处置', async () => {
  for (const id of guideIds.filter(usesExamples)) {
    const raw = await readGuide(id)
    for (const [mode, own, other] of [['leader-brief','用人','发展'],['hr-full','发展','用人']]) {
      const text = chooseExamples(raw,mode)
      assert.equal(text.split('**'+own+'**').length,4)
      assert.ok(!text.includes('**'+other+'**'))
      assert.ok(!text.includes('**核实**'))
    }
    assert.equal(chooseExamples(raw,undefined),raw)
  }
})
test('不能把核实或面试题当成安排，也不能互换培养和分工',()=>{
  for(const mode of ['hr-full','leader-brief']){
    for(const v of ['建议下次开始时，建议由本人负责准备。','建议先查版本记录。','可以考虑询问：你会先查什么？','建议抽取一份底稿核实。'])
      assert.throws(()=>checkAction('person',mode,v),/format/)
  }
  const decision='建议让本人起草异常清单，由负责人把关处置意见。'
  const growth='建议在下次复盘练习解释异常，从复述现象到能独立比较原因。'
  checkAction('person','leader-full',decision)
  checkAction('person','hr-full',growth)
  assert.throws(()=>checkAction('person','leader-full',growth),/format/)
  assert.throws(()=>checkAction('person','hr-full',decision),/format/)
  checkAction('org','leader-brief','建议暂不增员，若日均持续上升再调班。')
  checkAction('person',undefined,'建议核对记录。')
})
test('用最近相邻完整月顺序分解，覆盖人数、天数、日均分别计算',()=>{
  const m=(月份,记录人数,人均工作日,人均有效小时)=>({月份,记录人数,人均工作日,人均有效小时})
  const a=m('2025-12',10,20,160),b=m('2026-01',12,22,198)
  const out=monthComparison([a,b])
  assert.equal(out.总小时变化约,776)
  assert.equal(out.人数影响约小时,320)
  assert.equal(out.工作日影响约小时,192)
  assert.equal(out.日均影响约小时,264)
  assert.equal(out.日均变化约分钟,60)
  for(const bad of [[],[a],[a,a],[a,m('2026-02',10,20,160)],[a,m('2026-01',0,20,160)],[a,m('2026-01',10,0,0)]])
    assert.equal(monthComparison(bad),undefined)
  assert.equal(monthComparison([a,m('2026-01',10,20,160)]).工作日占变化约百分比,undefined)
})

test('工时页六张标准卡直接进入固定技能，模型只看到当前角色和按月分解',async()=>{
  const {generate}=await import('../src/generation.ts')
  const {standard}=await import('../src/studio.ts')
  const target={provider:'dev',model:'local'}
  const revision='c'.repeat(32)
  const focus=standard('org',4).order
  const snapshot=async()=>({edition:'simulation',version:'V1.3-20261219',date:'2026-12-19',revision,
    org:[{},{},{},{}],count:10,path:[],tags:[],months:[
      {月份:'2026-10',记录人数:10,人均有效小时:160,人均工作日:20},
      {月份:'2026-11',记录人数:10,人均有效小时:176,人均工作日:22}]})
  for (const audience of ['hr-brief','leader-full']) {
    let calls=0
    const host={get(k){return k==='modelController'?{catalog:async()=>({groups:[{id:'dev',models:[{id:'local'}]}]})}:{
      resolveCallConfig:async()=>{},async *stream(o){
        calls++
        assert.match(o.system,/name: hr-org-hours/)
        assert.ok(o.system.includes(audience.startsWith('hr')?'**发展**':'**用人**'))
        const facts=JSON.parse(o.messages[0].content[0].text).证据.weekly.数据
        assert.equal(facts.按人数工作日和日均顺序分解估算.总小时变化约,160)
        yield {type:'text-delta',text:JSON.stringify({title:'工作日变多',analysis:'工作日从20天增至22天。\n日均未变，可能无需增援。',advice:'建议暂不调班，若积压持续增加再安排支援。',sources:['weekly']})}
        yield {type:'finish',reason:{kind:'stop'}}
      }}}}
    await generate(host,{...target,op:'generate',question:'生成工时投入画像',scope:{path:[],tags:[]},tab:4,focus,revision,audience},new AbortController().signal,snapshot)
    assert.equal(calls,1)
  }
})

test('组织总量不能当成人均或日均小时',async()=>{

  for(const line of ['两月人均有效小时合计差异4.71万小时左右。','每人有效工时约增加47100小时。','日均变化为 4.71 万小时','人均有效小时约4.71万。']){
    assert.throws(()=>assertHoursBasis(line,47100),/format/)
  }
  for(const line of ['人均有效小时从138.26升至168.82，总量约增加4.71万小时。','人均每天多约10分钟，组织总有效工时增加约47100小时。','组织工时合计增加4.71万小时，人均工作日增加3.34天。']){
    assertHoursBasis(line,47100)
  }
})

test('天数变化可解释总量，不能直接归因为日均增加',()=>{
  const rejected=['日均略升主要由工作日增加带来','工作日增加导致日均时长上升']
  for(const claim of rejected) assert.throws(()=>assertHoursBasis(claim,100),/format/)
  assertHoursBasis('月度总量变化主要来自工作日增加，日均有效时长相近。',100)
})
