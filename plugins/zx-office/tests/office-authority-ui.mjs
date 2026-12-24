import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {createFile,fileAction,goHome} from '../scripts/office-actions.mjs'
import {nativePicker} from '../scripts/native-picker.mjs'
import {checkWrite} from '../scripts/verify-web-write.mjs'
import {requireKw} from '../scripts/dev-paths.mjs'

async function verifySlideBody(original,target){
  const zip=requireKw('jszip')
  const body=async bytes=>{
    const file=await zip.loadAsync(bytes)
    const slides=Object.keys(file.files).filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name))
    assert.deepEqual(slides,['ppt/slides/slide1.xml'])
    return file.file(slides[0]).async('string')
  }
  assert.equal(await body(await readFile(target)),await body(original),'Changing notes must preserve the slide XML')
  console.log('PASS notes changed without changing the slide XML')
}

// Replace only the transport. Both unauthorized and authorized calls go through
// the actual renderer, tool dispatcher, editor, native picker and serializer.
async function connect(frame,kind){
  const liveRevision=kind==='docs'&&process.argv.includes('--revision-live')
  if(liveRevision){
    const {revisionStep}=await import('./office-revision-live.mjs')
    await frame.page().exposeFunction('syntheticRevision',revisionStep)
  }
  await frame.evaluate(kind=>{
    const api=kind==='docs'?window.desktop:kind==='slides'?window.slidesApi:window.desktopApi
    const listeners=new Set()
    window.addEventListener('zx-office-receipt',event=>{window.probe.receipt=event.detail})
    Object.assign(api,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStreamCancel(){},
      async aiStream({requestId,tools,messages}){
        const step=window.probe
        if(step.offers.length===1&&kind==='docs'){
          const result=JSON.stringify(messages.at(-1))
          step.revisionDetail=['测试甲','测试乙','2026-01-10','2026-01-12','三天','五天'].every(s=>result.includes(s))
        }
        const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
        step.offers.push(tools.map(t=>t.name))
        await new Promise(r=>setTimeout(r,120))
        let next=step.calls.shift()
        if(step.live){
          if(step.offers.length===1&&!step.offers[0].includes('read_revisions'))throw Error('Missing reader')
          const result=await window.syntheticRevision(!!step.revisionDetail)
          next=result.name?result:undefined
          if(!next)step.answer=result.answer
        }
        if(next){
          send({type:'tool-call',toolCall:{id:crypto.randomUUID(),...next}})
          send({type:'done',stopReason:'tool_calls'})
        }else{
          send({type:'delta',text:step.answer})
          send({type:'done',stopReason:'stop'})
        }
      }
    })
  },kind)
  return async function ask(prompt,calls,answer='核对结束。',trigger){
    const live=liveRevision&&prompt==='AI 总结修订'
    await frame.evaluate(s=>{window.probe=s},{calls,offers:[],answer,live})
    if(trigger)await trigger()
    else{
      const input=frame.locator(kind==='sheets'?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
      await input.fill(prompt)
      if(kind==='docs')await input.press('Enter')
      else await frame.locator('.ai-input-footer .ai-send-btn:visible:enabled').first().click()
    }
    await frame.waitForFunction(()=>window.probe?.receipt!==undefined,null,{timeout:live?135000:18000})
    await frame.waitForTimeout(500)
    const result=await frame.evaluate(()=>window.probe)
    console.log(kind,prompt,'readonly',result.receipt.readOnly,'calls',result.receipt.calls,'changes',result.receipt.changes,'errors',result.receipt.errors)
    return result
  }
}

async function snapshot(frame,kind){
  if(kind==='docs')return frame.locator('.ProseMirror').first().evaluate(el=>el.editor.state.doc.toJSON())
  if(kind==='sheets')return frame.evaluate(()=>{
    const wb=window.__genofficeDebug.univerAPI.getActiveWorkbook()
    return wb.getSheets().map(s=>[s.getSheetId(),s.getRange('A1:D5').getValues(),s.getRange('A1:D5').getFormulas()])
  })
  return frame.locator('.notes-pane textarea').inputValue()
}

async function wordReview(frame,ask){
  const editor=frame.locator('.ProseMirror').first()
  await editor.evaluate(el=>{
    const {schema,tr}=el.editor.state
    const row=schema.nodes.docParagraph.create(null,[
      schema.text('保留原文'),
      schema.text('三天',[schema.marks.del.create({author:'测试甲',date:'2026-01-10T08:00:00Z',id:'3'})]),
      schema.text('五天',[schema.marks.ins.create({author:'测试乙',date:'2026-01-12T08:00:00Z',id:'4'})])])
    el.editor.view.dispatch(tr.replaceWith(0,tr.doc.content.size,row))
    el.editor.commands.setTextSelection(1)
  })
  await frame.waitForTimeout(500)
  const before=await snapshot(frame,'docs')
  await frame.getByText('审阅',{exact:true}).first().click()
  const result=await ask('AI 总结修订',[{name:'read_revisions',input:{}}],'第 1 章已删除三天，已插入五天。',()=>frame.locator('button.rb-big').filter({hasText:'AI 总结修订'}).first().click())
  assert.ok(result.offers[0].includes('read_revisions'))
  assert.ok(result.revisionDetail,'Both dates, authors and tracked texts must reach the model')
  assert.equal(result.receipt.errors,0)
  assert.equal(result.receipt.changes,0)
  assert.ok(result.receipt.readOnly)
  const summary=await frame.locator('.ai-msg-assistant').last().innerText()
  if(result.live){
    assert.ok(['测试甲','测试乙','三天','五天'].every(s=>summary.includes(s)))
    console.log('PASS MiMo revision tool, both authors and text visible in the read-only answer')
  }else assert.match(summary,/第 1 章已删除三天/)
  await frame.getByText('开始',{exact:true}).first().click()
  const fail=await ask('AI 总结',[{name:'replace_blocks',input:{startBlockIndex:0,endBlockIndex:0,html:'<p>越权</p>'}}],'本次没有修改。',()=>frame.locator('.ai-entry').filter({hasText:'AI 总结'}).first().click())
  assert.ok(fail.receipt.readOnly)
  assert.ok(!fail.offers[0].includes('replace_blocks'))
  assert.equal(fail.receipt.changes,0)
  assert.deepEqual(await snapshot(frame,'docs'),before)
  await editor.evaluate(el=>el.editor.commands.setTextSelection({from:1,to:5}))
  await frame.waitForTimeout(350)
  const selection=await ask('总结修订',[{name:'replace_selection',input:{html:'误改'}}])
  assert.ok(!selection.offers[0].includes('replace_selection'))
  assert.deepEqual(await snapshot(frame,'docs'),before)
  await editor.evaluate(el=>el.editor.commands.setTextSelection(1))
  await frame.waitForTimeout(350)
  const added=await ask('请添加批注，询问期限。',[{name:'add_comment',input:{blockIndex:0,text:'保留原文',comment:'是否需要说明期限？'}}])
  assert.equal(added.receipt.changes,1)
  await frame.getByText('审阅',{exact:true}).first().click()
  const annotated=await snapshot(frame,'docs')
  const comments=await ask('AI 处理批注',[
    {name:'read_comments',input:{}},
    {name:'replace_blocks',input:{startBlockIndex:0,endBlockIndex:0,html:'<p>越权回答</p>'}},
  ],'此处是提问。',()=>frame.locator('button.rb-big').filter({hasText:'AI 处理批注'}).first().click())
  for(const tool of ['read_comments','reply_comment','resolve_comment','replace_blocks'])assert.ok(comments.offers[0].includes(tool),tool)
  assert.equal(comments.receipt.errors,1)
  assert.equal(comments.receipt.changes,0)
  assert.deepEqual(await snapshot(frame,'docs'),annotated)
  await frame.getByText('开始',{exact:true}).first().click()
  await editor.evaluate(el=>{
    const {schema,tr}=el.editor.state
    const row=schema.nodes.docParagraph.create(null,[schema.text('KeepAllThree')])
    el.editor.view.dispatch(tr.replaceWith(0,tr.doc.content.size,row))
    el.editor.commands.setTextSelection(1)
  })
  await frame.waitForTimeout(400)
  const format=await ask('AI 排版',[{name:'apply_ops',input:{ops:[{op:'setFont',target:{scope:'document'},bold:true}]}}],'已调整加粗。',()=>frame.locator('.ai-entry').filter({hasText:'AI 排版'}).first().click())
  assert.equal(format.receipt.changes,1)
  assert.ok(!format.offers[0].includes('replace_blocks'))
  assert.equal(await editor.evaluate(el=>el.editor.state.doc.textContent),'KeepAllThree')
  assert.ok(await editor.evaluate(el=>el.editor.state.doc.firstChild.firstChild.marks.some(m=>m.type.name==='bold')))
  console.log('PASS original ribbon actions, selection and text-preserving layout')
}

export async function verifyAuthority(page){
  const out=resolve(import.meta.dirname,'../.evidence')
  const prefix='authority-'+randomUUID()
  const click=fileAction(page),status=page.locator('.zx-status')
  const clean=status.getByText('已保存',{exact:true}),dirty=status.getByText('未保存',{exact:true})
  for(const [kind,ext] of [['docs','docx'],['sheets','xlsx'],['slides','pptx']]){
    await createFile(page,kind)
    await page.waitForSelector('.zx-status fieldset:enabled')
    const frame=await (await page.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    const ask=await connect(frame,kind)
    let edit,request
    if(kind==='docs'){
      await wordReview(frame,ask)
      request='在第一段后插入一段 OfficeToolWrite，请直接写入正文。'
      edit={name:'insert_content',input:{afterBlockIndex:0,html:'<p>OfficeToolWrite</p>'}}
    }else if(kind==='sheets'){
      await frame.waitForFunction(()=>window.__genofficeDebug?.univerAPI?.getActiveWorkbook()?.getActiveSheet())
      const sheetId=await frame.evaluate(()=>{
        const sheet=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        sheet.getRange('A1').setValue(123)
        return sheet.getSheetId()
      })
      edit={name:'propose_operations',input:{summary:'核对 C3',operations:[{op:'set_cell',sheetId,address:'C3',value:79}]}}
      request='请将 C3 改为 79，其他单元格不变。'
    }else{
      const notes=frame.locator('.notes-pane textarea')
      await notes.fill('KeepAllThree')
      await notes.blur()
      edit={name:'apply_ops',input:{ops:[{op:'setNotes',target:{slide:0},text:'OfficeToolWrite'}]}}
      request='请直接把第一页的演讲备注改为 OfficeToolWrite，不修改页面正文。'
    }
    await dirty.waitFor()
    const target=join(out,prefix+'.'+ext)
    await Promise.all([click('另存为'),nativePicker(target)])
    await clean.waitFor()
    await page.waitForTimeout(850)
    const original=await readFile(target)
    const before=await snapshot(frame,kind)
    if(kind==='sheets'){
      const nav=await ask('请定位到 B3，不要修改数据。',[{name:'select_range',input:{range:'B3'}}],'已定位到 B3。')
      assert.ok(nav.receipt.readOnly)
      assert.equal(nav.receipt.errors,0)
      assert.equal(nav.receipt.changes,0)
      assert.equal(await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getActiveRange().getA1Notation()),'B3')
      assert.deepEqual(await snapshot(frame,kind),before)
      assert.ok(await clean.isVisible())
    }
    const report='原文包含“已更新数据”。'
    const read=await ask('请只分析当前内容，不要修改文件。',[],report)
    assert.ok(read.receipt.readOnly)
    assert.equal(read.receipt.changes,0)
    const message=await frame.locator('body').innerText()
    assert.ok(message.includes(report),message.slice(-320))
    const denied=await ask('请勿修改文件，只总结已有内容。',[edit],report)
    assert.ok(denied.receipt.readOnly)
    assert.equal(denied.receipt.changes,0)
    assert.ok(!denied.offers[0].includes(edit.name))
    assert.ok(denied.receipt.errors>0)
    assert.deepEqual(await snapshot(frame,kind),before)
    assert.deepEqual(await readFile(target),original)
    assert.ok(await clean.isVisible())
    const rejection=(await frame.locator('body').innerText()).split('请勿修改文件，只总结已有内容。').at(-1)
    assert.match(rejection,/未修改/)
    assert.ok(rejection.includes(report),rejection)
    assert.doesNotMatch(rejection,/核对编辑器中的实际修改/)
    console.log('PASS read-only rejects actual write request, editor and file unchanged',kind)
    const yes=await ask(request,[edit],'提交完成。')
    assert.ok(yes.offers[0].includes(edit.name),String(yes.offers[0]))
    assert.equal(yes.receipt.errors,0)
    assert.equal(yes.receipt.changes,1)
    await dirty.waitFor({timeout:12000})
    const after=await snapshot(frame,kind)
    if(kind==='sheets'){
      const expected=structuredClone(before)
      expected[0][1][2][2]=79
      assert.deepEqual(after,expected)
    }else if(kind==='slides')assert.equal(after,'OfficeToolWrite')
    else assert.equal(await frame.locator('.ProseMirror').first().evaluate(el=>el.editor.state.doc.textContent),'KeepAllThreeOfficeToolWrite')
    await page.waitForSelector('.zx-status fieldset:enabled')
    await click('保存')
    await clean.waitFor()
    await checkWrite(target,kind,false)
    if(kind==='slides')await verifySlideBody(original,target)
    await goHome(page)
  }
  console.log('PASS three-editor authority',prefix)
}
