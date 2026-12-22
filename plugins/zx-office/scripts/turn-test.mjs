import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import {join} from 'node:path'
const JSZip = requireKw('jszip')

const human = '（人工补充：收货联系人为林经理。）'
const request = '请在文末续写约 500 字的《交付验收细则》，保留前三段不变，末句写“本次验收记录归档完毕。”'
async function xml(file) {
  return (await JSZip.loadAsync(await readFile(file))).file('word/document.xml').async('string')
}

// Replay the previous synthetic DOCX's eight paragraphs through write_document.
// The native editor creates new revisions and a new turn, never backfills an ID.
async function replay(frame,out) {
  const s=await xml(join(out,'人机同写-保留修订.docx'))
  const paragraphs=[...s.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].slice(3).map(([p])=>p.replace(/<[^>]*>/g,''))
  assert.equal(paragraphs.length,8)
  assert.equal(paragraphs.join('').match(/\p{Script=Han}/gu).length,506)
  await frame.locator('html').evaluate((_,parts)=>{
    const listeners = new Set()
    let round=0, revised=false
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStreamCancel(){},
      async aiStream({requestId,tools,messages}){
        const send=chunk=>listeners.forEach(fn=>fn({requestId,...chunk}))
        if(tools.length){
          if(messages.at(-1).role==='tool' && round===1 && !revised){
            revised=true
            send({type:'tool-call',toolCall:{name:'replace_blocks',id:crypto.randomUUID(),
              input:{startBlockIndex:4,endBlockIndex:9,html:parts.slice(1,7).map(t=>'<p>'+t+'</p>').join('')}}})
          }else if(messages.at(-1).role==='tool'){
            send({type:'delta',text:['已在合同末尾补充交付验收细则，原有三段保持不变。','已追加复核要求。','已修改交付地点。','已润色交付地点。'][round-1]})
          }else{
            round++
            if(round===4)send({type:'tool-call',toolCall:{name:'replace_blocks',id:crypto.randomUUID(),
              input:{startBlockIndex:1,endBlockIndex:1,html:'<p>交付地点：杭州</p>'}}})
            else if(round===3)send({type:'tool-call',toolCall:{name:'apply_ops',id:crypto.randomUUID(),
              input:{ops:[{op:'findReplace',find:'上海',replace:'苏州',matchCase:true,target:{blockIndexes:[1]}}]}}})
            else send({type:'tool-call',toolCall:{name:'write_document',id:crypto.randomUUID(),
              input:{plan:round===1?'交付验收细则':'复核要求',afterBlockIndex:round===1?2:10}}})
          }
        }else{
          const rows=round===1?parts.map((p,i)=>i>0&&i<7?'过程草稿'+i:p):['双方另行复核。']
          send({type:'delta',text:rows.map(t=>'<p>'+t+'</p>').join('')})
        }
        send({type:'done'})
      },
    })
  },paragraphs)
}

export async function verifyTurn({app,page,frame,editor,composer,click,recent,out,file,live}) {
  if(!live)await replay(frame,out)
  const label='pane-'+(app?'':'desktop-')+(live?'live':'replay')
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')!=='true')await track.click()
  await editor.focus()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('End')
  await page.keyboard.insertText(human)
  const count=()=>editor.evaluate(el=>Array.from(el.querySelectorAll('.doc-ins'),n=>n.dataset.insAuthor))
  const marks=async()=>console.log('Pending authors',await count())
  await marks()
  assert.ok((await count()).includes('人工编辑'))
  const pane=frame.locator('.review-pane')
  const turn=pane.locator('.zx-turn-group')
  const manual=pane.locator('.review-row').filter({hasText:'人工编辑'})
  const ribbon=async name=>frame.locator('button.rb-big').filter({hasText:new RegExp('^'+name+'$')}).first().click()
  const openPane=async()=>{
    if(await pane.isVisible())return
    if(!await frame.locator('button.rb-big:visible').filter({hasText:'审阅窗格'}).count())
      await frame.getByText('审阅',{exact:true}).first().click()
    await ribbon('审阅窗格')
    await pane.waitFor()
  }
  assert.equal(await frame.locator('.zx-review-margin,.ai-dock .ai-revision-bar,.review-pane').count(),0)
  await openPane()
  await manual.waitFor()
  assert.match(await manual.innerText(),/收货联系人/)
  const expectTotal=async n=>pane.locator('.review-pane-count').filter({hasText:new RegExp('^'+n+'$')}).waitFor()
  const undo=async()=>{
    await editor.focus()
    await page.keyboard.press('Control+z')
  }
  const first=turn.first()
  const submit=async (message,n)=>{
    // Reviewing a change selects its text. These four instructions all target the document.
    const clear=frame.locator('.ai-scope-clear')
    if(await clear.isVisible())await clear.click()
    await clear.waitFor({state:'hidden'})
    const expected=(await turn.count())+1
    await composer.fill(message)
    await composer.press('Enter')
    await frame.locator('.ai-msg-user').nth(n-1).waitFor()
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:240000})
    try{
      await turn.nth(expected-1).waitFor({timeout:12000})
    }catch(error){
      console.log('Review turn missing',expected,(await frame.locator('.ai-dock').innerText()).slice(-330))
      throw error
    }
    await marks()
    assert.equal(await turn.count(),expected)
  }
  const capture=async(name)=>{
    await page.waitForTimeout(450)
    const png=app?await app.evaluate(async({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0]
      await win.webContents.capturePage()
      return (await win.webContents.capturePage()).resize({width:1250}).toPNG().toString('base64')
    }):(await page.locator('.zx-office').screenshot({scale:'css'})).toString('base64')
    await writeFile(join(out,'turn-'+label+'-'+name+'.png'),Buffer.from(png,'base64'))
  }
  const save=async()=>{
    await click('保存')
    await page.locator('.zx-status [role=status]').filter({hasText:'已保存'}).waitFor()
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    return xml(file)
  }
  await submit(live?request+' 请调用 write_document 在第 3 段后追加，afterBlockIndex 为 2。新增部分只写验收细则，禁止重抄合同原文、付款期限、地址、联系人和签约编号。':request,1)
  console.log(await first.innerText())
  const inserted=(await count()).filter(a=>a==='智询').length
  const han=await editor.evaluate(el=>Array.from(el.querySelectorAll('.doc-ins[data-ins-author="智询"]'),n=>n.textContent).join('').match(/\p{Script=Han}/gu)?.length)
  console.log('Tracked insertions',inserted,'Han',han)
  if(!live){
    assert.match(await first.innerText(),/插入 8 处/)
    assert.equal(han,506)
    await expectTotal(9)
  }
  const checkBalloons=async()=>{
    const balloons=await frame.locator('.rev-bubble').evaluateAll(nodes=>nodes.map(n=>({
      kind:n.classList.contains('rev-bubble-fmt')?'format':n.classList.contains('rev-bubble-del')?'deletion':'unexpected',
      label:n.querySelector('.rev-bubble-label')?.textContent
    })))
    console.log('Native balloons',balloons)
    // Real model responses may include heading/paragraph formatting. Keep those native balloons.
    assert.ok(balloons.every(b=>b.kind==='format' && live))
    assert.equal(await frame.locator('.zx-review-margin').count(),0)
  }
  await checkBalloons()
  const before=await editor.innerText()
  assert.ok(before.includes(human)&&before.includes('验收'))
  assert.doesNotMatch(before,/过程草稿/)
  assert.equal(await first.locator('.zx-turn-note').count(),0)
  const checkPane=async()=>{
    const bounds=await pane.evaluate(el=>({
      width:el.offsetWidth,
      right:el.getBoundingClientRect().left>=document.querySelector('.editor-scroll').getBoundingClientRect().right-1,
      outside:el.getBoundingClientRect().right>innerWidth+1,
      overflow:el.scrollWidth>el.clientWidth+1
    }))
    assert.ok(bounds.right&&!bounds.overflow&&!bounds.outside,JSON.stringify(bounds))
    console.log('Native pane',bounds)
  }
  await checkPane()
  await manual.waitFor()
  assert.equal(await turn.count(),1)
  assert.match(await first.innerText(),/智询/)
  assert.equal(await pane.locator('.review-pane-author').count(),2)
  assert.equal(await first.locator('.review-row').count(),0)
  if(process.argv.includes('--review-focus')){
    const probe=async (name,expected)=>{
      const result=await editor.evaluate(async(el,expected)=>{
        for(let attempt=0;attempt<50;attempt++){
          const active=CSS.highlights?.get('zx-review')?.values().next().value
          if(active?.toString()===expected && active.getBoundingClientRect().height>0)break
          await new Promise(resolve=>setTimeout(resolve,50))
        }
        const sel=window.getSelection()
        const range=CSS.highlights?.get('zx-review')?.values().next().value
        const rect=range?.getBoundingClientRect()
        const box=el.closest('.editor-scroll').getBoundingClientRect()
        return {selected:sel?.toString()??'',highlight:range?.toString()??'',focused:document.activeElement?.className,
          visible:!!rect && rect.width>0 && rect.bottom>box.top && rect.top<box.bottom}
      },expected)
      console.log('Focus',name,JSON.stringify(result))
      await capture('focus-'+name)
      return result.visible && result.highlight===expected
    }
    await manual.locator('.review-row-text').click()
    const person=await probe('human',human)
    await first.locator('.zx-turn-toggle').click()
    const heading=await probe('group','交付验收细则')
    const detail=first.locator('.review-row')
    await detail.last().locator('.review-row-text').click()
    const last=await probe('last','本次验收记录归档完毕。')
    assert.ok(person && heading && last,'Expected a visible highlight on each clicked revision')
    const scroll=frame.locator('.editor-scroll').first()
    const oldStyle=await scroll.evaluate(el=>{const css=el.style.cssText;el.style.maxHeight='194px';el.scrollTop=0;return css})
    try{
      await detail.first().locator('.review-row-text').click()
      await detail.last().locator('.review-row-text').click()
      assert.ok(await probe('scrolled','本次验收记录归档完毕。'))
      assert.ok(await scroll.evaluate(el=>el.scrollTop>0))
      await page.keyboard.press('Escape')
      assert.equal(await editor.evaluate(()=>CSS.highlights.has('zx-review')),false)
    }finally{await scroll.evaluate((el,css)=>{el.style.cssText=css;el.scrollTop=0},oldStyle)}
    await first.locator('.zx-turn-toggle').click()
    console.log('PASS body range matches reviewer, heading and last paragraph')
  }
  await capture('pending')
  const pendingXml=await save()
  await writeFile(join(out,'turn-'+label+'-mixed.docx'),await readFile(file))
  assert.doesNotMatch(pendingXml,/zxTurn/)
  assert.match(pendingXml,/w:author="智询"/)
  if(!live){
    const paragraphs=pendingXml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)
    const breaks=paragraphs.flatMap((p,i)=>/<w:rPr><w:ins [^>]*w:author="智询"[^>]*\/>/.test(p)?[i]:[])
    assert.deepEqual(breaks,[2,3,4,5,6,7,8,9],
      'Track the eight preceding breaks, never the permanent final paragraph mark')
  }
  await first.waitFor()
  assert.equal(await editor.innerText(),before)
  console.log('PASS saved pending revisions without private turn IDs')
  if(app && process.argv.includes('--show')){
    await first.locator('.zx-turn-toggle').click()
    await first.locator('.review-row').first().hover()
    await capture('demo')
    // Leave a saved, isolated copy for the viewer, never the reference DOCX.
    if(!live)await frame.locator('html').evaluate(()=>{
      window.desktop.aiStream=async()=>{throw Error('原案例回放仅供试用修订操作')}
      const input=document.querySelector('.ai-dock textarea')
      if(input){
        input.placeholder='案例回放 · 请在右侧审阅'
        input.disabled=true
      }
    })
    const closed=page.waitForEvent('close',{timeout:0})
    await app.evaluate(({BrowserWindow,dialog})=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setTitle('智询 · 人机同写 · 原生审阅窗格演示')
      win.on('close',event=>{
        const choice=dialog.showMessageBoxSync(win,{type:'question',buttons:['返回文档','关闭演示'],
          defaultId:0,cancelId:0,message:'关闭修订演示？',detail:'未保存的演示修改会丢失。需要保留时请返回文档保存。'})
        if(choice!==1)event.preventDefault()
      })
      win.show()
    })
    console.log('Demo ready',file)
    await closed
    return
  }
  await click('新建')
  await page.locator('.zx-current').filter({hasText:'未命名'}).waitFor()
  await click('文档首页')
  await recent.click()
  await editor.getByText(/KW-001/).first().waitFor()
  await openPane()
  await manual.waitFor()
  await first.waitFor()
  assert.equal(await turn.count(),1)
  if(await track.getAttribute('aria-pressed')!=='true')await track.click()
  await pane.locator('.comments-pane-close').click()
  await pane.waitFor({state:'detached'})
  if(!await frame.locator('button.rb-big:visible').filter({hasText:'审阅窗格'}).count())
      await frame.getByText('审阅',{exact:true}).first().click()
  await ribbon('显示标记')
  await frame.getByText('在批注框中显示修订',{exact:true}).click()
  await frame.locator('.app[data-balloons="revisions"]').waitFor()
  await checkBalloons()
  await capture('body')
  await openPane()
  await first.waitFor()
  console.log('PASS native balloon mode, pure insertions stay inline, local turn restored')
  const toggle=first.locator('.zx-turn-toggle')
  await toggle.click()
  const rows=first.locator('.review-row')
  await rows.first().waitFor()
  if(!live)assert.equal(await rows.count(),8)
  await rows.first().locator('.review-row-text').click()
  await rows.first().hover()
  await capture('expanded')
  if(!live){
    // Refuse just the heading. A later group decision must only resolve the other seven.
    await rows.first().locator('.review-row-act').last().click()
    await expectTotal(8)
    assert.equal(await rows.count(),7)
    assert.ok(!(await editor.innerText()).includes('交付验收细则'))
    assert.ok((await editor.innerText()).includes(human))
    await first.getByText('接受本轮').click()
    await expectTotal(1)
    assert.deepEqual(await count(),['人工编辑'])
    assert.ok(!(await editor.innerText()).includes('交付验收细则'))
    assert.ok((await editor.innerText()).includes('归档完毕'))
    await undo()
    await expectTotal(8)
    await undo()
    await expectTotal(9)
    assert.equal(await editor.innerText(),before)
    console.log('PASS refused heading, accepted remaining seven, two independent undos')
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click()
    await rows.first().hover()
    await rows.first().locator('.review-row-act').first().click()
    await expectTotal(8)
    await first.getByText('拒绝本轮').click()
    await expectTotal(1)
    assert.ok((await editor.innerText()).includes('交付验收细则'))
    assert.ok(!(await editor.innerText()).includes('归档完毕'))
    await undo()
    await expectTotal(8)
    await undo()
    await expectTotal(9)
    assert.equal(await editor.innerText(),before)
    console.log('PASS accepted heading then refused the other seven')
  }
  if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click()
  if(!live){
    await submit('请在最后一段后另加一句“双方另行复核。”',2)
    await page.emulateMedia({colorScheme:'dark'})
    if(app)await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1100,810))
    await page.waitForTimeout(750)
    await checkPane()
    await capture('dark')
    await turn.filter({hasText:/苏州|上海|另行复核/}).last().getByText('拒绝本轮').click()
    await editor.getByText('双方另行复核。').waitFor({state:'detached'})
    assert.equal(await editor.innerText(),before)
    assert.equal(await turn.count(),1)
    console.log('PASS second turn rejected, first and human remain')
    await submit('请把交付地点从上海改为苏州。',3)
    assert.match(await turn.filter({hasText:/苏州|上海/}).innerText(),/上海 → 苏州/)
    await frame.locator('.rev-bubble-del').first().waitFor()
    await capture('replacement')
    assert.equal(await frame.locator('.rev-bubble-del').count(),1)
    if(process.argv.includes('--review-focus')){
      const change=turn.filter({hasText:'苏州'})
      await change.locator('.zx-turn-toggle').click()
      await change.locator('.review-row.review-del .review-row-text').click()
      await frame.locator('.rev-bubble-del.zx-review-bubble').first().waitFor()
      await frame.locator('.doc-del-marker.zx-review-marker').first().waitFor()
      await capture('focus-delete')
      const balloon=frame.locator('.rev-bubble-del').first()
      const accept=balloon.getByRole('button',{name:'接受替换'})
      const reject=balloon.getByRole('button',{name:'拒绝替换'})
      console.log('Balloon',await balloon.innerText())
      await accept.waitFor({timeout:4000})
      const height=(await balloon.boundingBox()).height
      await page.keyboard.press('Escape')
      await page.mouse.move(10,10)
      await balloon.locator('.rev-bubble-when').waitFor()
      assert.equal(await accept.isVisible(),false)
      await balloon.hover()
      await reject.waitFor()
      assert.equal((await balloon.boundingBox()).height,height)
      assert.match(await balloon.innerText(),/上海.*→.*苏州/s)
      await capture('bubble-hover')
      await accept.click()
      await expectTotal(9)
      assert.equal(await editor.innerText(),before.replace('上海','苏州'))
      await undo()
      await expectTotal(11)
      await balloon.locator('.rev-bubble-text').click()
      await frame.locator('.rev-bubble-del.zx-review-bubble').waitFor()
      await reject.click()
      await expectTotal(9)
      assert.equal(await editor.innerText(),before)
      await undo()
      await expectTotal(11)
      await balloon.click({button:'right'})
      const menu=frame.locator('.ctx-menu')
      await menu.waitFor()
      await menu.getByText('接受修订',{exact:true}).click()
      await expectTotal(9)
      assert.equal(await editor.innerText(),before.replace('上海','苏州'))
      await undo()
      await expectTotal(11)
      console.log('PASS balloon replacement accepts, rejects, right click and single undo')

    }
    await turn.filter({hasText:/苏州|上海|另行复核/}).last().getByText('拒绝本轮').click()
    await editor.getByText(/苏州/).first().waitFor({state:'detached'})
    assert.equal(await editor.innerText(),before)
    console.log('PASS paired replacement rejected without disturbing other turns')
    await submit('把交付地点润色为“交付地点：杭州”，保留其他内容。',4)
    const polish=turn.filter({hasText:'杭州'})
    assert.match(await polish.innerText(),/上海 → 杭州/)
    await frame.locator('.rev-bubble-del').filter({hasText:'上海'}).first().waitFor()
    assert.doesNotMatch(await frame.locator('.rev-bubble-del').first().innerText(),/交付地点/)
    if(app && process.argv.includes('--review-focus')){
      await pane.locator('.comments-pane-close').click()
      await pane.waitFor({state:'detached'})
      await app.evaluate(({BrowserWindow})=>{
        const win=BrowserWindow.getAllWindows()[0]
        win.setContentSize(1450,890)
        win.setSkipTaskbar(true)
        win.setOpacity(0)
        win.showInactive()
      })
      await page.waitForTimeout(900)
      const bubble=frame.locator('.rev-bubble-del[data-zx-insert]').first()
      await bubble.waitFor()
      await editor.locator('.doc-ins').filter({hasText:'杭州'}).click()
      await frame.locator('.rev-bubble-del.zx-review-bubble').waitFor({timeout:3500})
      await page.keyboard.press('Escape')
      await frame.locator('.doc-del-marker').first().click()
      await frame.locator('.rev-bubble-del.zx-review-bubble').waitFor({timeout:3500})
      await page.keyboard.press('Escape')
      await frame.locator('input.zoom-slider').evaluate(el=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'130')
        el.dispatchEvent(new Event('input',{bubbles:true}))
      })
      await page.waitForTimeout(900)
      await bubble.evaluate(el=>el.scrollIntoView({block:'center',inline:'center'}))
      await page.waitForTimeout(650)
      const snap=async(name)=>{
        const box=await bubble.boundingBox()
        const data=await app.evaluate(async({BrowserWindow},r)=>{
          const win=BrowserWindow.getAllWindows()[0]
          await win.webContents.capturePage()
          return (await win.webContents.capturePage({x:Math.floor(r.x-65),y:Math.floor(r.y-18),
            width:Math.ceil(r.width+76),height:Math.ceil(r.height+36)})).toPNG().toString('base64')
        },box)
        await writeFile(join(out,'bubble-pair-'+name+'.png'),Buffer.from(data,'base64'))
      }
      await page.mouse.move(4,4)
      await bubble.locator('.rev-bubble-when').waitFor()
      await snap('normal')
      await bubble.hover()
      await bubble.getByRole('button',{name:'接受替换'}).waitFor({timeout:3500})
      await snap('hover')
      await bubble.getByRole('button',{name:'拒绝替换'}).click()
      await bubble.waitFor({state:'detached'})
      assert.equal(await editor.innerText(),before)
      await undo()
      await bubble.waitFor()
      await openPane()
      await expectTotal(11)
      console.log('PASS marker and insertion select the replacement, direct review with pane closed')
    }
    await polish.getByText('接受本轮').click()
    await expectTotal(9)
    assert.equal(await editor.innerText(),before.replace('上海','杭州'))
    await undo()
    await expectTotal(11)
    await polish.getByText('拒绝本轮').click()
    await expectTotal(9)
    assert.equal(await editor.innerText(),before)
    console.log('PASS plain block rewrite tracks the location alone and preserves paragraph')
    await page.emulateMedia({colorScheme:'light'})
    if(app){
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1400,900))
      await page.waitForFunction(()=>window.innerWidth>1350)
    }
    await checkPane()
  }
  await first.getByText('拒绝本轮').click()
  await page.waitForTimeout(450)
  console.log('After reject',await turn.allInnerTexts(),await count())
  await turn.waitFor({state:'detached'})
  assert.ok((await editor.innerText()).includes(human))
  assert.doesNotMatch(await editor.innerText(),/验收细则|归档完毕/)
  assert.deepEqual([...new Set(await count())],['人工编辑'])
  await capture('rejected')
  const rejected=await save()
  assert.match(rejected,/w:author="人工编辑"/)
  assert.equal(rejected.match(/<w:p(?:\s|>)/g)?.length,3,'Rejecting AI must restore exactly three paragraphs')
  assert.doesNotMatch(rejected,/w:author="智询"|验收细则|归档完毕/)
  await writeFile(join(out,'turn-'+label+'-rejected.docx'),await readFile(file))
  await editor.focus()
  await page.keyboard.press('Control+z')
  await first.waitFor()
  assert.equal(await editor.innerText(),before)
  await first.getByText('接受本轮').click()
  await page.waitForTimeout(450)
  console.log('After accept',await turn.allInnerTexts(),await count())
  await turn.waitFor({state:'detached'})
  assert.equal(await editor.innerText(),before)
  assert.deepEqual([...new Set(await count())],['人工编辑'])
  await manual.waitFor()
  assert.deepEqual(await editor.evaluate(el=>({
    focus:CSS.highlights.has('zx-review'),
    flagged:el.editor.state.doc.children.some(node=>node.attrs.aiChanged)
  })),{focus:false,flagged:false})
  await capture('accepted')
  const saved=await save()
  await writeFile(join(out,'turn-'+label+'-accepted.docx'),await readFile(file))
  assert.doesNotMatch(saved,/zxTurn|<w:(?:ins|del)\b[^>]*w:author="智询"/)
  if(!live)assert.doesNotMatch(saved,/w:author="智询"/)
  assert.match(saved,/w:author="人工编辑"/)
  await click('新建')
  await page.waitForTimeout(750)
  console.log('New document', (await page.locator('.zx-office').innerText()).slice(0,140))
  assert.equal((await editor.innerText()).trim(),'')
  assert.equal(await turn.count(),0)
  await click('文档首页')
  await recent.click()
  await editor.getByText(/KW-001/).first().waitFor({state:'visible'})
  assert.equal(await editor.innerText(),before)
  assert.deepEqual([...new Set(await count())],['人工编辑'])
  await frame.locator('.ai-msg-historic').first().waitFor()
  await openPane()
  await manual.waitFor()
  await manual.hover()
  await manual.locator('.review-row-act').last().click()
  await manual.waitFor({state:'detached'})
  assert.ok(!(await editor.innerText()).includes(human))
  assert.ok((await editor.innerText()).includes('验收'))
  assert.equal(await turn.count(),0)
  console.log('PASS reject → undo → accept → save/reopen. Human insertion preserved.')
}
