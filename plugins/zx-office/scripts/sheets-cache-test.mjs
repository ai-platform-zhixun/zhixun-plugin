import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {requireKw} from './dev-paths.mjs'
import {nativePicker} from './native-picker.mjs'

const zip=requireKw('jszip')

export async function savedAmount(target){
  const book=await zip.loadAsync(await readFile(target))
  const xml=await book.file('xl/worksheets/sheet1.xml').async('string')
  const cell=xml.match(/<c\b[^>]*\br="C2"[^>]*>([\s\S]*?)<\/c>/)?.[1]??''
  return {formula:cell.match(/<f\b[^>]*>([^<]*)<\/f>/)?.[1],cached:cell.match(/<v>([^<]*)<\/v>/)?.[1]??null}
}

export async function verifyFormulaCache({grid,title,page,click,out,frame}){
  const name='cache-'+Date.now()+'.xlsx'
  const target=join(out,name)
  const checkLive=async expected=>{
    await grid.evaluate(async(_,expected)=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      const cell=ws.getRange('C2')
      for(let i=0;i<80;i++){
        if(cell.getFormula()==='=B2*20'&&Number(cell.getValue())===expected)return
        await new Promise(resolve=>setTimeout(resolve,100))
      }
      throw Error('C2 did not recalculate to '+expected)
    },expected)
  }
  const reopen=async()=>{
    await click('新建')
    await title.filter({hasText:name}).waitFor({state:'hidden'})
    await click('最近工作簿')
    await page.locator('dialog .zx-file').filter({hasText:name}).click()
    await title.filter({hasText:name}).waitFor()
  }
  await grid.evaluate(()=>{
    const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
    ws.getRange('A1:C2').setValues([['编号','数量','金额'],['ZX-DESK',4,'=B2*20']])
  })
  const dirty=title.getByText('未保存',{exact:true})
  await dirty.waitFor()
  await Promise.all([click('另存为'),nativePicker(target)])
  await title.filter({hasText:name}).waitFor()
  await dirty.waitFor({state:'hidden'})
  const first=await savedAmount(target)
  console.log('First save',name,first)
  await reopen()
  await checkLive(80)
  if(process.argv.includes('--ai-edit')){
    await grid.evaluate(()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      ws.getRange('A2:B2').activate()
      const listeners=new Set()
      Object.assign(window.desktopApi,{
        onAiStream(handler){listeners.add(handler);return ()=>listeners.delete(handler)},
        async aiStream({requestId,messages}){
          const send=chunk=>{for(const listener of listeners)listener({requestId,...chunk})}
          if(messages.at(-1)?.role==='tool')send({type:'delta',text:'已完成'})
          else send({type:'tool-call',toolCall:{name:'propose_operations',id:crypto.randomUUID(),
            input:{summary:'数量改为6',operations:[{op:'set_cell',sheetId:ws.getSheetId(),address:'B2',value:6}]}}})
          send({type:'done'})
        },
      })
    })
    await title.getByText('A2:B2',{exact:true}).waitFor()
    const input=frame.locator('.ai-composer textarea:visible').first()
    await input.fill('仅把 B2 的数量改为数字 6，保留金额公式。')
    await input.press('Enter')
    await dirty.waitFor()
    await title.getByText('智询处理中').waitFor({state:'hidden'})
  }else{
    await grid.evaluate(()=>{
      const ws=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      ws.getRange('B2').setValue(6)
    })
  }
  await dirty.waitFor()
  await checkLive(120)
  if(process.argv.includes('--save-race')){
    // Hold only the settlement signal for this save. The actual editor keeps accepting edits.
    const before=await readFile(target)
    await grid.evaluate(()=>{
      const api=window.__genofficeDebug.univerAPI
      const proto=Object.getPrototypeOf(api.getFormula())
      const original=proto.onCalculationResultApplied
      proto.onCalculationResultApplied=async function(timeout){
        proto.onCalculationResultApplied=original
        api.getActiveWorkbook().getActiveSheet().getRange('B2').setValue(7)
        return original.call(this,timeout)
      }
    })
    await click('保存')
    await page.locator('.zx-sheets [role=status]').filter({hasText:'未保存，请查看表格底部的提示'}).waitFor({timeout:12000})
    await dirty.waitFor()
    await checkLive(140)
    assert.ok((await readFile(target)).equals(before),'Save raced a newer edit and changed the previous file')
    console.log('PASS edit during calculation retained B2=7, no disk write')
    await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B2').setValue(6)&&true)
    await checkLive(120)
  }
  await click('保存')
  await dirty.waitFor({state:'hidden'})
  const second=await savedAmount(target)
  console.log('After B2 edit',second)
  await reopen()
  await checkLive(120)
  assert.deepEqual([first,second],[{formula:'B2*20',cached:'80'},{formula:'B2*20',cached:'120'}])
  console.log('PASS formula, XLSX cache and editor agree across both saves')
}
