import {once} from 'node:events'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import {nativePicker} from './native-picker.mjs'

export async function verifySheets({page,app,out,click,service,origin,restartHome,live}){
  const frame=page.frameLocator('.zx-sheets-frame')
  const title=page.locator('.zx-book-title')
  const grid=frame.locator('#univer-container')
  const sheet=async(fn,args)=>grid.evaluate(fn,args)
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  try{
    await grid.waitFor({timeout:30000})
    await title.filter({hasText:/xlsx/i}).waitFor({timeout:15000})
    if(!process.argv.includes('--formula-cache'))await page.waitForTimeout(1200)
    console.log('Opened',await title.innerText(),(await frame.locator('body').innerText()).slice(0,200))
    assert.match(await frame.locator('.ai-panel-title').innerText(),/智询/)
    if(process.argv.includes('--chart-types')){
      const {verifyChartTypes}=await import('./sheets-chart-types.mjs')
      return await verifyChartTypes({page,frame,grid,title,out,click})
    }
    if(process.argv.includes('--sources')){
      const {verifySources}=await import('./sheets-sources-test.mjs')
      return await verifySources({page,frame,grid,title,out,click,live,app})
    }
    if(process.argv.includes('--writeback')){
      const {verifyInterruptedBatch}=await import('./sheets-authority-test.mjs')
      return verifyInterruptedBatch({frame,grid,title})
    }
    if(process.argv.includes('--authority')){
      const {verifySheetAuthority}=await import('./sheets-authority-test.mjs')
      return await verifySheetAuthority({page,frame,grid,title,out,click,live})
    }
    if(process.argv.includes('--starters')){
      const {verifyStarters,verifyWeeklyPlan}=await import('./sheets-starters-test.mjs')
      if(live&&!process.argv.includes('--starter-chart'))return await verifyWeeklyPlan({page,frame,grid,out,click})
      return await verifyStarters({page,app,grid,frame,out,live,click})
    }
    if(process.argv.includes('--composer')){
      const {verifyComposer}=await import('./composer-test.mjs')
      await verifyComposer({app,page,frame,out,sheets:true})
      const name='first-'+Date.now()+'.xlsx'
      const target=join(out,name)
      const answer=frame.getByText('已收到测试消息。',{exact:true})
      await Promise.all([click('另存为'),nativePicker(target)])
      await title.filter({hasText:name}).waitFor()
      await answer.waitFor()
      await click('新建')
      await title.filter({hasText:name}).waitFor({state:'hidden'})
      await answer.waitFor({state:'detached'})
      const projects=join(service.profile,'projects')
      const index=JSON.parse(await readFile(join(projects,'index.json'),'utf8'))
      const entries=Object.entries(index.chatIdByPath).filter(([path])=>path.endsWith(name))
      assert.equal(entries.length,1)
      const [[,id]]=entries
      const log=await readFile(join(projects,'default/chats',id+'.jsonl'),'utf8')
      assert.ok(log.includes('已收到测试消息。'))
      // Restart only the isolated test service so a retained panel cannot pass as restored history.
      const child=service.child
      const done=once(child,'exit')
      child.kill()
      await done
      await restartHome(await service.start(origin))
      await page.locator('.zx-docs button').filter({hasText:name}).first().click()
      await title.filter({hasText:name}).waitFor()
      await grid.waitFor({timeout:30000})
      await answer.waitFor()
      assert.equal(await frame.locator('.ai-starter').count(),0)
      await frame.getByRole('button',{name:'新对话',exact:true}).click()
      await frame.locator('.ai-starter').first().waitFor()
      console.log('PASS spreadsheet draft chat persisted on first save, hidden on switch and restored after restart')
      return
    }
    if(process.argv.includes('--formula-cache')){
      const {verifyFormulaCache}=await import('./sheets-cache-test.mjs')
      return await verifyFormulaCache({grid,title,page,click,out,frame})
    }
    if(process.argv.includes('--analysis')){
      const {verifyAnalysis}=await import('./sheets-analysis.mjs')
      return await verifyAnalysis({page,frame,grid,title,click,out,live})
    }
    for(const mode of ['light','dark']){
      await page.emulateMedia({colorScheme:mode})
      await page.waitForTimeout(380)
      await page.screenshot({path:join(out,'sheets-'+mode+'.png'),clip:{x:0,y:0,width:1060,height:410},scale:'css'})
    }
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1024,800))
    const band=frame.locator('[data-ribbon-body]')
    const right=frame.locator('.ribbon-edge-end')
    const left=frame.locator('.ribbon-edge-start')
    await right.click()
    await left.waitFor()
    await page.waitForTimeout(600)
    assert.ok(await band.evaluate(el=>el.scrollLeft>1))
    await page.screenshot({path:join(out,'sheets-ribbon.png'),clip:{x:0,y:0,width:1024,height:190},scale:'css'})
    await left.click()
    await left.waitFor({state:'hidden'})
    assert.ok(await band.evaluate(el=>el.scrollLeft<=1))
    console.log('PASS sheets ribbon at 1024 px')
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1410,930))
    if(process.argv.includes('--recover-book')){
      await sheet(()=>{
        const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        ws.getRange('A1:C1').setValues([['ZX-RECOVER',5,'=B1*9']])
      })
      await title.getByText('未保存').waitFor()
      const index=join(service.profile,'sheets-autosave','unsaved-new.json')
      let recovered
      for(let i=0;i<85;i++){
        recovered=await readFile(index,'utf8').then(data=>JSON.parse(data)[0],()=>null)
        if(recovered)break
        await page.waitForTimeout(500)
      }
      assert.ok(recovered,'Expected native recovery copy')
      const child=service.child
      const done=once(child,'exit')
      child.kill()
      await done
      await page.getByRole('button',{name:'重新连接'}).waitFor()
      const url=await service.start(origin)
      if(process.argv.includes('--home-recovery')){
        await restartHome(url)
        await page.locator('.zx-actions nav').getByText('表格',{exact:true}).click()
        await page.getByRole('button',{name:'最近文件',exact:true}).click()
        const recovery=page.locator('.sh-home .zx-file').filter({hasText:'可恢复'}).first()
        await recovery.waitFor()
        assert.equal(await recovery.locator('..').locator('.zx-star').count(),0)
        await recovery.click()
        await page.locator('.zx-sheets footer').waitFor()
      }else{
        await page.evaluate(url=>{window.officeUrl=url},url)
        await click('重新连接')
        await page.locator('.zx-sheets .zx-draft').waitFor({timeout:25000})
        await click('最近工作簿')
        await page.locator('dialog .zx-file').filter({hasText:'可恢复'}).first().click()
      }
      await frame.locator('.recovery-dialog button.primary-action').click()
      for(let i=0;i<60;i++){
        if(await sheet(()=>window.__genofficeDebug?.univerAPI?.getActiveWorkbook()?.getActiveSheet()?.getRange('A1').getValue()==='ZX-RECOVER'))break
        await page.waitForTimeout(150)
      }
      const data=await sheet(()=>{
        const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        return [ws.getRange('A1').getValue(),ws.getRange('B1').getValue(),ws.getRange('C1').getFormula()]
      })
      assert.deepEqual(data,['ZX-RECOVER',5,'=B1*9'])
      console.log('PASS forced exit, restart and recovery of unsaved workbook',data)
      return
    }
    if(process.argv.includes('--smoke'))return
    await sheet(()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      ws.getRange('A1:D4').setValues([['订单号','数量','单价','金额'],['ZX-101',2,10,'=B2*C2'],['ZX-102',3,20,'=B3*C3'],['合计','','','=SUM(D2:D3)']])
      ws.getRange('D2:D4').setNumberFormat('0.00')
      ws.getRange('A1:D1').setFontWeight('bold')
    })
    await title.getByText('未保存').waitFor()
    await click('新建')
    await page.getByRole('dialog',{name:'保存当前修改？'}).getByText('取消',{exact:true}).click()
    const target=join(out,'orders-'+Date.now()+'.xlsx')
    await Promise.all([click('另存为'),nativePicker(target)])
    await title.filter({hasText:'orders-'}).waitFor()
    await page.waitForTimeout(1100)
    console.log('PASS saved',target,(await readFile(target)).length)
    if(process.argv.includes('--disk'))return (await import('./disk-test.mjs')).verifyDisk(page,target)
    await click('新建')
    await title.filter({hasText:'orders-'}).waitFor({state:'hidden'})
    await click('最近工作簿')
    await page.locator('dialog .zx-file').filter({hasText:'orders-'}).first().click()
    await title.filter({hasText:'orders-'}).waitFor()
    await page.waitForTimeout(950)
    const read=()=>sheet(()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      return {values:ws.getRange('A1:D5').getValues(),formulas:ws.getRange('D2:D5').getFormulas()}
    })
    console.log('Reopened',JSON.stringify(await read()))
    assert.equal((await read()).values[2][0],'ZX-102')
    assert.match((await read()).formulas[2][0],/SUM/)
    console.log('PASS formula, recent workbook and dirty guard')
    console.log('Inserted immediately',await sheet(async(_,rapid)=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      ws.insertRowsBefore(2,1)
      if(!rapid)await new Promise(resolve=>requestAnimationFrame(()=>resolve()))
      ws.getRange('A3:D3').setValues([['ZX-NEW',1,5,'=B3*C3']])
      ws.getRange('A4:B4').activate()
      return ws.getRange('D3').getFormulas()
    },process.argv.includes('--rapid')))
    for(let attempt=0;attempt<32;attempt++){
      if(Number((await read()).values[4][3])===85)break
      await page.waitForTimeout(200)
    }
    const shifted=await read()
    console.log('Inserted',JSON.stringify(shifted))
    assert.equal(shifted.values[3][0],'ZX-102')
    assert.match(shifted.formulas[1][0],/B3\*C3/)
    assert.equal(Number(shifted.values[4][3]),85)
    await page.screenshot({path:join(out,'sheets-orders.png'),clip:{x:0,y:0,width:900,height:435},scale:'css'})
    assert.match(shifted.formulas[2][0],/B4\*C4/)
    assert.match(shifted.formulas[3][0],/D2:D4/)
    await title.getByText('A4:B4',{exact:true}).waitFor()
    if(live){
      const composer=frame.locator('.ai-composer textarea:visible').first()
      await composer.fill('请直接修改选区中订单编号为 ZX-102 的订单，将数量改为数字 4。只改这一笔订单数量，保持公式、格式和其他行不变，调用 propose_operations 完成。')
      await composer.press('Enter')
      const active=title.getByText('智询处理中')
      await active.waitFor()
      await active.waitFor({state:'hidden',timeout:185000})
      await page.waitForTimeout(700)
      const reply=(await frame.locator('.copilot').first().innerText()).slice(-300)
      console.log('Response',reply)
      assert.match(reply,/回读值为 B4 = 4/)
      assert.doesNotMatch(reply,/90\.00|已保存工作簿/)
      const result=await read()
      console.log('AI',JSON.stringify(result))
      assert.equal(Number(result.values[4][3]),105)
      assert.equal(Number(result.values[3][1]),4)
      assert.equal(Number(result.values[1][1]),2)
      assert.equal(Number(result.values[2][1]),1)
      assert.deepEqual(result.formulas,shifted.formulas)
      const undo=frame.locator('.copilot .ai-undo-btn').last()
      await undo.waitFor()
      await sheet(()=>{
        const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        ws.getRange('E1').setValue('手工备注')
      })
      await undo.waitFor({state:'hidden'})
      assert.equal(Number((await read()).values[3][1]),4)
      console.log('PASS a new manual edit invalidates AI inline Undo')
    }
    await click('保存')
    await title.getByText('未保存').waitFor({state:'hidden'})
    await page.waitForTimeout(1200)
    await click('新建')
    await title.filter({hasText:'orders-'}).waitFor({state:'hidden'})
    await click('最近工作簿')
    await page.locator('dialog .zx-file').filter({hasText:'orders-'}).first().click()
    await title.filter({hasText:'orders-'}).waitFor()
    await page.waitForTimeout(1000)
    const final=await read()
    assert.equal(final.values[3][0],'ZX-102')
    assert.equal(Number(final.values[3][1]),live?4:3)
    assert.deepEqual(final.formulas,shifted.formulas)
    if(live)await frame.locator('.copilot').getByText(/只改这一笔/).first().waitFor()
    console.log('PASS insert, formula shift, selection and save/reopen',target)
    if(process.argv.includes('--conflict')){
      await sheet(()=>{
        const listeners=new Set()
        const sheetId=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getSheetId()
        Object.assign(window.desktopApi,{
          onAiStream(listener){listeners.add(listener);return ()=>listeners.delete(listener)},
          async aiStream({requestId,messages}){
            const send=chunk=>{for(const listener of listeners)listener({requestId,...chunk})}
            if(messages.at(-1)?.role==='tool'){
              window.zxToolResult=JSON.stringify(messages.at(-1))
              send({type:'delta',text:'结束'})
              send({type:'done'})
            }else window.zxRespond=()=>{
              send({type:'tool-call',toolCall:{name:'propose_operations',id:crypto.randomUUID(),
                input:{summary:'数量改为99',operations:[{op:'set_cell',sheetId,address:'B4',value:99}]}}})
              send({type:'done'})
            }
          },
        })
      })
      const composer=frame.locator('.ai-composer textarea:visible').first()
      await composer.fill('把 B4 改成 99')
      await composer.press('Enter')
      const active=title.getByText('智询处理中')
      await active.waitFor()
      await sheet(async()=>{
        for(let i=0;i<80&&!window.zxRespond;i++)await new Promise(resolve=>setTimeout(resolve,50))
        const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
        ws.getRange('B4').setValue(7)
        window.zxRespond()
      })
      await active.waitFor({state:'hidden'})
      assert.equal(Number((await read()).values[3][1]),7)
      const toolResult=await sheet(()=>window.zxToolResult)
      console.log('Refusal',toolResult?.slice(-170))
      assert.match(toolResult,/手动修改/)
      await frame.locator('.copilot').getByText(/手动修改/).first().waitFor()
      console.log('PASS delayed proposal B4=99 refused, manual B4=7 retained')
      if(process.argv.includes('--review-edits')){
        await sheet(()=>{
          window.zxRespond=null
          const proto=CanvasRenderingContext2D.prototype
          const draw=proto.fillText
          proto.fillText=function(text,...args){
            if(text==='智询处理中')window.zxRangePainted=true
            return draw.call(this,text,...args)
          }
          window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A4:B4').activate()
        })
        await title.getByText('A4:B4',{exact:true}).waitFor()
        await composer.fill('现在将 B4 改为 99')
        await composer.press('Enter')
        await active.waitFor()
        assert.ok(await sheet(async()=>{
          for(let i=0;i<100&&!(window.zxRangePainted&&window.zxRespond);i++)await new Promise(resolve=>setTimeout(resolve,50))
          window.zxRespond()
          return window.zxRangePainted
        }),'未绘制选区范围')
        await active.waitFor({state:'hidden'})
        const edits=frame.locator('.zx-edit-details').last()
        await edits.locator('summary').click({timeout:6000})
        assert.equal(await edits.locator('del').innerText(),'7')
        assert.equal(await edits.locator('ins').innerText(),'99')
        await sheet(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1').activate())
        await edits.getByRole('button',{name:/B4/}).click()
        assert.deepEqual(await sheet(()=>{
          const range=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveRange()
          return [range.getRow(),range.getColumn()]
        }),[3,1])
        await frame.locator('.copilot .ai-undo-btn').last().click()
        assert.equal(Number((await read()).values[3][1]),7)
        console.log('PASS Excel grid marker, 7 → 99, B4 navigation and undo')
      }
    }
  }catch(error){
    console.log('Host',(await page.locator('.zx-sheets').innerText()).slice(0,260))
    console.log('Sheet',(await frame.locator('body').innerText({timeout:3000}).catch(()=>'' )).slice(-450))
    throw error
  }
}
