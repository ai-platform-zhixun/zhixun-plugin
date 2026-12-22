import {join} from 'node:path'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {readFile,writeFile,unlink} from 'node:fs/promises'
import {nativePicker} from './native-picker.mjs'

export async function verifySources({page,frame,grid,title,out,click,live,app}){
  const tasks=process.argv.includes('--tasks')
  const hr=tasks&&process.argv.includes('--hr')
  const staff=process.argv.includes('--staff')
  const preview=staff&&process.argv.includes('--attachment-preview')
  let dir=join(out,staff?'staff':hr?'training-e56':tasks?'tasks-e56':'attendance-e03')
  let expected=JSON.parse(await readFile(join(dir,'expected.json'),'utf8'))
  const reports=Array.from({length:5},(_,i)=>'0'+(i+1)+'-部门考勤.xlsx')
  const checkHashes=async()=>{
    for(const [name,hash] of Object.entries(expected.sha256))
      assert.equal(createHash('sha256').update(await readFile(join(dir,name))).digest('hex'),hash,name)
  }
  await checkHashes()
  await grid.evaluate((_,live)=>{
    const audit=window.sourceAudit={receipts:[],calls:[]}
    window.addEventListener('zx-office-receipt',event=>audit.receipts.push(event.detail))
    if(live)return
    const listeners=new Set()
    Object.assign(window.desktopApi,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,tools,messages}){
        const send=c=>listeners.forEach(fn=>fn({requestId,...c}))
        const next=audit.next
        if(next){
          audit.next=null
          audit.calls.push(tools.map(t=>t.name))
          send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:next.name,input:next.input}})
        }else{
          audit.unexpectedContinuation=true
          send({type:'error',error:'本地核对完成后不应再次请求模型'})
          return
        }
        send({type:'done'})
      },
    })
  },live)
  const input=frame.locator('.ai-composer textarea:visible').first()
  const attach=async names=>{
    const files=names.map(n=>join(dir,n))
    if(!live&&!preview)await grid.evaluate((_,files)=>{
      const api=window.desktopApi
      api.pickAttachments=()=>api.addAttachmentPaths(files)
    },files)
    await frame.locator('.ai-composer .ai-plus > button').first().click({timeout:5000})
    const add=frame.locator('.ai-plus-pop .ai-plus-item').first()
    await Promise.all([add.click({timeout:5000}),live||preview?nativePicker(files):Promise.resolve()])
    await frame.locator('.ai-attachments .ai-attachment-card').nth(files.length-1).waitFor({timeout:12000})
    console.log('Attached',names.length)
  }
  const ask=async(prompt,keys=null)=>{
    console.log('Start',keys==='staff'?'staff':keys==='tasks'?'tasks':keys==='finance'?'reconcile':keys?'compare':'merge')
    const start=Date.now()
    const count=await grid.evaluate((_,keys)=>{
      const audit=window.sourceAudit
      audit.next=keys==='staff'?{name:'audit_staff_records',input:{}}:keys==='tasks'?{name:'summarize_tasks',input:{}}:keys==='finance'?{name:'reconcile_receivables',input:{}}:keys?{name:'compare_attached_workbooks',input:{keys}}:{name:'merge_attached_workbooks',input:{}}
      return audit.receipts.length
    },keys)
    await input.fill(prompt)
    await input.press('Enter')
    const receipt=await grid.evaluate(async(_,i)=>{
      const until=Date.now()+180000
      while(!window.sourceAudit.receipts[i]){
        if(Date.now()>until)throw Error('No run receipt')
        await new Promise(r=>setTimeout(r,150))
      }
      return window.sourceAudit.receipts[i]
    },count)
    await title.getByText('智询处理中').waitFor({state:'hidden',timeout:35000})
    await page.waitForTimeout(450)
    const answer=await frame.locator('.ai-msg-assistant').last().innerText()
    console.log('Receipt',Date.now()-start,receipt.changes,receipt.errors,answer.slice(-590))
    if(!live)assert.equal(await grid.evaluate(()=>!!window.sourceAudit.unexpectedContinuation),false)
    return {answer,receipt}
  }
  const sheets=()=>grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets().map(s=>s.getSheetName()))
  const base=await sheets()
  const dirty=title.getByText('未保存',{exact:true})
  const undo=async()=>{
    await frame.locator('.copilot .ai-undo-btn').last().click({timeout:5000})
    for(let i=0;i<45&&(await sheets()).length>base.length;i++)await page.waitForTimeout(140)
    if((await sheets()).length!==base.length){
      const remaining=await frame.locator('.copilot .ai-undo-btn').count()
      console.log('Undo did not restore the initial sheet set',remaining,await title.innerText())
    }
    assert.deepEqual(await sheets(),base)
  }
  const save=async(prefix,names)=>{
    const name=prefix+'-'+Date.now()+'.xlsx'
    const target=join(out,name)
    const start=Date.now()
    await Promise.all([click('另存为'),nativePicker(target)])
    await title.filter({hasText:name}).waitFor({timeout:90000})
    await dirty.waitFor({state:'hidden'})
    console.log('Saved',name,Date.now()-start)
    await click('新建')
    await title.filter({hasText:name}).waitFor({state:'hidden'})
    await click('最近工作簿')
    await page.locator('dialog .zx-file').filter({hasText:name}).click()
    await title.filter({hasText:name}).waitFor({timeout:65000})
    assert.deepEqual(await sheets(),[...base,...names])
    await checkHashes()
    console.log('PASS saved and reopened',name)
  }
  if(staff){
    if(preview&&live)await checkPreviewVariants({dir,frame,page,input})
    const names=['人力核查','待核明细','培训覆盖']
    await attach(expected.files)
    const check=async write=>{
      const instruction=write?'请根据刚才三份附件生成人力核查表。':'只读进行人力核查，核对花名册与部门报送、考勤与请假出差、年度培训覆盖，列出待核数量。'
      const {answer,receipt}=await ask(instruction,'staff')
      assert.equal(receipt.errors,0)
      assert.equal(receipt.changes,Number(write))
      assert.deepEqual(await sheets(),write?[...base,...names]:base)
      for(const [key,n] of Object.entries(expected.counts))assert.match(answer,new RegExp(key+'.*待核 '+n+' 项'))
      assert.ok(answer.includes('整人未报 '+expected.labels['整人未报']+' 人'))
    }
    const panel=page.locator('[data-panel-document]')
    const open=async (area,name)=>{
      const button=frame.locator(area).getByRole('button',{name:'预览 '+name,exact:true})
      await button.click({timeout:6500})
      if(!live){
        await page.waitForFunction(name=>window.previewProbe?.name===name,name,{timeout:10000})
        assert.equal(await page.evaluate(()=>window.previewProbe.hash),expected.sha256[name])
      }else{
        await panel.locator('strong').filter({hasText:name}).waitFor({timeout:7500})
        await panel.locator('[data-pdf-page="1"] canvas, [role="alert"]').first().waitFor({timeout:48000})
        assert.equal(await panel.locator('[role="alert"]').count(),0,await panel.innerText())
        await panel.locator('[data-pdf-page="1"] canvas').first().waitFor()
        assert.ok(await panel.locator('canvas').first().evaluate(c=>c.width>0&&c.height>0))
      }
      console.log('PASS preview',area,name)
    }
    if(preview){
      await input.fill('预览附件时保留草稿')
      await open('.ai-attachments',expected.files[0])
      if(live){
        const scale=panel.getByRole('button',{name:'选择缩放比例',exact:true})
        await scale.waitFor()
        const viewport=await panel.locator('[data-document-zoom-frame]').boundingBox()
        assert.ok(viewport)
        // The host reveals its floating controls on mouse movement in the bottom 72 px.
        await page.mouse.move(viewport.x+viewport.width/2,viewport.y+viewport.height-18,{steps:8})
        const current=await scale.innerText()
        await panel.getByRole('button',{name:'放大',exact:true}).click()
        await scale.filter({hasText:current}).waitFor({state:'hidden',timeout:5000})
        console.log('PASS zoom',current,await scale.innerText())
        await panel.locator('[data-pdf-page="1"] canvas').first().waitFor()
        await panel.screenshot({path:join(out,'excel-preview-sidebar.png'),scale:'css'})
      }
      await open('.ai-attachments',expected.files[1])
      await open('.ai-attachments',expected.files[2])
      const last=frame.locator('.ai-attachments .ai-attachment-card:has(button[aria-label="预览 '+expected.files[2]+'"])')
      await last.locator('.ai-attachment-thumb-remove').click({timeout:6000})
      if(live)await panel.waitFor({state:'detached'})
      else await page.waitForFunction(()=>window.previewProbe===null)
      assert.equal(await input.inputValue(),'预览附件时保留草稿')
      assert.equal(await grid.evaluate(()=>window.sourceAudit.receipts.length),0)
      assert.deepEqual(await sheets(),base)
      await checkHashes()
      assert.equal(await frame.locator('.ai-attachments .zx-attachment-open').count(),2)
      await attach([expected.files[2]])
      await frame.locator('.ai-attachments .zx-attachment-open').nth(2).waitFor()
      console.log('PASS switch, removal, draft, no send, source hashes')
    }
    const before=await frame.locator('.ai-attachments .zx-attachment-open').count()
    await check(false)
    if(preview){
      const after=await frame.locator('.ai-msg-attachments .zx-attachment-open').count()
      console.log('Attachment preview buttons before/after',before,after)
      assert.deepEqual([before,after],[3,3])
      for(const name of expected.files)await open('.ai-msg-attachments',name)
      if(live){
        await panel.getByRole('button',{name:'关闭',exact:true}).click()
        await panel.waitFor({state:'detached'})
      }
      assert.equal(await grid.evaluate(()=>window.sourceAudit.receipts.length),1)
      assert.deepEqual(await sheets(),base)
    }
    await check(true)
    if(!live){
      await undo()
      await check(true)
    }
    await save('staff',names)
    return
  }
  if(tasks){
    const prompt=hr?'根据这批附件生成培训进度汇总表，保留明细和来源，按工号逐人汇总应办、已完成、未完成和待核，按部门对比各状态件数并画张图。':'将本次各部门报送的附件生成任务进度汇总表，保留任务明细和来源，按部门比较各状态件数并画张图。'
    const names=hr?['任务明细','部门进度','人员进度']:['任务明细','部门进度']
    if(!live){
      await attach(['06-重复编号.xlsx'])
      const bad=await ask(prompt,'tasks')
      assert.match(bad.answer,/重复/)
      assert.equal(bad.receipt.changes,0)
      assert.deepEqual(await sheets(),base)
    }
    if(live){
      const request=hr?'请在当前空白工作表的 A1:G1 写入员工培训跟踪台账表头，依次为部门、工号、姓名、培训状态、课程编号、课程名称、计划完成日期。加粗表头并调整列宽，下方留空。':'请在当前空白工作表的 A1:F1 写入应急演练准备情况报送台账的表头，依次为部门、任务编号、任务名称、状态、计划完成日期、批次。设置表头样式，适当加宽列。下方留空供各组填写。'
      await input.fill(request)
      await input.press('Enter')
      const busy=title.getByText('智询处理中')
      await busy.waitFor()
      await busy.waitFor({state:'hidden',timeout:160000})
      const data=await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1:G2').getRawValues())
      assert.deepEqual(data[0].slice(0,hr?7:6),hr?['部门','工号','姓名','培训状态','课程编号','课程名称','计划完成日期']:['部门','任务编号','任务名称','状态','计划完成日期','批次'])
      assert.ok(data[1].every(v=>v==null||v===''))
      await save(hr?'task-template-hr':'task-template',[])
      await click('新建')
      await title.filter({hasText:'task-template-'}).waitFor({state:'hidden'})
    }
    await attach(expected.files)
    const run=async()=>{
      const result=await ask(prompt,'tasks')
      assert.equal(result.receipt.changes,1)
      assert.match(result.answer,/条形图/)
      assert.deepEqual(await sheets(),[...base,...names])
    }
    await run()
    if(!live){
      await undo()
      await run()
    }
    const report=async(changed)=>{
      const rows=structuredClone(expected.counts)
      if(changed){rows[0][0]++;rows[0][1]--}
      rows.push(rows.reduce((a,r)=>a.map((n,j)=>n+r[j]),[0,0,0,0,0,0]))
      for(let retry=0;retry<65;retry++){
        const cells=await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook()
          .getSheetByName('部门进度').getRange('B2:H7').getRawValues())
        if(cells[0][0]===rows[0][0]&&cells[5][0]===rows[5][0]){
          for(const [i,row] of rows.entries()){
            assert.deepEqual(cells[i].slice(0,6),row)
            if(row[5])assert.ok(Math.abs(cells[i][6]-row[0]/row[5])<1e-9)
            else assert.ok(cells[i][6]==null||cells[i][6]==='')
          }
          if(hr){
            const {first,missing}=await grid.evaluate(()=>{
              const rows=window.__genofficeDebug.univerAPI.getActiveWorkbook()
                .getSheetByName('人员进度').getRange('A2:H501').getRawValues()
              return {first:rows.slice(0,1),missing:rows.filter(r=>r.some(v=>v==null)).length}
            })
            if(missing||first[0][7]!== (changed?'已完成':'需跟进')){
              if(retry===64)throw Error('Still missing '+missing+' staff rows')
              await page.waitForTimeout(180)
              continue
            }
            assert.deepEqual(first[0].slice(3),changed?[3,3,0,0,'已完成']:[3,2,1,0,'需跟进'])
            console.log('PASS first employee',first[0][7])
          }
          console.log('PASS progress',JSON.stringify(rows[5]))
          return
        }
        await page.waitForTimeout(180)
      }
      throw Error('Department totals did not refresh')
    }
    await report(false)
    await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheetByName('任务明细').getRange('D2').setValue('已完成'))
    await report(true)
    const shot=async label=>{
      const active=()=>grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getSheetName())
      for(let i=0;i<6&&await active()!=='部门进度';i++){
        await grid.getByText('部门进度',{exact:true}).last().click()
        await page.waitForTimeout(550)
      }
      assert.equal(await active(),'部门进度')
      await page.waitForTimeout(900)
      const labels=await frame.locator('svg text').evaluateAll(nodes=>nodes.filter(n=>n.textContent.startsWith('模拟')&&n.getBoundingClientRect().width)
        .map(n=>[n.textContent,Math.round(n.getBoundingClientRect().left-n.ownerSVGElement.getBoundingClientRect().left)]))
      console.log('Chart label insets',JSON.stringify(labels))
      if(process.argv.includes('--check-labels')){
        assert.ok(labels.length>=5&&labels.every(([,left])=>left>=0))
      }
      const area=await grid.boundingBox()
      await page.screenshot({path:join(out,(hr?'training-':'progress-')+label+'.png'),clip:{...area,width:Math.min(area.width,910),height:Math.min(area.height,640)},scale:'css'})
    }
    await shot('changed')
    await save(hr?'training':'progress',names)
    await report(true)
    await shot('reopen')
    if(app&&process.argv.includes('--progress-layouts')){
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme})
        for(const width of [610,1024,1440]){
          await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setContentSize(width,940),width)
          await page.waitForTimeout(400)
          const area=await grid.boundingBox()
          assert.ok(area&&area.width>100)
          console.log('Layout',colorScheme,width,await page.evaluate(()=>innerWidth),Math.round(area.width))
          await shot(colorScheme+'-'+width)
        }
      }
    }
    return
  }
  if(!live&&!process.argv.includes('--large-only')){
    await attach(['工时明细.xlsx','除零.xlsx'])
    const failed=await ask('请合并这两份附件，分别导入为工作表。')
    assert.match(failed.answer,/工时!C2/)
    assert.equal(failed.receipt.changes,0)
    assert.deepEqual(await sheets(),base)
    await attach(['未缓存.xlsx','损坏.xlsx'])
    assert.equal((await ask('请合并附件到当前工作簿')).receipt.changes,0)
    assert.deepEqual(await sheets(),base)
    await attach(['旧缓存.xlsx','未缓存.xlsx'])
    await grid.evaluate(()=>{
      const api=window.__genofficeDebug.univerAPI
      let inserts=0
      window.sourceAudit.stop=api.addEvent(api.Event.BeforeCommandExecute,event=>{
        if(event.id==='sheet.command.insert-sheet'&&++inserts===2)event.cancel=true
      })
    })
    const partial=await ask('请合并本次附件，分表导入当前工作簿。')
    await grid.evaluate(()=>window.sourceAudit.stop.dispose())
    assert.equal(partial.receipt.changes,1)
    assert.match(partial.answer,/导入中断，已完成 1 张/)
    assert.deepEqual(await sheets(),[...base,'工时'])
    await undo()
    // Follow-up without re-attaching must not pull in earlier broken inputs.
    const imported=await ask('请重新合并刚才的附件，分表导入当前工作簿。')
    assert.equal(imported.receipt.changes,1)
    assert.match(imported.answer,/2 个来源公式/)
    assert.deepEqual(await sheets(),[...base,'工时','工时 (2)'])
    const values=await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets().slice(1).map(s=>s.getRange('C2').getValue()))
    assert.deepEqual(values,[480,480])
    await undo()
    console.log('PASS corrupt, division error, missing/stale cache, both 480, sheet naming, undo')
  }
  await attach(['00-考勤基准.xlsx',...reports])
  const compared=await ask('只读比对本次六份附件，以第一份考勤基准为准，按工号、日期两个字段核对其他五份，列出缺漏、重复和内容差异。不要修改工作簿。',['工号','日期'])
  assert.equal(compared.receipt.readOnly,true)
  assert.equal(compared.receipt.changes,0)
  assert.deepEqual(await sheets(),base)
  for(const phrase of ['15500 行','15501 行','一致 15496 项','未匹配 2 项','多报 1 项','内容不同 1 项','重复键 1 组','空键 1 行'])
    assert.ok(compared.answer.includes(phrase),phrase)
  console.log('PASS full comparison')
  if(process.argv.includes('--reconcile')){
    const diff=await ask('请按工号、日期比对刚才六份考勤附件，以第一份为基准，生成差异清单。',['工号','日期'])
    assert.equal(diff.receipt.changes,1)
    assert.deepEqual(await sheets(),[...base,'差异清单'])
    await undo()
    console.log('PASS attendance report undo')
  }
  await attach(reports)
  const merge='将本次添加的五份部门考勤附件按表头对齐，按行合并成一张新工作表，保留重复行和来源。'
  const added=await ask(merge)
  assert.equal(added.receipt.changes,1)
  assert.match(added.answer,/15501 行/)
  assert.deepEqual(await sheets(),[...base,'合并明细'])
  await dirty.waitFor()
  if(!live){
    await attach(reports)
    const retry=await ask(merge)
    assert.match(retry.answer,/已在本工作簿中导入/)
    assert.equal(retry.receipt.changes,0)
    assert.deepEqual(await sheets(),[...base,'合并明细'])
  }
  await save('attendance',['合并明细'])
  if(!process.argv.includes('--reconcile'))return
  await click('新建')
  await title.filter({hasText:'attendance-'}).waitFor({state:'hidden'})
  dir=join(out,'finance-e04')
  expected=JSON.parse(await readFile(join(dir,'expected.json'),'utf8'))
  await checkHashes()
  const report='请用刚才添加的应收台账和银行流水生成对账结果表，包含匹配明细、差异清单和双方核平。'
  const inspect='只读核对本次应收台账和银行流水，按账单号、币种和期间核对，列出两侧余额和异常。'
  const finance=async(prompt,summary,write=false)=>{
    const {receipt,answer}=await ask(prompt,'finance')
    assert.equal(receipt.changes,write?1:0)
    assert.equal(receipt.readOnly,!write)
    assert.match(answer,summary)
    assert.deepEqual(await sheets(),write?[...base,'匹配明细','差异清单','双方核平']:base)
  }
  if(!live){
    await attach(['应收台账.xlsx','待核流水.xlsx'])
    await finance(inspect,/不完整/)
    await attach(['应收台账.xlsx','更正流水.xlsx'])
    const attempts=process.argv.includes('--repeat-undo')?10:1
    for(let attempt=1;attempt<=attempts;attempt++){
      await finance(report,/匹配 139\.99.*未收 60\.01/,true)
      await undo()
      if(attempts>1)console.log('PASS report undo',attempt)
    }
    console.log('PASS invalid amount, duplicate, corrected balance and undo')
  }
  await attach(['应收台账.xlsx','银行流水.xlsx'])
  const standard=/应收 200\.00.*净收 149\.00.*匹配 140\.00.*未收 60\.00.*未匹配 9\.00/
  await finance(inspect,standard)
  await finance(report,standard,true)
  await save('reconcile',['匹配明细','差异清单','双方核平'])
}

// Standalone tests have no client sidebar or PDF converter. Check bytes at the real bridge boundary.
export function installPreviewFixture(){
  const fetch=window.fetch
  window.fetch=async (url,init)=>{
    const input=JSON.parse(init.body)
    if(input.op!=='renderAttachment')return fetch(url,init)
    const bytes=Uint8Array.from(atob(input.content),ch=>ch.charCodeAt(0))
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    return Response.json({value:{pdf:btoa(String.fromCharCode(...new Uint8Array(hash))),missingFonts:[]}})
  }
  window.zxPreviewHost=key=>key==='sidebarPanelPreview'?{
    open(panel,name,read){
      if(panel!=='zx-office')throw Error('Wrong preview owner')
      const controller=new AbortController()
      const probe={}
      window.previewProbe=probe
      void read(controller.signal).then(result=>{
        probe.name=name
        probe.hash=result.data&&Array.from(result.data,n=>n.toString(16).padStart(2,'0')).join('')
      })
      return ()=>{
        controller.abort()
        if(window.previewProbe===probe)window.previewProbe=null
      }
    }
  }:undefined
}

async function checkPreviewVariants({dir,frame,page,input}){
  const prefix='模拟预览-'+randomUUID()
  const csv=prefix+'.csv',png=prefix+'.png'
  const preview=page.locator('[data-panel-document]')
  const chip=name=>frame.locator('.ai-attachments').getByRole('button',{name:'预览 '+name,exact:true})
  const temporary=[]
  try{
    const sample='工号,部门\n00001,模拟一部'
    const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
    for(const [name,data] of [[csv,sample],[png,image]]){
      const path=join(dir,name)
      await writeFile(path,data,{flag:'wx'})
      temporary.push(path)
    }
    await input.fill('临时草稿')
    await frame.locator('.ai-composer .ai-plus > button').first().click()
    await Promise.all([frame.locator('.ai-plus-pop .ai-plus-item').first().click(),nativePicker(temporary)])
    await chip(csv).click()
    await preview.locator('[data-textpreview-plain]').filter({hasText:'模拟一部'}).waitFor()
    await chip(png).click()
    await preview.locator('[data-image-preview]').waitFor()
    await writeFile(temporary[0],sample.replace('一部','二部'))
    await chip(csv).click()
    await preview.getByRole('alert').filter({hasText:'重新添加'}).waitFor()
    for(const name of [csv,png]){
      await chip(name).locator('..').locator('.ai-attachment-thumb-remove').click()
      await chip(name).waitFor({state:'detached'})
    }
    await preview.waitFor({state:'detached'})
    assert.equal(await input.inputValue(),'临时草稿')
    console.log('PASS CSV, PNG, equal-size rewrite refused, no draft loss')
  }finally{
    await Promise.all(temporary.map(path=>unlink(path)))
  }
}
