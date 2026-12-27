import assert from 'node:assert/strict'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'

export const question = '模拟在册10人，其中在岗8人、出差2人。按人员状态统计人数占比，并给出一条简短建议。'

// Never use the file reader as a source for the live model.
export async function syntheticScope(scope) {
  assert.deepEqual(scope, {path:[], tags:[]})
  return {edition:'simulation',version:'V1.3-20261219',date:'2026-12-19',path:[],tags:[],
    count:10,org:[{},{},{},{}],status:{在岗:8,出差:2}}
}

export async function checkLive({page, desk, out, trace, live}) {
  page.setDefaultTimeout(40000)
  await page.getByRole('button',{name:'组织画像',exact:true}).click()
  await desk.locator('nav.hw-tabs').getByText('概览',{exact:true}).click()
  await desk.getByRole('button',{name:'展开智询',exact:true}).click()
  const rail = desk.locator('.hr-rail:visible')
  const input = rail.getByLabel('输入画像问题')
  const turns = rail.locator('[data-scoped-turn]')
  const ask = async () => {
    await input.click()
    await input.pressSequentially(question)
    await input.press('Enter')
  }
  await rail.getByLabel('选择画像模型').waitFor()
  await rail.evaluate(el=>{
    let previous=''
    const start=performance.now()
    const state=window.turnStats={updates:0,running:false,thinking:false}
    const observer=new MutationObserver(()=>{
      const turn=el.querySelector('[data-scoped-turn]')
      if(!turn)return
      if(turn.querySelector('[data-process-activity=thinking]'))state.thinking=true
      if(turn.querySelector('[data-chat-running]'))state.running=true
      const reply=turn.querySelector('[data-streaming=true]')?.cloneNode(true)
      if(!reply)return
      reply.querySelectorAll('[data-variant=think], [data-message-bubble]').forEach(n=>n.remove())
      const text=reply.textContent.trim()
      if (text && text!==previous) {
        previous=text
        state.updates++
        state.firstMs??=Math.round(performance.now()-start)
      }
    })
    observer.observe(el,{childList:true,subtree:true,characterData:true})
    window.finishTurn=()=>{observer.disconnect();return {...state,elapsedMs:Math.round(performance.now()-start)}}
  })
  await ask()
  await rail.getByLabel('停止生成').waitFor()
  await rail.getByLabel('停止生成').waitFor({state:'hidden',timeout:155000})
  const stats = await page.evaluate(()=>window.finishTurn())
  const events = Object.fromEntries([...new Set(trace.map(f=>f.kind))].map(k=>[k,trace.filter(f=>f.kind===k).length]))
  console.log('events',events,'error',trace.find(f=>f.error)?.error)
  const answer = await turns.last().innerText()
  stats.percent=/80%/.test(answer)&&/20%/.test(answer)
  assert.ok(stats.percent && stats.running && stats.thinking && stats.updates>1, JSON.stringify(stats))
  const process=turns.last().locator('[data-turn-process]')
  assert.equal(await process.getAttribute('aria-expanded'),'false')
  stats.process=await process.innerText()
  assert.doesNotMatch(stats.process,/duration\./)
  await process.click()
  const step=turns.last().locator('[data-process-activity=thinking]')
  stats.step=await step.innerText()
  assert.equal(stats.step,'已完成分析')
  await step.click()
  const toggle=turns.last().locator('[data-variant=think] [role=button]')
  await toggle.click()
  const detail=turns.last().locator('[data-markdown-variant=compact]')
  await detail.waitFor()
  stats.open=(await detail.innerText()).length>0
  assert.ok(stats.open && events.thinking > 1)
  assert.doesNotMatch(answer,/number\.|duration\./)
  await rail.screenshot({path:join(out,'hr.png')})
  await toggle.click()
  const samples=trace.find(f=>f.kind==='attempts').attempts
  assert.equal(samples.length,live.routes.length)
  await turns.last().locator('[aria-haspopup=dialog]').click()
  const panel=page.getByRole('dialog').filter({has:page.locator('[data-turn-usage-details]')})
  const summary=await panel.innerText()
  assert.match(summary,/mimo-v2.6-flash/i)
  stats.total=samples.reduce((total,a)=>total+a.usage.totalTokens,0)
  assert.ok(summary.replaceAll(',','').includes(String(stats.total)))
  await panel.screenshot({path:join(out,'hr-usage.png')})
  await page.keyboard.press('Escape')
  await ask()
  await turns.last().locator('[data-process-activity=thinking]').waitFor()
  await rail.getByLabel('停止生成').click()
  await turns.last().locator('[data-turn-process]').getByText('已停止',{exact:true}).waitFor()
  stats.stopped=true
  await rail.getByLabel('新建对话').click()
  assert.equal(await turns.count(),0)
  await writeFile(join(out,'hr.json'),JSON.stringify({stats,events,samples},null,2))
  console.log('PASS scoped live turn',stats)
}
