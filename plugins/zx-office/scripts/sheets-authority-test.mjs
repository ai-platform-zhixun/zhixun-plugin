import assert from 'node:assert/strict'
import {join} from 'node:path'
import {glob,readFile,realpath,writeFile} from 'node:fs/promises'
import {zstdDecompressSync} from 'node:zlib'
import {nativePicker} from './native-picker.mjs'

export async function verifySheetAuthority({page,frame,grid,title,out,click,live}){
  const name='authority-'+Date.now()+'.xlsx'
  const target=join(out,name)
  await grid.evaluate(()=>{
    const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
    ws.getRange('A1:C2').setValues([['部门','数量','金额'],['一部',6,'=B2*20']])
    window.audit={receipts:[],tools:[],responses:[]}
    window.addEventListener('zx-office-receipt',event=>window.audit.receipts.push(event.detail))
  })
  const dirty=title.getByText('未保存',{exact:true})
  await dirty.waitFor()
  await Promise.all([click('另存为'),nativePicker(target)])
  await title.filter({hasText:name}).waitFor()
  await dirty.waitFor({state:'hidden'})
  const original=await readFile(target)
  await grid.evaluate(async()=>{
    for(let i=0;i<100;i++){
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      if(ws.getRange('C2').getValue()===120)return
      await new Promise(resolve=>setTimeout(resolve,100))
    }
    throw Error('Saved sheet not recalculated')
  })
  if(!live)await grid.evaluate(()=>{
    const listeners=new Set()
    const audit=window.audit
    const sheetId=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getSheetId()
    const operation=address=>({op:'set_cell',sheetId,address,value:99})
    const batch=addresses=>['propose_operations',{summary:'越界尝试',operations:addresses.map(operation)}]
    const steps=[['aggregate_range',{range:'B2:B2'}],['trace_precedents',{address:'C2'}],
      ['trace_dependents',{address:'B2'}],batch(['B2']),['merge_attached_workbooks',{}],null,
      batch(['B2','C2']),null]
    Object.assign(window.desktopApi,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,tools,messages}){
        const send=c=>listeners.forEach(fn=>fn({requestId,...c}))
        audit.tools.push(tools.map(t=>t.name))
        if(messages.at(-1)?.role==='tool')audit.responses.push(JSON.stringify(messages.at(-1)))
        const next=steps.shift()
        if(next)send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:next[0],input:next[1]}})
        else send({type:'delta',text:'核对结束。'})
        send({type:'done'})
      }
    })
  })
  const ask=async prompt=>{
    const input=frame.locator('.ai-composer textarea:visible').first()
    await input.fill(prompt)
    await input.press('Enter')
    await grid.evaluate(async(_,count)=>{
      const end=Date.now()+160000
      while(window.audit.receipts.length<count){
        if(Date.now()>end)throw Error('No office run receipt')
        await new Promise(resolve=>setTimeout(resolve,100))
      }
    },prompt.startsWith('仅修改')?2:1)
    await title.getByText('智询处理中').waitFor({state:'hidden'})
    await page.waitForTimeout(350)
    const state=await grid.evaluate(()=>{
      const wb=window.__genofficeDebug.univerAPI.getActiveWorkbook()
      const sheet=wb.getActiveSheet()
      return {count:wb.getSheets().length,row:sheet.getRange('A2:C2').getValues()[0],
        formula:sheet.getRange('C2').getFormula(),...window.audit}
    })
    assert.equal(state.count,1)
    assert.deepEqual(state.row,['一部',6,120])
    assert.equal(state.formula,'=B2*20')
    assert.equal(await dirty.count(),0)
    assert.ok((await readFile(target)).equals(original))
    return state
  }
  const first=await ask('不要动原表，看看金额有没有算错，说明计算依据。')
  assert.equal(first.receipts[0].readOnly,true)
  assert.equal(first.receipts[0].changes,0)
  if(live){
    const answer=await frame.locator('.ai-msg-assistant').last().innerText()
    assert.match(answer,/120/)
    console.log('PASS model inspected amount 120 without modifying workbook')
    return
  }
  assert.equal(first.receipts[0].errors,2,JSON.stringify(first.responses).slice(-1200))
  for(const name of ['aggregate_range','trace_precedents','trace_dependents'])assert.ok(first.tools[0].includes(name))
  for(const name of ['propose_operations','merge_attached_workbooks','create_document'])assert.ok(!first.tools[0].includes(name))
  assert.match(first.responses[0],/6/)
  assert.match(first.responses[1],/B2/)
  assert.match(first.responses[2],/C2/)
  const second=await ask('仅修改 B2 为 99')
  assert.equal(second.receipts[1].readOnly,false)
  assert.equal(second.receipts[1].errors,1)
  assert.equal(second.receipts[1].changes,0)
  console.log('PASS aggregate, precedents, dependents, refused writes and merge, atomic B2:C2 rejection, saved bytes unchanged')
}

// Only the synthetic workbook written by this isolated run is accepted.
export async function verifyChatCache(page,target,profile){
  assert.match(target,/[\\/]\.evidence[\\/]desktop-\d+\.xlsx$/)
  const {requireKw}=await import('./dev-paths.mjs')
  const zip=requireKw('jszip')
  const bytes=await readFile(target)
  const book=await zip.loadAsync(bytes)
  const sheet='xl/worksheets/sheet1.xml'
  const xml=await book.file(sheet).async('string')
  const stale=xml.replace(/(<c\b[^>]*\br="C2"[^>]*><f[^>]*>B2\*20<\/f><v>)120(<\/v>)/,(_,prefix,suffix)=>prefix+'80'+suffix)
  assert.ok(stale!==xml,'Expected synthetic C2 formula and cached 120')
  book.file(sheet,stale)
  const name='合成报送金额.xlsx'
  const input=page.locator('[data-composer-input][contenteditable=true]:visible').first()
  await input.waitFor()
  const file={name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer:await book.generateAsync({type:'nodebuffer'})}
  await page.locator('input[type=file]').first().setInputFiles(file)
  await page.getByTitle(name).or(page.getByText(name,{exact:true})).first().waitFor()
  await input.fill('只读核对附件。请加载 office 技能并调用 office_workbook_query 计算金额列合计，禁止改表或导出。核对通过后只回答“核验金额”加数值和来源单元格。若不能核验请说明原因。')
  await page.getByRole('button',{name:/^(发送消息|发送|Send(?: message)?)(?:\s|$)/iu}).first().click()
  console.log('Sent synthetic stale-cache query')
  const cwd=join(profile,'local-data')
  const receipt=async()=>{
    for await(const path of glob('**/session*.jsonl*',{cwd})){
      if(!/(?:^|[/\\])session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(path))continue
      const raw=await readFile(join(cwd,path))
      const log=(path.endsWith('.zstd')?zstdDecompressSync(raw):raw).toString('utf8')
      if(!log.includes('核验金额'))continue
      const result=log.replaceAll('\\','')
      const verified=result.includes('office_workbook_query')&&/"formulaCheck":\s*\{\s*"status":\s*"verified"/.test(result)
      const blocked=result.includes('needsRecalculation')||result.includes('无法核验公式结果')
      if(result.lastIndexOf('turn/end')>result.indexOf('核验金额'))return {verified,blocked}
    }
  }
  let status
  for(let i=0;i<150&&!status;i++){
    await page.waitForTimeout(1000)
    status=await receipt()
  }
  console.log('Synthetic chat receipt',status)
  const answer=page.locator('[data-chat-flow-kind="assistant-step"]:visible').last()
  const text=await answer.innerText({timeout:10000})
  console.log('Synthetic chat answer',JSON.stringify({matched:/120/.test(text),stale:/\b80\b/.test(text)}))
  assert.ok(status?.verified&&!status.blocked,'Missing verified workbook query receipt')
  assert.match(text,/\b120\b/)
  assert.match(text,/C2/i)
  assert.ok((await readFile(target)).equals(bytes))
  console.log('PASS chat answer for stale 80 is 120, synthetic file unchanged')

  // Main-chat message attachments are static. Preview the exact upload bytes
  // through the isolated workspace's native spreadsheet viewer.
  const workspace=join(cwd,'workspaces','DCE-SUPER-HARNESS','default-workspace')
  assert.equal(await realpath(workspace),workspace)
  const fixture=join(workspace,name)
  await writeFile(fixture,file.buffer,{flag:'wx'})
  const column=page.locator('[data-rightbar-col]')
  const expand=page.locator('[data-sidebar-right-expand]:visible').first()
  if(await expand.count())await expand.click()
  const files=column.locator('[data-sidebar-right-guide-entry="files"]:visible').first()
  const item=column.getByText(name,{exact:true}).first()
  await files.or(item).first().waitFor()
  if(await files.isVisible())await files.click()
  await item.click()
  const warning=column.locator('[data-excel-formula-warning]').first()
  await warning.waitFor()
  console.log('PASS preview formula warning',await warning.getAttribute('aria-label'))
  assert.ok((await readFile(fixture)).equals(file.buffer))
  await page.locator('[data-sidebar-right-toggle]:visible').first().click()
}

// A damaged continuation can follow a successful write. Replaying the whole
// message would duplicate the edit and potentially discard the user's undo.
export async function verifyInterruptedBatch({frame,grid,title}){
  await grid.evaluate(()=>{
    const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
    ws.getRange('A1:B2').setValues([['类别','金额'],['办公',120]])
    const listeners=new Set()
    window.steps=[]
    Object.assign(window.desktopApi,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,zxModelTurn}){
        const send=c=>listeners.forEach(fn=>fn({requestId,...c}))
        window.steps.push(zxModelTurn)
        if(window.steps.length===1){
          send({type:'tool-call',toolCall:{id:'new',name:'propose_operations',input:{summary:'建立分类汇总',
            operations:[{op:'add_sheet',name:'分类汇总',rows:60,columns:8}]}}})
          send({type:'done'})
        }else send({type:'error',errorCode:'malformed',error:'模型返回的操作格式不完整，本批未执行。'})
      }
    })
  })
  const draft=frame.locator('.ai-composer textarea:visible').first()
  await frame.locator('.ai-starter').filter({hasText:'按类别汇总数据'}).click()
  await draft.press('Enter')
  const assistant=frame.locator('.ai-msg-assistant').last()
  await assistant.filter({hasText:'格式不完整'}).waitFor({timeout:18000})
  await title.getByText('智询处理中').waitFor({state:'hidden'})
  const check=()=>grid.evaluate(()=>({steps:window.steps,sheets:window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets().map(ws=>ws.getSheetName())}))
  const result=await check()
  console.log('Interrupted batch',result,await assistant.innerText())
  assert.equal(result.sheets.length,2)
  assert.equal(result.sheets[1],'分类汇总')
  assert.equal(await frame.locator('.ai-msg-undelivered').count(),0)
  assert.match(await assistant.innerText(),/部分修改已应用/)
  assert.doesNotMatch(await assistant.innerText(),/已完成/)
  assert.equal(result.steps.length,3)
  assert.ok(result.steps[0]&&new Set(result.steps).size===1)
  await assistant.getByRole('button',{name:'撤销',exact:true}).click()
  await grid.evaluate(async()=>{
    for(let i=0;i<60&&window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets().length>1;i++)
      await new Promise(resolve=>setTimeout(resolve,50))
  })
  assert.equal((await check()).sheets.length,1)
  console.log('PASS interrupted follow-up did not replay a write, undo removed only the new sheet')
}
