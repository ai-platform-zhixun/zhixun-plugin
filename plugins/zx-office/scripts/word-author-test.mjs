import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {basename,join} from 'node:path'
import {fileAction,goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

const sentence='项目组计划在 5 个系统中开展相关的测试工作，目前正在积极进行测试的准备工作。'
const compact='项目组计划在 5 个系统中测试，正在做准备。'
const polish='项目组计划在 5 个系统中开展测试，正积极筹备。'
const paragraph=sentence+'人工保留句。'+sentence+'请按时反馈。'
const digest=async path=>createHash('sha256').update(await readFile(path)).digest('hex')

export async function observeWordStream(editor,replay){
  await editor.evaluate((_,{replay,polish,compact})=>{
    const api=window.desktop
    const actual=api.aiStream
    const listeners=new Set()
    window.audit=[]
    window.testMode='normal'
    if(replay){
      api.onAiStream=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
      api.aiStreamCancel=async()=>{}
    }
    api.aiStream=request=>{
      const {messages,tools,system,requestId}=request
      const text=JSON.stringify(messages)
      window.audit.push({one:messages.length===1,history:!!request.zxRun,tools:tools?.length??0,
        rules:system.includes('汇报材料仅能证明汇报内容'),outside:/人工保留句|请按时反馈|主持人总结|参会人员/.test(text)})
      if(!replay)return actual(request)
      const emit=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
      const mode=window.testMode
      const respond=()=>{
        if(window.selectionProbe){
          const {value,reply}=window.selectionProbe
          if(reply)emit({type:'delta',text:reply})
          if(value)emit({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'replace_selection',input:{html:value}}})
          emit({type:'done',stopReason:value?'tool_calls':'stop'})
          return
        }
        const original=JSON.parse(messages[0].text).原句
        const value=mode==='unchanged'?original:mode==='delete-only'?original.replace('相关的',''):
          system.includes('只压缩')?compact:polish
        emit({type:'delta',text:JSON.stringify({text:mode==='quantity'?value.replace('5','8'):value})})
        emit({type:'done',stopReason:'stop'})
      }
      if(window.selectionProbe)setTimeout(respond,250)
      else if(mode==='hold')window.late=respond
      else if(mode==='offline')return Promise.reject(Error('offline'))
      else if(mode==='empty')emit({type:'done',stopReason:'stop'})
      else if(mode==='error'){
        emit({type:'delta',text:'{"text":"未完成'})
        emit({type:'error',error:'合成断流'})
      }
      else respond()
      return Promise.resolve()
    }
  },{replay,polish,compact})
}

export async function verifyWordAuthor({page,frame,editor,target,home,replay,selectText,out}){
  const strict=frame.getByLabel('本次参考范围')
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  await observeWordStream(editor,replay)
  const audit=()=>editor.evaluate(()=>window.audit)
  const mode=value=>editor.evaluate((_,value)=>{window.testMode=value},value)
  const card=frame.locator('.zx-evidence')
  const adopt=card.getByRole('button',{name:'采用'})
  const toolbar=frame.locator('.zx-ask-group')
  const choose=async()=>{
    await selectText(editor,sentence,true)
    await toolbar.waitFor()
  }
  const request=async(action,keyboard=false,isolated=false)=>{
    await choose()
    if(isolated)await strict.selectOption('selected')
    if(keyboard)await page.keyboard.press('Control+Alt+j')
    else await toolbar.getByRole('button',{name:action,exact:true}).click()
    await card.waitFor()
    await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
    if(!await adopt.count())console.log('Suggestion status',await card.locator('strong').innerText())
  }
  await target.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.keyboard.insertText(paragraph)
  await editor.getByText(paragraph,{exact:false}).first().waitFor()
  const original=await editor.innerText()
  // Word shows the deleted and inserted runs together. Compare the final
  // reading without mutating the live review, then exercise its real undo.
  const assertAccepted=async expected=>{
    await editor.locator('[data-del-author="智询"]').first().waitFor({state:'attached'})
    const text=await editor.evaluate(el=>{
      const copy=el.cloneNode(true)
      copy.querySelectorAll('[data-del-author="智询"]').forEach(mark=>mark.remove())
      return copy.textContent
    })
    assert.equal(text.replace(/\s/g,''),expected.replace(/\s/g,''))
  }
  assert.equal((await audit()).length,0)
  await request('润色',true,true)
  await adopt.waitFor()
  assert.equal(await editor.innerText(),original)
  assert.deepEqual((await audit()).at(-1),{one:true,history:false,tools:0,rules:false,outside:false})
  await page.keyboard.press('F6')
  assert.ok(await card.evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Escape')
  await card.waitFor({state:'hidden'})
  assert.equal(await editor.innerText(),original)
  if(await strict.count())await strict.selectOption('nearby')
  console.log('PASS keyboard polish without attachments, strict input, F6, Esc, original unchanged')
  if(replay){
    await mode('quantity')
    await request('压缩')
    await card.getByText(/数字、专名/).waitFor()
    assert.equal(await adopt.count(),0)
    for(const fault of ['offline','empty','error']){
      await mode(fault)
      await card.getByRole('button',{name:'重试'}).click()
      await card.getByText(fault==='empty'?/未收到/:/失败/).waitFor()
      assert.equal(await adopt.count(),0)
      assert.equal(await editor.innerText(),original)
    }
    await mode('normal')
    await card.getByRole('button',{name:'重试'}).click()
    await adopt.waitFor()
    await page.keyboard.press('Escape')
    await mode('hold')
    await choose()
    await toolbar.getByText('润色').click()
    await frame.locator('html').evaluate(async()=>{
      for(let i=0;i<100&&!window.late;i++)await new Promise(r=>setTimeout(r,20))
    })
    await card.getByText('停止').click()
    await editor.evaluate(()=>{window.late();window.late=undefined})
    assert.equal(await card.count(),0)
    assert.equal(await editor.innerText(),original)
    console.log('PASS changed count blocked, offline, empty, interrupted stream, retry and late reply after stop')
    await choose()
    await toolbar.getByText('润色').click()
    await card.getByText('停止').waitFor()
    await page.keyboard.insertText('手动改写。')
    await card.getByText(/原句已变化/).waitFor()
    await editor.evaluate(()=>{window.late?.();window.late=undefined})
    assert.equal(await adopt.count(),0)
    await card.getByText('关闭').click()
    await page.keyboard.press('Control+z')
    assert.equal(await editor.innerText(),original)
    await choose()
    await toolbar.getByText('润色').click()
    await card.getByText('停止').waitFor()
    await selectText(editor,'【单位】')
    await page.keyboard.insertText('【人工单位】')
    await editor.evaluate(()=>{window.late();window.late=undefined})
    await adopt.click()
    const outside=original.replace('【单位】','【人工单位】')
    await assertAccepted(outside.replace(paragraph,sentence+'人工保留句。'+polish+'请按时反馈。'))
    await page.keyboard.press('Control+z')
    assert.equal(await editor.innerText(),outside)
    await page.keyboard.press('Control+z')
    assert.equal(await editor.innerText(),original)
    await mode('normal')
    console.log('PASS pending suggestion invalidated by target edit, remapped after previous paragraph edit')
  }
  await frame.locator('.ai-panel-collapse').click()
  await frame.locator('.ai-dock.collapsed').waitFor({state:'attached'})
  await request('压缩')
  await adopt.waitFor()
  await card.getByText(/保留修订/).waitFor()
  const result=await card.locator('p').filter({hasText:/^建议/}).locator('span').innerText()
  assert.ok(result.length<sentence.length&&result.includes('5'))
  assert.deepEqual((await audit()).at(-1),{one:true,history:false,tools:0,rules:true,outside:false})
  const count=(await audit()).length
  const cdp=await page.context().newCDPSession(page)
  try{
    for(const [width,theme] of [[880,'dark'],[1440,'light']]){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:830,deviceScaleFactor:1,mobile:false})
      await page.emulateMedia({colorScheme:theme})
      await card.screenshot({path:join(out,'author-'+theme+'.png')})
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth))
    }
  }finally{await cdp.send('Emulation.clearDeviceMetricsOverride');await cdp.detach()}
  await editor.click()
  const submitTwice=()=>adopt.evaluate(button=>{button.click();button.click()})
  await submitTwice()
  const expected=original.replace(paragraph,sentence+'人工保留句。'+result+'请按时反馈。')
  await assertAccepted(expected)
  assert.equal((await audit()).length,count)
  await page.keyboard.press('Control+z')
  await editor.getByText(paragraph,{exact:false}).first().waitFor()
  assert.equal(await editor.innerText(),original)
  console.log('PASS collapsed compression on second duplicate, cursor moved, one adoption, one undo')
  await frame.locator('.ai-rail').click()
  await track.click()
  assert.equal(await track.getAttribute('aria-pressed'),'true')
  if(replay)await mode('unchanged')
  await request('润色')
  if(await card.getByText('原句可以保留。',{exact:true}).count()){
    assert.equal(await adopt.count(),0)
    assert.equal(await editor.innerText(),original)
    await card.getByText('忽略').click()
    console.log('PASS no-op polish kept the original, now requesting a separate tracked compression')
    if(replay)await mode('delete-only')
    await request('压缩')
  }
  await card.getByText(/保留修订/).waitFor()
  const pending=(await audit()).length
  await submitTwice()
  const revisions=editor.locator('[data-ins-author="智询"],[data-del-author="智询"]')
  await revisions.first().waitFor({state:'attached'})
  const counts=async()=>editor.evaluate(el=>['ins','del'].map(type=>el.querySelectorAll('[data-'+type+'-author="智询"]').length))
  const savedCounts=await counts()
  console.log('Tracked insertions and deletions',savedCounts)
  if(replay)assert.ok(savedCounts[0]===0&&savedCounts[1]>0)
  assert.equal((await audit()).length,pending)
  await page.keyboard.press('Control+z')
  await revisions.first().waitFor({state:'detached'})
  assert.equal(await editor.innerText(),original)
  await page.keyboard.press('Control+y')
  await revisions.first().waitFor({state:'attached'})
  assert.deepEqual(await counts(),savedCounts)
  const saved=join(out,'author-'+randomUUID()+'.docx')
  const click=fileAction(page)
  await Promise.all([click('另存为'),nativePicker(saved)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  const sha=await digest(saved)
  await click('新建')
  await frame.locator('.ProseMirror:visible').filter({hasText:/^\s*$/}).first().waitFor()
  await goHome(page)
  await home.getByRole('button',{name:'最近文件',exact:true}).click()
  await home.locator('.zx-file').filter({hasText:basename(saved)}).click()
  await revisions.first().waitFor({state:'attached'})
  assert.deepEqual(await counts(),savedCounts)
  assert.equal(await digest(saved),sha)
  console.log('PASS tracked suggestion under AI author, undo, redo, save and reopen',basename(saved),sha)
}
