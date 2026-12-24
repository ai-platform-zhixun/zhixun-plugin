import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {basename,join} from 'node:path'
import {fileAction} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

export async function verifyWordFont(page,out){
  const file=fileAction(page)
  await file('新建 Word 文档')
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const dock=frame.locator('.ai-dock')
  const track=dock.locator('.ai-track-btn')
  await track.waitFor()
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  const selected='本月核对20份数据，保留100项记录。'.repeat(13).slice(0,234)
  assert.equal(selected.length,234)
  await editor.evaluate((el,text)=>{
    const {schema,tr}=el.editor.state
    const old=schema.marks.docTextStyle.create({font:'宋体',eastAsiaFont:'宋体',sizeHalfPoints:28})
    const row=schema.nodes.docParagraph.create(null,[
      schema.text('前文'+text.slice(0,8),[old]),
      schema.text(text.slice(8,20),[old,schema.marks.bold.create()]),
      schema.text(text.slice(20)+'后文',[old])
    ])
    el.editor.view.dispatch(tr.replaceWith(0,tr.doc.content.size,row))
    window.fontRequests=0
    const listeners=new Set()
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStreamCancel(){},
      async aiStream({requestId}){
        window.fontRequests++
        const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
        if(window.fontRequests===1){
          send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'replace_selection',input:{html:text}}})
          send({type:'done',stopReason:'tool_calls'})
        }else send({type:'done',stopReason:'stop'})
      }
    })
    el.editor.commands.setTextSelection({from:3,to:3+text.length})
  },selected)
  const send=async text=>{
    await frame.getByLabel('本次参考范围').waitFor()
    const input=dock.locator('textarea:visible').first()
    const i=await dock.locator('.ai-msg-user').count()
    await input.fill(text)
    await input.press('Enter')
    await dock.locator('.ai-msg-user').nth(i).waitFor()
    await page.waitForTimeout(500)
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
    const reply=await dock.locator('.ai-msg-assistant').last().innerText()
    console.log(text,reply.slice(0,80))
    return reply
  }
  const inspect=()=>editor.evaluate(el=>{
    const text=[],fonts=[],bold=[],sizes=[],revisions=[]
    el.editor.state.doc.descendants(n=>{
      if(!n.isText)return
      const style=n.marks.find(m=>m.type.name==='docTextStyle')?.attrs
      for(const c of n.text){
        text.push(c)
        fonts.push(style?.eastAsiaFont??style?.font)
        sizes.push(style?.sizeHalfPoints??null)
        bold.push(n.marks.some(m=>m.type.name==='bold'))
        revisions.push(n.marks.find(m=>m.type.name==='rprChange')?.attrs.author)
      }
    })
    return {text:text.join(''),fonts,bold,sizes,revisions}
  })
  const before=await inspect()
  const reply=await send('调整字体为仿宋')
  assert.match(reply,/仿宋.*未保存/)
  const expected={...before,fonts:before.fonts.slice().fill('仿宋',2,236)}
  assert.deepEqual(await inspect(),expected)
  assert.match(await send('调整字体为仿宋'),/已是|已经是/)
  assert.equal(await editor.evaluate(()=>window.fontRequests),0)
  await editor.evaluate(el=>el.editor.commands.undo())
  assert.deepEqual(await inspect(),before)
  await editor.evaluate(el=>el.editor.commands.redo())
  assert.deepEqual(await inspect(),expected)
  const path=join(out,'word-font-'+randomUUID()+'.docx')
  await Promise.all([file('另存为'),nativePicker(path)])
  await page.locator('.zx-status').getByText(basename(path),{exact:false}).first().waitFor()
  await page.waitForTimeout(900)
  await file('文档首页')
  await file('新建 Word 文档')
  await file('文档首页')
  await Promise.all([file('打开本地文件'),nativePicker(path)])
  await page.locator('.zx-status').getByText(basename(path),{exact:false}).first().waitFor()
  assert.deepEqual(await inspect(),expected)
  console.log('PASS 234 chars, no model, preserved boundaries, size and bold, save and reopen',basename(path))
  await editor.evaluate(el=>el.editor.commands.setTextSelection({from:3,to:237}))
  if(await track.getAttribute('aria-pressed')!=='true')await track.click()
  assert.match(await send('把选中文字的字体改为黑体'),/黑体.*修订/)
  assert.deepEqual(await inspect(),{...expected,fonts:expected.fonts.slice().fill('黑体',2,236),revisions:expected.revisions.slice().fill('智询',2,236)})
  console.log('PASS selection format revisions')
  await editor.evaluate(el=>el.editor.commands.setTextSelection({from:3,to:237}))
  assert.match(await send('调整字体为楷体'),/未修改/)
  assert.deepEqual((await inspect()).fonts,expected.fonts.slice().fill('黑体',2,236))
  console.log('PASS refusal on existing revision')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  await frame.locator('.ai-track-btn[aria-pressed=false]').waitFor()
  await editor.evaluate(async el=>{
    for(let i=0;i<60&&el.editor.storage.trackChanges.enabled;i++)await new Promise(requestAnimationFrame)
  })
  await editor.evaluate(el=>{
    if(el.editor.storage.trackChanges.enabled)throw Error('Disable tracking before seeding plain paragraphs')
    const {schema,tr}=el.editor.state
    const rows=['前文同句','同句同句','同句后文'].map(text=>schema.nodes.docParagraph.create(null,[schema.text(text)]))
    el.editor.view.dispatch(tr.replaceWith(0,tr.doc.content.size,rows))
    el.editor.commands.setTextSelection({from:3,to:15})
  })
  await page.waitForTimeout(350)
  const multi=await inspect()
  assert.match(await send('调整字体为仿宋'),/仿宋.*未保存/)
  assert.deepEqual(await inspect(),{...multi,fonts:multi.fonts.slice().fill('仿宋',2,10)})
  console.log('PASS partial first and last paragraphs, repeated text')
}
