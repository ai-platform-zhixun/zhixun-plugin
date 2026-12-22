import assert from 'node:assert/strict'
import {fileAction} from './office-actions.mjs'

export async function verifyWordEdits(page){
  await fileAction(page)('新建 Word 文档')
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const dock=frame.locator('.ai-dock')
  const track=dock.locator('.ai-track-btn')
  await editor.waitFor()
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  await editor.evaluate(el=>{
    const {schema,tr}=el.editor.state
    const rows=['保留文首。','请核队金额。','会前打印资料，会中记录待办，会后归档签字页。','保留文末。']
    el.editor.view.dispatch(tr.replaceWith(0,tr.doc.content.size,rows.map(text=>schema.nodes.docParagraph.create(null,[schema.text(text)]))))
    const listeners=new Set()
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStreamCancel(){},
      async aiStream({requestId,tools}){
        const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
        const step=window.scenario
        const names=tools.map(t=>t.name)
        step.sent.push(names)
        await new Promise(resolve=>setTimeout(resolve,160))
        if(step.emptyFirst&&step.sent.length===1){
          send({type:'done',stopReason:step.stopReason??'stop'})
          return
        }
        if(!step.html||step.sent.length>(step.emptyFirst?2:1)){
          send({type:'delta',text:step.reply??'测试结束。'})
          send({type:'done',stopReason:'stop'})
          return
        }
        const inline=names.includes('replace_selection')
        send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:inline?'replace_selection':'replace_blocks',
          input:inline?{html:step.html}:{startBlockIndex:step.at,endBlockIndex:step.at,html:step.html}}})
        send({type:'done',stopReason:'tool_calls'})
      }
    })
  })
  const send=async(prompt,step)=>{
    await editor.evaluate((el,step)=>{
      window.scenario={...step,sent:[]}
      if(step.select)el.editor.state.doc.forEach((block,pos,i)=>{
        if(i===step.at)el.editor.commands.setTextSelection({from:pos+1,to:pos+block.nodeSize-1})
      })
    },step)
    await page.waitForTimeout(400)
    const count=await dock.locator('.ai-msg-user').count()
    const input=dock.locator('textarea:visible').first()
    await input.fill(prompt)
    await input.press('Enter')
    await dock.locator('.ai-msg-user').nth(count).waitFor({timeout:8000})
    await page.waitForTimeout(450)
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached',timeout:12000})
    await page.waitForTimeout(350)
    const actual=await editor.evaluate(el=>({
      tools:window.scenario.sent[0],attempts:window.scenario.sent.length,
      text:el.editor.state.doc.content.content.map(n=>n.textContent),
      marks:el.querySelectorAll('.doc-ins,.doc-del').length
    }))
    const reply=await dock.locator('.ai-msg-assistant').last().innerText()
    console.log('Word',prompt,actual.tools?.length,reply.slice(0,45))
    return {...actual,reply}
  }
  const correction=await send('润色这句，纠正错别字，不能改变事实。',{select:true,at:1,html:'请核对金额。'})
  assert.equal(correction.text[1],'请核对金额。')
  assert.equal(correction.marks,0)
  const info=await send('只解释，不要修改正文。',{select:true,at:1,reply:'[1, 1, "请核对金额。", "replace_selection", 1, 1]'})
  assert.deepEqual(info.tools,[])
  assert.doesNotMatch(info.reply,/replace_selection/)
  const prohibited=await send('请润色，但不得改正文。',{select:true,at:1,reply:'仅提供意见。'})
  assert.deepEqual(prohibited.tools,[])
  assert.deepEqual(prohibited.text,correction.text)
  const rows=['（一）打印资料。','（二）会中记录待办。','（三）归档签字页。']
  const list=await send('将选中的一段分成三项。',{select:true,at:2,html:rows.map(s=>'<p>'+s+'</p>').join('')})
  assert.deepEqual(list.text.slice(2,5),rows)
  const edit=await send('第二条再短一些，别动另外两条。',{at:3,html:'（二）会中记待办。'})
  assert.equal(edit.tools.length,1)
  assert.deepEqual(edit.text,['保留文首。','请核对金额。',rows[0],'（二）会中记待办。',rows[2],'保留文末。'])
  const retry=await send('请把选中的句子改写得更简洁。',{select:true,at:1,html:'请核对。',emptyFirst:true})
  assert.equal(retry.attempts,2)
  assert.equal(retry.text[1],'请核对。')
  const empty=await send('请润色选中的句子。',{select:true,at:1,emptyFirst:true,reply:''})
  assert.equal(empty.attempts,2)
  assert.deepEqual(empty.text,retry.text)
  assert.match(empty.reply,/未修改/)
  const limited=await send('请润色选中原文。',{select:true,at:1,emptyFirst:true,stopReason:'max_tokens'})
  assert.equal(limited.attempts,1)
  assert.deepEqual(limited.text,retry.text)
  console.log('PASS constrained corrections, safe replies, follow-up limited to one item and one empty-turn retry')
}
