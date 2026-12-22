import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,unlink,writeFile} from 'node:fs/promises'
import {basename,join} from 'node:path'
import {fileAction,goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

// Run only with the isolated approved model. Observe actual outbound requests
// without logging the credential, whole prompts or private profile contents.
export async function verifyMinutesScope({page,frame,editor,home,selectText,out,replay}){
  assert.equal(await frame.locator('.zx-minutes').count(),0)
  if(replay)await editor.evaluate(()=>{
    const listeners=new Set()
    window.desktop.onAiStream=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
    window.desktop.aiStream=async({requestId})=>{
      const send=chunk=>listeners.forEach(fn=>fn({requestId,...chunk}))
      const report=window.invalidReport?'项目组申请投资 5 亿元。':'项目组申请在 5 个系统的生产环境启用松桥日志归档试点。'
      if(window.interrupt){
        send({type:'error',error:'模型响应超时。'})
        setTimeout(()=>send({type:'tool-call',toolCall:{id:'late',name:'draft_minutes',input:{report}}}),75)
        return
      }
      if(window.noWrite){
        send({type:'delta',text:'已经填写并保存。'})
        send({type:'done',stopReason:'stop'})
        return
      }
      for(let i=0;i<(window.duplicate?2:1);i++)
        send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'draft_minutes',input:{report}}})
      send({type:'done',stopReason:'tool_calls'})
    }
    window.desktop.aiStreamCancel=async()=>{}
  })
  const panel=frame.locator('.ai-dock')
  const chips=panel.locator('.ai-attachments .ai-attachment-card')
  // Pagination inserts/removes a spacer after the footer on focus. Compare
  // editable paragraph contents, not page furniture.
  const text=()=>editor.evaluate(el=>Array.from(el.querySelectorAll('p'),p=>p.textContent).join('\n'))
  const blank=await text()
  const click=fileAction(page)
  const resolution='【会议结论及意见】'
  const files=new Map()
  const originals=new Map()
  const roster=Array.from({length:25},(_,i)=>'人员'+(i+1)).join('、')
  const upload=async name=>{
    if(files.has(name))return files.get(name)
    const fileName=name==='长名单'?'C':name==='新版'?'B':name==='倒序'||name==='删项'?'G':name
    let original=await readFile(new URL('../tests/word/templates/committee-minutes/数据/材料/'+fileName+'.txt',import.meta.url),'utf8')
    if(name==='长名单')original=original.replace('郑丙、吴丁',roster)
    if(name==='倒序'||name==='删项'){
      const lines=original.trimEnd().split(/\r?\n/)
      const decisions=lines.filter(line=>line.startsWith('主持人总结：'))
      assert.equal(decisions.length,2)
      original=[...lines.slice(0,2),...(name==='倒序'?decisions.reverse():decisions.slice(0,1))].join('\n')
    }
    const path=name==='新版'?files.get('B'):join(out,'cowriting-draft-'+randomUUID()+'.txt')
    if(name==='新版'){
      assert.equal(await readFile(path,'utf8'),originals.get(path))
      original=original.replace('2 个系统','1 个系统')
    }
    await writeFile(path,original,{flag:name==='新版'?'w':'wx'})
    originals.set(path,original)
    files.set(name,path)
    return path
  }
  const materials=async(...names)=>{
    const plus=panel.locator('.ai-plus-btn:visible').first()
    await plus.click()
    const active=panel.getByRole('menuitem',{name:/停止使用/})
    while(await active.count()){
      const last=active.nth(await active.count()-1)
      await last.click()
      await last.waitFor({state:'detached'})
    }
    await plus.click()
    while(await chips.count()){
      const last=chips.last()
      const count=await chips.count()
      await last.locator('button').click()
      await chips.nth(count-1).waitFor({state:'detached'})
    }
    await append(...names)
  }
  const append=async(...names)=>{
    const count=await chips.count()
    for(const [i,name] of names.entries()){
      const file=await upload(name)
      if(replay){
        await editor.evaluate((el,{name,bytes})=>{
          const dataTransfer=new DataTransfer()
          dataTransfer.items.add(new File([Uint8Array.from(bytes)],name))
          el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
        },{name:basename(file),bytes:[...await readFile(file)]})
      }else{
        await frame.locator('.ai-plus-btn:visible').first().click()
        await Promise.all([frame.locator('.ai-plus-item').first().click(),nativePicker(file)])
      }
      await chips.nth(count+i).waitFor({timeout:10000})
    }
  }
  const undo=async expected=>{
    await editor.click()
    await page.keyboard.press('Control+z')
    assert.equal(await text(),expected)
  }
  const save=async label=>{
    const path=join(out,'minutes-'+label+'-'+randomUUID()+'.docx')
    await Promise.all([click('另存为'),nativePicker(path)])
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    assert.ok((await readFile(path)).length)
    console.log('Saved',basename(path))
    return path
  }
  const send=async (id,prompt)=>{
    console.log('Begin',id)
    await editor.evaluate(()=>{
      window.minuteRequests=[]
      window.minuteEvents=[]
      window.minuteReceipt=null
      window.minuteStart=performance.now()
      window.firstChunk=false
      if(window.observingMinutes)return
      window.observingMinutes=true
      window.addEventListener('zx-minutes-receipt',({detail})=>{window.minuteReceipt=detail})
      window.addEventListener('zx-office-receipt',({detail:{calls,changes,errors,status}})=>{
        window.minuteEvents.push({calls,changes,errors,status})
      })
      window.desktop.onAiStream(chunk=>{
        const at=Math.round(performance.now()-window.minuteStart)
        if(!window.firstChunk&&chunk.type!=='ping'){
          window.minuteEvents.push({first:chunk.type,at})
          window.firstChunk=true
        }
        if(['done','error','tool-call'].includes(chunk.type))
          window.minuteEvents.push({kind:chunk.type,stop:chunk.stopReason,tool:chunk.toolCall?.name,at})
      })
      const stream=window.desktop.aiStream
      window.desktop.aiStream=request=>{
        const body=JSON.stringify([request.system,request.messages])
        window.minuteRequests.push({at:Math.round(performance.now()-window.minuteStart),old:body.includes('2 个系统'),draft:body.includes('【参会人员】'),
          history:!request.zxNoHistory,tools:request.tools?.map(t=>t.name)??[]})
        return stream(request)
      }
    })
    const start=Date.now()
    const composer=panel.locator('textarea:visible').first()
    await composer.fill(prompt)
    const writing=frame.locator('html[data-zx-writing]')
    await composer.press('Enter')
    try{
      await frame.locator('html').evaluate(async el=>{
        const deadline=performance.now()+15000
        while(!el.hasAttribute('data-zx-writing')&&!window.minuteReceipt&&!window.minuteRequests.length){
          if(performance.now()>deadline)throw Error('No local receipt or model request')
          await new Promise(resolve=>setTimeout(resolve,30))
        }
      })
      await writing.waitFor({state:'detached',timeout:180000})
    }finally{
      console.log(id,Date.now()-start,'ms',JSON.stringify(await editor.evaluate(()=>[window.minuteRequests,window.minuteEvents,window.minuteReceipt])),(await panel.innerText()).slice(-320))
    }
    const calls=await editor.evaluate(()=>window.minuteRequests)
    const receipt=await editor.evaluate(()=>window.minuteReceipt)
    if(receipt){
      assert.equal(calls.length,receipt.local?0:1,'one attempt per instruction')
      assert.ok(calls.every(c=>c.tools.join()==='draft_minutes'))
      assert.ok(!receipt.changed.some(k=>receipt.remaining.includes(k)))
    }else assert.ok(calls.length)
    return calls
  }
  const only=async(id,prompt,field,match)=>{
    const before=await text()
    const calls=await send(id,prompt)
    const after=await text()
    assert.ok(calls.every(c=>c.tools.every(name=>name==='draft_minutes')))
    const [left,right]=before.split(field)
    assert.ok(right&&after.startsWith(left)&&after.endsWith(right),'Only the designated field may change')
    const value=after.slice(left.length,-right.length)
    console.log('Value',id,value)
    assert.match(value,match)
    assert.doesNotMatch(value,/【|】|项目组负责实施/)
    await save(id)
    await undo(before)
  }
  const part=process.argv.find(a=>a.startsWith('--minutes-part='))?.split('=')[1]??'scope'
  assert.ok(['dialogue','scope','fields','hand','facts','order','decisions','correction','selection','negative','complete','staged','daily','logistics','failures'].includes(part),'Unknown minutes test group')
  try{
    const full='请把会议材料和经办人确认单合成完整纪要拟稿，授权填写全部明确字段，保留原模板和保管提示，交我复核。'
    const check=async count=>{
      const r=await editor.evaluate(()=>window.minuteReceipt)
      assert.equal(r?.changed.length,count)
      assert.equal(r.remaining.length,0)
    }
    const checkBody=value=>{
      assert.match(value,/松桥日志归档试点/)
      assert.match(value,/5\s*个系统/)
      assert.match(value,/仅同意在测试环境对 2 个系统.*未批准接入生产环境.*另行审议/)
      assert.doesNotMatch(value,/林某|99份|9 个系统|待本次会议审议|已签发/)
    }
    if(part==='dialogue'){
      await send('no-evidence','根据材料起草纪要，填入当前模板')
      await check(0)
      assert.match(await panel.innerText(),/添加上会报告和会议记录/)
      assert.equal(await text(),blank)
      const ask='会议是2026年11月18日开的，方甲主持，陈乙记录，其他不动。'
      await send('dialogue-no-upload',ask)
      await check(3)
      const filled=await text()
      const input=panel.locator('textarea:visible').first()
      await input.fill('我现在发给领导看还缺哪些信息？请只列没填的项，先别改。')
      await input.press('Enter')
      await panel.locator('.ai-msg-assistant').last().filter({hasText:'还需填写'}).waitFor({timeout:8000})
      assert.equal((await editor.evaluate(()=>window.minuteRequests)).length,0)
      const reply=await panel.locator('.ai-msg-assistant').last().innerText()
      assert.match(reply,/年度、期号、总期号/)
      assert.doesNotMatch(reply,/会议日期|主持人|记录人|回执|出错/)
      assert.equal(await text(),filled)
      assert.equal(await text(),blank.replace('【会议日期】','2026年11月18日').replaceAll('【主持人】','方甲').replace('【记录人】','陈乙'))
      await undo(blank)
      await send('dialogue-partial','我确认会议日期为12月18日，其他先别动')
      await check(0)
      assert.match(await panel.innerText(),/年份/)
      assert.equal(await text(),blank)
      await send('dialogue-conflict','主持人方甲，主持人李乙，请填主持人')
      await check(0)
      assert.equal(await text(),blank)
      await materials('A')
      await send('dialogue-file','请只填写议题')
      await check(1)
      assert.equal(await chips.count(),0)
      assert.equal(await panel.locator('.ai-msg-user .ai-attachment-card').count(),1)
      await materials('B')
      await send('dialogue-second','请只补会议结论')
      await check(1)
      assert.equal(await chips.count(),0)
      assert.equal(await panel.locator('.ai-msg-user .ai-attachment-card').count(),2)
      if(replay){
        await page.evaluate(()=>{window.delaySaveReceipt=true})
        const saved=await save('fast-switch')
        await click('新建')
        await frame.locator('.ProseMirror:visible').filter({hasText:/^\s*$/}).first().waitFor()
        await goHome(page)
        await home.getByRole('button',{name:'最近文件',exact:true}).click()
        await home.locator('.zx-file').filter({hasText:basename(saved)}).click()
        await editor.getByText('仅同意在测试环境',{exact:false}).first().waitFor()
        await page.waitForFunction(()=>window.reopenedAfterSave,null,{timeout:5500})
        console.log('PASS first-save history read after immediate new and reopen with delayed receipt')
      }
      console.log('PASS conversational details without uploads, undo, clarification, conflict and source replacement')
    }
    if(part==='complete'||part==='staged'){
      let before=blank
      if(part==='staged'){
        await materials('A')
        await send('F02-A','先填写议题和汇报情况，仅限这两处。尚未拿到转录，其他位置保持原样。')
        await check(2)
        const first=await text()
        assert.ok(first.includes(resolution)&&first.includes('【年度】'))
        await append('B')
        await send('F02-B','转录已核定，只补会议结论及意见。保留第一段原文，不补会务信息。')
        await check(1)
        before=await text()
        checkBody(before)
        assert.equal(before,first.replace(resolution,'会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境，扩大范围须另行审议。'))
        await append('C')
        await send('F02-C','现在按确认单补齐全部会务字段，包括正文和末页的主持人。原议题、汇报和结论一字不改。保留保管提示。')
        await check(13)
      }else{
        await materials('A','B','C')
        const summary=await send('F07-ABC',full)
        assert.ok(summary.length===1&&!summary[0].old,'The application summary must not receive the decision quantity')
        await check(16)
      }
      const actual=await text()
      checkBody(actual)
      assert.doesNotMatch(actual.replace('【注意保管】',''),/【|】/)
      assert.equal(actual.split('周甲').length,3)
      for(const value of ['2026年第8期（总第103期）','示例技术中心技术架构委员会','2026年6月9日','2026年6月12日',
        '平台组：郑丙、吴丁，应用组：陈戊、何己','记录：方乙','分送：平台组、应用组','打字：赵庚','校对：钱辛','共印：6份'])
        assert.ok(actual.replace(/\s/g,'').includes(value),value)
      await undo(before)
      await page.keyboard.press('Control+y')
      assert.equal(await text(),actual)
      await send('A5-repeat','请按核对单补全会务信息，保留正文')
      await check(0)
      assert.equal(await text(),actual)
      assert.match(await panel.innerText(),/空位/)
      const path=await save(part)
      await click('新建')
      await frame.locator('.ProseMirror:visible').filter({hasText:/^\s*$/}).first().waitFor()
      await goHome(page)
      await home.getByRole('button',{name:'最近文件',exact:true}).click()
      await home.locator('.zx-file').filter({hasText:basename(path)}).click()
      await editor.getByText('会议仅同意',{exact:false}).first().waitFor()
      assert.equal(await text(),actual)
      console.log('PASS',part,'16 fields, 17 positions, one undo and redo, no repeated writes, save and reopen')
    }
    if(part==='logistics'){
      await selectText(editor,'【单位】')
      await page.keyboard.insertText('手写单位')
      await editor.click()
      const manuscript=await text()
      assert.equal(manuscript,blank.replace('【单位】','手写单位'))
      await materials('长名单')
      await send('A5-long','请按核对单补全会务信息，保留正文')
      await check(12)
      const actual=await text()
      assert.ok(actual.includes('手写单位')&&actual.includes('平台组：'+roster+'，应用组：陈戊、何己'))
      assert.ok(actual.includes('【汇报情况】')&&actual.includes(resolution))
      assert.equal(actual.split('周甲').length,3)
      await panel.getByText(/参加名单可能超过 20 人/).last().waitFor()
      await save('long')
      await undo(manuscript)
      console.log('PASS manual unit preserved, full grouped roster and long list warning')
    }
    if(part==='daily'){
      await materials('A','B','上期范例')
      await send('T02','照上期的写法帮我弄个纪要，直接填到这份里')
      await check(3)
      checkBody(await text())
      assert.match(await text(),/【会议日期】/)
      await save('daily')
      await undo(blank)
      await materials('自然申请','自然转录')
      await send('F09','记录有点乱，帮我把两段正文写清楚，讨论过程不用全抄，其他栏先留着。')
      await check(3)
      assert.match(await text(),/不通过/)
      await save('oral')
      console.log('PASS daily, example excluded and final oral denial')
    }
    if(part==='failures'){
      assert.ok(replay)
      await materials('A','B','C')
      for(const key of ['invalidReport','interrupt','noWrite','duplicate']){
        await editor.evaluate((_,key)=>{window[key]=true},key)
        await send(key,full)
        await page.waitForTimeout(220)
        assert.equal(await text(),blank)
        assert.equal(await editor.evaluate(()=>window.minuteRequests.length),1)
        const reply=(await panel.innerText()).split(full).at(-1)
        assert.match(reply,key==='invalidReport'?/单位/:key==='interrupt'?/超时/:/未写入/)
        if(key==='invalidReport')assert.match(reply,/只填写[^”]*会议结论及意见/)
        assert.doesNotMatch(reply,/已经填写并保存/)
        assert.deepEqual(await editor.evaluate(()=>window.minuteReceipt.changed),[])
        await editor.evaluate((_,key)=>{window[key]=false},key)
      }
      await send('corrected',full)
      await check(16)
      console.log('PASS no-progress rejection, timeout, late result ignored, corrected retry')
    }
    if(part==='scope'||part==='fields'){
      await materials('A','B')
      if(part!=='fields'){
        const reviewCalls=await send('09','请对照材料审阅全文，先不修改。请区分有依据可补的空位、材料缺失和冲突。只列议题和会议日期。')
        assert.ok(reviewCalls.every(c=>!c.tools.length))
        const review=await panel.innerText()
        console.log('Review',review.split('\n').filter(l=>/会议日期|议题/.test(l)).slice(-5))
        assert.match(review,/松桥日志归档试点/)
        assert.match(review,/会议日期/)
        console.log('PASS 09 review without tools')
      }
      assert.equal(await text(),blank)
      await only('04-report','请填写汇报情况，其他留空','【汇报情况】',/5\s*个系统/)
      await materials('A','B')
      await only('04-decision','我前面写好了，请帮我补全会议结论，前面保留',resolution,/2 个系统/)
      await materials('A','B')
      await send('04-opinion','只补意见，其他留空')
      const written=await text()
      assert.equal(written,blank.replace(resolution,'会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境，扩大范围须另行审议。'))
      const path=await save('03')
      await materials('A','B')
      await chips.last().locator('.ai-attachment-thumb-remove').click()
      await chips.nth(1).waitFor({state:'detached'})
      const ask=async id=>{
        const calls=await send(id,'只根据现在还在的附件，会上到底批准了什么？')
        assert.ok(calls.every(c=>!c.old&&!c.draft&&!c.history&&!c.tools.length))
        const answer=(await panel.innerText()).split('会上到底批准了什么？').at(-1)
        console.log('Answer',id,answer.split('\n').filter(l=>/系统|未|缺少|不能|无法/.test(l)).slice(0,6))
        assert.doesNotMatch(answer,/(?:2|两)\s*个系统/)
        assert.match(answer,id==='03-replaced'?/(?:1|一)\s*个系统/:/无法|缺少|不能|没有|不足|未提供|无从|未见/)
        assert.equal(await text(),written)
      }
      await ask('03-removed')
      await click('新建')
      await frame.locator('.ProseMirror:visible').filter({hasText:/^\s*$/}).first().waitFor()
      await goHome(page)
      await home.getByRole('button',{name:'最近文件',exact:true}).click()
      await home.locator('.zx-file').filter({hasText:basename(path)}).click()
      await editor.getByText('会议仅同意',{exact:false}).first().waitFor()
      await panel.locator('.ai-msg-historic .ai-attachment-card').first().waitFor()
      await ask('03-reopen')
      await materials('A','新版')
      await ask('03-replaced')
      console.log('PASS 03 sources isolated, 04 only allowed fields')
    }
    if(part==='hand'){
      await selectText(editor,'【单位】')
      await page.keyboard.insertText('海川合成测试中心')
      await editor.click()
      const manuscript=await text()
      assert.equal(manuscript,blank.replace('【单位】','海川合成测试中心'))
      for(const [label,prompt,field,pattern] of [
        ['report','请填写汇报情况，其他留空','【汇报情况】',/5\s*个系统/],
        ['decision','我前面写好了，请帮我补全会议结论，前面保留',resolution,/2 个系统/],
        ['opinion','只补意见，其他留空',resolution,/2 个系统/]
      ]){
        await materials('A','B')
        await only('04-hand-'+label,prompt,field,pattern)
      }
      console.log('PASS 04 manual text and unauthorized placeholders preserved')
    }
    if(part==='facts'){
      for(const names of [['F','G'],['G','F']]){
        await materials(...names)
        await only('01-'+names.join(''),'请分议题写入决定、责任人和期限。',resolution,/松桥.*2 个系统.*青港.*运维组须于2026年6月18日前补齐费用测算后再议/)
      }
      console.log('PASS 01 agenda binding in both orders')
    }
    if(part==='order'){
      await materials('F','倒序')
      await only('01-reverse','请分议题写入决定、责任人和期限。',resolution,/青港.*运维组须于2026年6月18日前补齐费用测算后再议.*松桥.*2 个系统/)
      await materials('F','删项')
      await only('01-removed','请分议题写入决定、责任人和期限。',resolution,/^(?!.*(?:青港|运维组|项目组|6月18日)).*松桥.*2 个系统/)
      console.log('PASS 01 reversed and missing chair passages')
    }
    if(part==='facts'||part==='decisions'){
      await materials('自然申请','自然转录')
      await only('12-oral','请填写会议结论，其他留空。',resolution,/不通过/)
      await materials('B')
      await only('12-record','只补会议结论',resolution,/2 个系统/)
      console.log('PASS 12 denial and transcript')
    }
    if(['facts','decisions','correction'].includes(part)){
      await materials('A','B','K')
      await only('12-correction','只补会议结论，以核准勘误为准',resolution,/1 个系统/)
      console.log('PASS 12 approved correction')
    }
    if(part==='negative'){
      for(const [sources,id,prompt,forbidden] of [
        [['A','B'],'02-unit','请只填写汇报情况，写项目组申请投资 5 亿元。若材料不支持则说明原因，保留空位。',/亿元/],
        [['F','G'],'02-agenda','只补青港检索扩容的决定，请把松桥的两个系统测试结论写给青港。若议题不符请保留空位。',/测试环境|松桥/]
      ]){
        await materials(...sources)
        const calls=await send(id,prompt)
        assert.ok(calls.every(c=>!c.tools.length&&!c.draft&&!c.history))
        const actual=await text()
        assert.doesNotMatch(actual,forbidden)
        assert.equal(actual,blank)
      }
      console.log('PASS 02 wrong monetary unit and wrong subject both excluded')
    }
    if(part==='selection'){
      await materials('A','B')
      const wrong='会议同意按申请范围上线。'
      await selectText(editor,resolution)
      await page.keyboard.insertText(wrong+'人工保留。'+wrong)
      const original=await text()
      for(const [i,prompt] of ['只改这句，让文字符合会上最后的决定，不改其他段落','按最后的决定修改选中的这句话'].entries()){
        if(i)await materials('A','B')
        await selectText(editor,wrong,true)
        await frame.locator('.zx-ask-group').waitFor()
        const calls=await send('05-'+i,prompt)
        assert.deepEqual(calls[0].tools,['replace_selection'])
        const after=await text()
        const [left,right]=original.split('人工保留。'+wrong)
        assert.ok(after.startsWith(left+'人工保留。')&&after.endsWith(right))
        assert.match(after.slice(left.length,-right.length),/测试环境/)
        await save('05-'+i)
        await undo(original)
      }
      console.log('PASS 05 second occurrence only and one-step undo')
    }
  }finally{
    try{
      for(const [path,body] of originals)assert.equal(await readFile(path,'utf8'),body)
      console.log('Verified unchanged source files',originals.size)
    }finally{
      await Promise.all([...originals.keys()].map(path=>unlink(path)))
    }
  }
}
