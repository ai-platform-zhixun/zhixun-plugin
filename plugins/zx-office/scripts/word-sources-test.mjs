import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {readFile,copyFile,unlink} from 'node:fs/promises'
import {basename,join} from 'node:path'
import {fileAction,goHome} from './office-actions.mjs'
import {observeWordStream} from './word-author-test.mjs'
import {nativePicker} from './native-picker.mjs'

const digest=async path=>createHash('sha256').update(await readFile(path)).digest('hex')

async function replayEvidence(editor,interruptFirst=false){
  await editor.evaluate((_,interrupt)=>{
    const listeners=new Set()
    window.desktop.onAiStream=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
    window.desktop.aiStream=async({requestId,tools,system,messages})=>{
      const {原句,材料}=JSON.parse(messages[0].text)
      const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
      window.audit??=[]
      window.audit.push({one:messages.length===1,tools:tools.length,rules:system.includes('汇报材料仅能证明汇报内容')})
      let answer={text:原句}
      if(材料){
        if(interrupt){
          interrupt=false
          send({type:'delta',text:'{"status":'})
          send({type:'error',error:'合成中断'})
          return
        }
        const application=材料.find(m=>m.用途==='申请')
        const records=材料.filter(m=>m.用途==='会议记录')
        answer={status:records.length>1?'conflict':原句.includes('按申请范围')?'difference':'consistent',proposal:application.片段[2].id,
          decision:records[0]?.片段.find(p=>p.text.startsWith('主持人总结'))?.id??''}
      }
      send({type:'delta',text:JSON.stringify(answer)})
      send({type:'done',stopReason:'stop'})
    }
  },interruptFirst)
}

async function dropFiles(editor,files){
  await editor.evaluate((el,items)=>{
    const dataTransfer=new DataTransfer()
    for(const {name,bytes} of items)dataTransfer.items.add(new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],name))
    el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
  },files)
}

async function openManuscript(page,source,replay){
  await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(source)])
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  await editor.getByText('星桥组件验证事项讨论稿').first().waitFor({timeout:45000})
  if(replay){
    await replayEvidence(editor)
    // The home harness has no session host. Browser drops have no persistent tickets.
    await editor.evaluate(()=>{
      const api=window.desktop,history=api.zxHistory
      api.zxHistory=req=>req.op==='sources-bind'&&!req.workspace&&!req.ids.length?Promise.resolve(true):history(req)
    })
  }
  return {frame,editor}
}

export async function verifyWordManuscript({page,source,files,out,selectText,replay}){
  const {frame,editor}=await openManuscript(page,source,replay)
  const before='会议听取了项目组汇报。'
  const sentence='会议同意按申请范围上线。'
  const corrected='会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。'
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  // Markup view contains both sides of a replacement. Compare the two
  // readings without accepting the pending change in the editor.
  const reading=hide=>editor.evaluate((el,hide)=>{
    const blocks=[]
    el.editor.state.doc.descendants(node=>{
      if(!node.isTextblock)return
      let text=''
      node.forEach(run=>{if(!run.marks.some(m=>m.type.name===hide))text+=run.textContent})
      blocks.push(text)
      return false
    })
    return blocks.join('\n')
  },hide)
  const original=await reading('del')
  const checkRevision=async()=>{
    assert.equal(await reading('del'),expected)
    assert.equal(await reading('ins'),original)
  }
  assert.equal(original.split(sentence).length,3)
  const expected=original.replace(before+sentence,before+corrected)
  assert.notEqual(expected,original)
  await dropFiles(editor,await Promise.all(files.map(async path=>({name:basename(path),bytes:(await readFile(path)).toString('base64')}))))
  await frame.locator('.ai-attachment-card').nth(1).waitFor()
  const card=frame.locator('.zx-evidence')
  for(const text of [before+sentence,sentence]){
    await selectText(editor,text,true)
    await frame.locator('.zx-ask-group').getByText('核对依据').click()
    await card.waitFor()
    await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
    assert.equal(await reading('del'),original)
    console.log('Manuscript status',await card.locator('strong').innerText())
    if(text!==sentence){
      assert.equal(await card.getByText('采用').count(),0)
      await card.getByRole('button',{name:/忽略|关闭/}).click()
    }
  }
  await card.getByText('采用').click()
  await checkRevision()
  await page.keyboard.press('Control+z')
  assert.equal(await reading('del'),original)
  await page.keyboard.press('Control+y')
  await checkRevision()
  const saved=join(out,'manuscript-'+randomUUID()+'.docx')
  await Promise.all([fileAction(page)('另存为'),nativePicker(saved)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  const sha=await digest(saved)
  await goHome(page)
  await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(saved)])
  await editor.locator('.doc-ins').first().waitFor()
  await checkRevision()
  assert.equal(await digest(saved),sha)
  console.log('PASS manuscript, mixed styles protected, second occurrence only, undo, redo, reopen',basename(saved),sha)
}

export async function verifyWordBoundaries({page,frame,editor,selectText,out,files,replay}){
  await editor.click()
  assert.equal(await frame.locator('.zx-minutes').count(),0)
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  const original='暂不同意甲组于周五上线 3 个系统'
  const accurate='会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。'
  const incorrect='会议同意按申请范围上线。'
  const draft=original+'。'+accurate+incorrect
  await observeWordStream(editor,replay)
  await page.keyboard.insertText(draft)
  await editor.getByText(draft,{exact:false}).first().waitFor()
  const before=await editor.innerText()
  if(!replay&&process.argv.includes('--word-mimo-pro')){
    const {selectWordTestModel}=await import('./model-test.mjs')
    await selectWordTestModel(frame,'MiMo-V2.6-Pro')
  }
  const audit=()=>editor.evaluate(()=>window.audit)
  const composer=frame.locator('.ai-dock textarea:visible').first()
  await composer.fill('请局部润色这段话。')
  await composer.press('Enter')
  await frame.getByText('请先选中要修改的文字。').first().waitFor()
  assert.equal((await audit()).length,0)
  await composer.fill('')
  console.log('PASS local request with no selection kept out of model')
  if(replay)await replayEvidence(editor,true)
  const card=frame.locator('.zx-evidence')
  const adopt=card.getByRole('button',{name:'采用'})
  const ask=async(text,action)=>{
    const start=performance.now()
    const calls=(await audit()).length
    await selectText(editor,text)
    await frame.locator('.zx-ask-group').getByRole('button',{name:action,exact:true}).click()
    await card.waitFor()
    await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
    let status=await card.locator('strong').innerText()
    console.log('First response',action,status,Math.round(performance.now()-start)+'ms','calls',(await audit()).length-calls)
    if(action==='核对依据')assert.ok(status.includes('仅核对长材料中的关键片段'))
    if(/失败|未收到|中断/.test(status)){
      assert.equal(await editor.innerText(),before)
      assert.equal(await adopt.count(),0)
      if(replay&&action==='核对依据'){
        assert.match(status,/中断.*本地/)
        assert.equal(await card.locator('mark').count(),2)
      }
      const count=(await audit()).length
      await card.getByRole('button',{name:'重试'}).click()
      await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
      status=await card.locator('strong').innerText()
      console.log('Explicit retry',action,status)
      assert.equal((await audit()).length,count+1)
    }
    assert.doesNotMatch(status,/失败|未收到|中断/)
    assert.equal(await editor.innerText(),before)
    const row=(await audit()).at(-1)
    assert.ok(row.one&&!row.rules&&!row.tools)
  }
  for(const action of ['润色','压缩']){
    await ask(original,action)
    if(await adopt.count()){
      const candidate=await card.locator('p').last().innerText()
      for(const token of ['暂不','同意','甲组','周五','3','系统'])assert.ok(candidate.includes(token))
    }
    await card.getByText('忽略').click()
  }
  console.log('PASS no-material language actions, actor, date, quantity, negative and no write')
  const bytes=await Promise.all(files.map(path=>readFile(path)))
  const long=Buffer.from(bytes[1].toString().replace('主持人总结','会议开场。'.repeat(10000)+'\n主持人总结'))
  const data=[bytes[0],long,bytes[2]].map((b,i)=>({name:basename(files[i]),bytes:b.toString('base64')}))
  const chips=frame.locator('.ai-attachment-card')
  const drop=async order=>{
    await dropFiles(editor,order.map(i=>data[i]))
    await chips.nth(new Set(order).size-1).waitFor()
    assert.equal(await chips.count(),new Set(order).size)
  }
  const remove=async()=>{
    for(let n=await chips.count();n>0;n--){
      await chips.last().locator('.ai-attachment-thumb-remove').click()
      await chips.nth(n-1).waitFor({state:'detached'})
    }
  }
  for(const order of [[0,1,2,0],[0,2,1]]){
    await drop(order)
    await ask(incorrect,'核对依据')
    assert.equal(await adopt.count(),0)
    assert.equal(await card.locator('summary').count(),2)
    for(const source of await card.locator('summary').all())await source.click()
    const quotes=await card.locator('mark:visible').allTextContents()
    for(const n of ['2 个系统','3 个系统'])assert.ok(quotes.some(q=>q.includes(n)&&q.includes('星桥')))
    assert.ok((await card.innerText()).includes('第 5 行'))
    if(order.length===4)await card.screenshot({path:join(out,'author-conflict.png')})
    await card.getByText('忽略').click()
    await remove()
  }
  console.log('PASS 50000-character filler, both record orders, deduplication, two original sources, no adoption')
  await drop([0,1])
  await ask(accurate,'核对依据')
  assert.equal(await adopt.count(),0)
  assert.match(await card.innerText(),/未发现差异/)
  assert.equal(await card.locator('summary').count(),2)
  await card.getByText('忽略').click()
  assert.equal(await editor.innerText(),before)
  console.log('PASS correct source-supported decision left unchanged')
  if(!replay){
    const path=join(out,'boundaries-'+randomUUID()+'.docx')
    await Promise.all([fileAction(page)('另存为'),nativePicker(path)])
    await page.locator('.zx-status').getByText(basename(path),{exact:false}).first().waitFor()
    const saved=await digest(path)
    await fileAction(page)('新建')
    await goHome(page)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(path)])
    await editor.getByText(incorrect,{exact:false}).first().waitFor()
    assert.equal(await editor.innerText(),before)
    assert.equal(await chips.count(),0)
    assert.equal(await digest(path),saved)
    console.log('PASS unchanged manuscript reopened without temporary drops',basename(path),saved)
  }
}

export async function repeatWordChecks({page,source,files,out,selectText,replay}){
  const data=await Promise.all(files.map(async path=>({name:basename(path),bytes:(await readFile(path)).toString('base64')})))
  const groups={A:['A','A','A'],AB:['AB','BA','AB'],ABC:['ABC','BCA','CAB'],ABD:['ABD','BDA','DAB']}
  const paths=[],failures=[]
  try{
    for(const [group,orders] of Object.entries(groups))for(const [i,order] of orders.entries()){
      const copy=join(out,'repeat-'+randomUUID()+'.docx')
      await copyFile(source,copy)
      paths.push(copy)
      const {frame,editor}=await openManuscript(page,copy,replay)
      if(!replay&&process.argv.includes('--word-mimo-pro')){
        const {selectWordTestModel}=await import('./model-test.mjs')
        await selectWordTestModel(frame,'MiMo-V2.6-Pro')
        console.log('Word model-MiMo-V2.6-Pro',group,i+1)
      }
      const original=await editor.innerText()
      const chips=frame.locator('.ai-attachment-card')
      assert.equal(await chips.count(),0)
      await editor.evaluate(()=>{
        const api=window.desktop,stream=api.aiStream
        const timings=new Map()
        const detach=api.onAiStream(chunk=>{
          const probe=timings.get(chunk.requestId)
          if(!probe)return
          const {row}=probe
          if(chunk.type==='delta'){
            row.firstMs??=Math.round(performance.now()-probe.start)
            row.chars+=chunk.text.length
            if(row.chars<=4096)probe.text+=chunk.text
          }
          if(chunk.type==='done'||chunk.type==='error'){
            row.end=chunk.stopReason||chunk.type
            if(chunk.type==='done'&&row.chars<=4096){
              try{
                const reply=JSON.parse(probe.text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))
                const input=JSON.parse(probe.input)
                row.refs=['proposal','decision'].map((key,i)=>!reply[key]?'empty':
                  input[i?'同议题总结编号':'申请数量片段编号']?.includes(reply[key])?'matched':'other')
              }catch{row.refs='invalid'}
            }
            timings.delete(chunk.requestId)
          }
        })
        // A live workbench can keep the same iframe across multiple documents.
        const inputs=[]
        window.finishAudit=()=>{
          detach()
          api.aiStream=stream
          delete window.finishAudit
          return inputs
        }
        api.aiStream=req=>{
          const {messages,tools}=req
          inputs.push({selectedOnly:messages.length===1&&!/OLD-718|云帆组件|请项目组跟踪|听取了项目组/.test(messages[0].text),
            readOnly:!req.zxRun&&!tools.length})
          const row=inputs.at(-1)
          row.chars=0
          row.end='cancelled'
          timings.set(req.requestId,{row,input:messages[0].text,text:'',start:performance.now()})
          return stream(req)
        }
      })
      await dropFiles(editor,Array.from(order,key=>data['ABCD'.indexOf(key)]))
      await chips.nth(order.length-1).waitFor()
      await selectText(editor,'会议同意按申请范围上线。',true)
      const started=performance.now()
      await frame.locator('.zx-ask-group').getByText('核对依据').click()
      const card=frame.locator('.zx-evidence')
      await card.waitFor()
      await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
      const status=await card.locator('strong').innerText()
      const adopt=await card.getByText('采用',{exact:true}).count()
      const result=await card.innerText()
      const quotes=await card.locator('mark').allTextContents()
      const checks=group==='A'?!adopt&&status.includes('缺少'):
        group==='ABD'?!adopt&&['2 个系统','3 个系统'].every(n=>quotes.some(q=>q.includes(n))):
        adopt===1&&result.includes('会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。')
      const inputs=await editor.evaluate(()=>window.finishAudit())
      const valid=checks&&!/中断|失败/.test(status)&&inputs.length===1&&inputs[0].selectedOnly&&inputs[0].readOnly
      console.log('R03',group,i+1,order,valid?'PASS':'FAIL',status,Math.round(performance.now()-started)+'ms',JSON.stringify({checks,inputs}))
      if(!valid)failures.push(group+'-'+(i+1))
      assert.equal(await editor.innerText(),original)
      assert.equal(await digest(copy),await digest(source))
      await card.getByRole('button',{name:/忽略|关闭/}).click()
      await goHome(page)
    }
    assert.deepEqual(failures,[])
    console.log('PASS R03 twelve independent documents and first responses')
  }finally{
    for(const path of paths)await unlink(path)
  }
}
