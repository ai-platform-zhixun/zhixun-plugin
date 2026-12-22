import assert from 'node:assert/strict'
import {readFile,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {inputs} from './sheet-sample.mjs'

const xlsx=createRequire(new URL('../../../../zhixun-web/zhixun/package.json',import.meta.url))('xlsx')
const sample=(name,buffer)=>({name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer})
const values=frame=>frame.evaluate(()=>{
  const book=window.__genofficeDebug.univerAPI.getActiveWorkbook()
  return book.getSheets().map(s=>({name:s.getSheetName(),rows:s.getRange('A1:E5').getRawValues()}))
})

export async function verifySheetSources(frame,shell,host,logs,office){
  const desktop=host==='desktop'
  const panel=frame.locator('.ai-composer')
  const page=frame.page()
  const input=frame.locator('#zx-sheet-picker')
  const cards=panel.locator('.ai-attachments .ai-attachment-card')
  const composer=panel.locator('textarea:visible').first()
  const add=async()=>{
    await panel.locator('.ai-plus > button:visible').first().click({timeout:5000})
    return frame.locator('.ai-plus-pop .ai-plus-item').first()
  }
  const notice=panel.locator('.ai-attach-notice')
  assert.equal(await input.count(),host==='web'?1:0)
  if(host==='standalone'){
    const enabled=await frame.evaluate(async()=>{
      const url=new URL(location.href)
      url.searchParams.set('zxSessions','1')
      const res=await fetch(url,{credentials:'include'})
      if(!res.ok)return false
      return new DOMParser().parseFromString(await res.text(),'text/html').querySelector('meta[name="zx-sheet-target"]')?.dataset.assistant==='enabled'
    })
    assert.equal(enabled,false)
    await (await add()).click()
    await notice.filter({hasText:'请先连接'}).waitFor({timeout:5000})
    console.log('PASS standalone rejects Excel chat attachments')
    const {primary,revised}=inputs()
    const sources=[sample('首表.xlsx',primary),sample('第二张.xlsx',revised)]
    const leaks=[]
    const watch=request=>{
      const data=request.postDataBuffer()
      if(data&&sources.some(source=>data.includes(source.buffer)))leaks.push(new URL(request.url()).pathname)
    }
    page.on('request',watch)
    try{
      await frame.locator('.ribbon-tabs').getByText('数据',{exact:true}).click({timeout:4500})
      const merge=frame.locator('button.styles-row').filter({hasText:'合并工作簿'}).first()
      const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5500}),merge.click({timeout:4500})])
      await picker.setFiles(sources)
      await frame.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets().length===3,null,{timeout:12000})
      const rows=await values(frame)
      assert.deepEqual(rows[1].rows[1].slice(0,2),['001',21])
      assert.deepEqual(rows[2].rows[2].slice(0,2),['002',9])
      assert.equal(await cards.count(),0)
      await shell.getByRole('button',{name:'保存',exact:true}).click()
      await shell.getByText('已保存',{exact:true}).waitFor()
      const download=page.waitForEvent('download')
      await shell.getByText('下载副本',{exact:true}).click()
      const opened=xlsx.read(await readFile(await (await download).path()),{type:'buffer'})
      assert.equal(opened.Sheets['报表'].B2.v,21)
      assert.equal(opened.Sheets['复核'].B3.v,9)
      assert.deepEqual(leaks,[])
      console.log('PASS standalone manual workbook import, separate sheets and recalculated values without assistant')
    }finally{page.off('request',watch)}
    return
  }
  const {primary,revised,bad}=inputs()
  const files=[sample('原表-'+crypto.randomUUID()+'.xlsx',primary),sample('核对表-'+crypto.randomUUID()+'.xlsx',revised)]
  const created=[],leaks=[]
  const inspect=request=>{
    const body=request.postDataBuffer()
    if(!body)return
    if(new URL(request.url()).pathname==='/files'||files.some(file=>body.includes(file.buffer))||
       body.includes('ShouldNotTransfer'))leaks.push(new URL(request.url()).pathname)
  }
  const send=async(prompt,term)=>{
    await composer.fill(prompt)
    await composer.press('Enter')
    const last=frame.locator('.ai-msg-assistant').last()
    try{
      await last.filter({hasText:term}).waitFor({timeout:18000})
      await panel.locator('.ai-stop-btn:visible').waitFor({state:'detached',timeout:7000})
    }catch(error){
      console.log('Excel response',host,(await last.innerText({timeout:1000}).catch(()=>'' )).slice(-190))
      throw error
    }
    return last.innerText()
  }
  // The restored file publishes its formula before the calculation result.
  // Capture the read-only baseline only after both are visible.
  const targetFormula=()=>frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets()[0].getRange('B1').getFormula())
  if(!desktop){
    await frame.waitForFunction(()=>{
      const cell=window.__genofficeDebug.univerAPI.getActiveWorkbook().getSheets()[0].getRange('B1')
      return cell.getFormula()==='=A1*3'&&cell.getRawValues()[0][0]===15
    },null,{timeout:12000})
  }
  const formulaBefore=await targetFormula()
  const before=await values(frame)
  if(!desktop)page.on('request',inspect)
  try{
    if(desktop){
      const {nativePicker}=await import('../scripts/native-picker.mjs')
      for(const {name,buffer} of files){
        const file=join(import.meta.dirname,'../.evidence',name)
        await writeFile(file,buffer,{flag:'wx'})
        created.push(file)
        await Promise.all([(await add()).click(),nativePicker(file)])
        await cards.nth(created.length-1).waitFor({timeout:6000})
      }
    }else{
      await input.setInputFiles(sample('test.xlsx',primary))
      await notice.filter({hasText:'当前工作簿'}).waitFor({timeout:4000})
      await input.setInputFiles([files[0],sample('错误.xlsx',bad)])
      await notice.filter({hasText:'无法核验'}).waitFor({timeout:12000}).catch(async error=>{
        console.log('Excel invalid formula',await notice.allTextContents(),await cards.count());throw error
      })
      assert.equal(await cards.count(),0)
      for(const event of ['paste','drop']){
        await composer.evaluate((el,event)=>{
          const dt=new DataTransfer()
          dt.items.add(new File(['列名,数值\nShouldNotTransfer,1'],event+'.csv',{type:'text/csv'}))
          const options={bubbles:true,cancelable:true}
          el.dispatchEvent(event==='paste'?new ClipboardEvent(event,{...options,clipboardData:dt}):
            new DragEvent(event,{...options,dataTransfer:dt}))
        },event)
        await cards.first().waitFor({timeout:4000})
        await cards.first().locator('.ai-attachment-thumb-remove').click()
        await cards.first().waitFor({state:'detached'})
      }
      const button=await add()
      const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:6000}),button.click()])
      await picker.setFiles([...files,files[0]])
      await cards.nth(1).waitFor({timeout:12000}).catch(async error=>{
        console.log('Excel add result',await notice.allTextContents(),await cards.count());throw error
      })
      await cards.first().locator('.zx-attachment-open').click()
      const preview=frame.getByRole('dialog',{name:'只读表格'})
      await preview.getByText('1 个公式已重算').waitFor({timeout:4000})
      assert.deepEqual(await preview.locator('tbody tr').nth(1).locator('td').allTextContents(),['001','21'])
      for(const [colorScheme,width] of [['light',1366],['dark',1024]]){
        await page.setViewportSize({width,height:850})
        await page.emulateMedia({colorScheme})
        await preview.screenshot({path:join(logs,'sheet-source-'+colorScheme+'.png')})
        assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      }
      await page.setViewportSize({width:1366,height:850})
      await page.emulateMedia({colorScheme:'light'})
      await preview.getByRole('button',{name:'关闭'}).click()
      await preview.waitFor({state:'detached'})
      console.log('PASS local Excel duplicate, failed batch, picker, paste, drop, preview and removed source')
    }
    assert.equal(await cards.count(),2)
    const result=await send('只读核对两份表格附件，按编号比对，不修改工作簿。SheetBatchCheck-compare','只读核对完成')
    assert.match(result,/一致 1 项/)
    assert.match(result,/内容不同 1 项/)
    assert.deepEqual(await values(frame),before)
    assert.equal(await targetFormula(),formulaBefore)
    console.log('PASS Excel read-only comparison, stale cache ignored',host)
    await send('把刚才两份附件按行合并成一张新表，保留来源。SheetBatchCheck-merge','合并明细')
    const after=await values(frame)
    assert.equal(after.length,before.length+1)
    const merged=after.find(s=>s.name==='合并明细')
    const expected=[['编号','金额','来源文件','来源工作表','来源行号'],['001',21,files[0].name,'报表',2],
      ['002',7,files[0].name,'报表',3],['001',21,files[1].name,'复核',2],['002',9,files[1].name,'复核',3]]
    assert.deepEqual(merged?.rows,expected)
    assert.deepEqual(after.filter(s=>s.name!=='合并明细'),before)
    console.log('PASS Excel four merged rows, preserved identifiers and provenance',host)
    if(desktop){
      for(const [i,path] of created.entries())assert.ok(files[i].buffer.equals(await readFile(path)))
      await frame.locator('.copilot .ai-undo-btn').last().click({timeout:6000})
      assert.deepEqual(await values(frame),before)
      console.log('PASS native Excel undo and both original files intact')
    }else{
      await shell.getByText('未保存',{exact:true}).waitFor()
      await frame.evaluate(()=>{
        const book=window.__genofficeDebug.univerAPI.getActiveWorkbook()
        if(book.getActiveSheet().getSheetName()!==book.getSheets()[0].getSheetName())book.setActiveSheet(book.getSheets()[0])
      })
      await shell.getByRole('button',{name:'保存',exact:true}).click()
      await shell.getByText('已保存',{exact:true}).waitFor()
      const download=page.waitForEvent('download')
      await shell.getByText('下载副本',{exact:true}).click()
      const saved=await download
      if(office)await saved.saveAs(join(office,'merged.xlsx'))
      const workbook=xlsx.read(await readFile(await saved.path()),{type:'buffer'})
      assert.deepEqual(xlsx.utils.sheet_to_json(workbook.Sheets['合并明细'],{header:1}),expected)
      assert.deepEqual(leaks,[])
      console.log('PASS saved Excel reopens with exact source values, no raw attachment upload')
    }
    await frame.locator('.copilot .ai-header-btn:not(.ai-panel-collapse)').last().click({timeout:6000})
    await send('只读检查本轮材料，不修改文件。SheetBatchCheck-clear','NoSheetFiles')
    console.log('PASS Excel new chat clears source scope',host)
  }finally{
    if(!desktop)page.off('request',inspect)
    await Promise.all(created.map(path=>rm(path,{force:true})))
  }
}
