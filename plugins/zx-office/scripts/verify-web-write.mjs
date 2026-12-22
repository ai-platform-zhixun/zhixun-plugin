import {writePrompt} from '../tests/live-write.mjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {requireKw} from './dev-paths.mjs'

// Ask the editor for a real tool edit, then inspect the downloaded Office file.
// The fixture never writes to the editor or to the server's document store.
export async function verifyWrite(page,shell,kind,officeDir,live=false){
  await shell.locator('.zx-file.zx-resume[data-kind='+kind+']').click()
  await shell.waitForSelector('.zx-status fieldset:enabled')
  const frame=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
  try{
    await askEditor(frame,kind,live)
    await waitForWrite(shell,frame,kind,live)
    await shell.waitForSelector('.zx-status fieldset:enabled')
    await shell.getByRole('button',{name:'保存',exact:true}).click()
    await shell.getByText('已保存',{exact:true}).waitFor()
    const download=page.waitForEvent('download')
    await shell.getByText('下载副本',{exact:true}).click()
    const result=await download
    if(officeDir)await result.saveAs(join(officeDir,'tools.'+{docs:'docx',sheets:'xlsx',slides:'pptx'}[kind]))
    await checkWrite(await result.path(),kind,live)
    return {kind,name:await shell.locator('.zx-filename strong').innerText()}
  }finally{
    await shell.getByText('返回首页',{exact:true}).click()
  }
}

export async function waitForWrite(shell,frame,kind,live){
  try{
    await shell.locator('.zx-status').getByText('未保存',{exact:true}).waitFor({timeout:live?60000:18000})
  }catch(error){
    if(live){
      const errors=await frame.locator('[class*=error]:visible').count().catch(()=>-1)
      console.log('Live status',kind,'visible errors',errors)
    }
    throw error
  }
}

export async function askEditor(frame,kind,live){
  const id=kind==='sheets'?await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getSheetId()):''
  if(live){
    await frame.locator('.zx-model button[aria-haspopup=menu]:visible').first().getByText(/MiMo-V2\.6-Flash/i).waitFor({timeout:18000})
  }
  const instruction={
    docs:'在第一段后插入一段 OfficeToolWrite，请直接写入正文。',
    sheets:'请直接将当前工作表的 C3 改成 79，其他单元格不变。',
    slides:'请直接把第一页的演讲备注改为 OfficeToolWrite，不修改页面正文。'
  }[kind]
  const composer=frame.locator(kind==='sheets'?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
  await composer.fill(live?writePrompt(kind)+(id?' [SheetId='+id+']':''):instruction+' OfficeWriteProbe-'+kind+(id?'['+id+']':''))
  if(kind==='docs')await composer.press('Enter')
  else await frame.locator('.ai-input-footer .ai-send-btn:visible:enabled').first().click()
}

export async function checkWrite(path,kind,live){
  const zip=await requireKw('jszip').loadAsync(await readFile(path))
  const file={docs:'word/document.xml',sheets:'xl/worksheets/sheet1.xml',slides:'ppt/notesSlides/notesSlide1.xml'}[kind]
  const xml=await zip.file(file).async('string')
  if(kind==='sheets')assert.ok(/<c\b[^>]*\br="C3"[^>]*>\s*<v>79<\/v>/.test(xml),'未发现 C3 数值')
  else assert.ok(xml.includes('OfficeToolWrite'),'已保存文件缺少写入结果')
  if(live){
    if(kind==='sheets')assert.match(xml,/<c\b[^>]*\br="A1"[^>]*>\s*<v>123<\/v>/)
    if(kind==='docs')assert.ok(xml.includes('周三')&&xml.indexOf('KeepAllThree')>=0&&xml.indexOf('KeepAllThree')<xml.indexOf('OfficeToolWrite'))
    if(kind==='slides')assert.ok(xml.includes('周四'))
  }
  console.log('PASS model tool write and saved XML',kind)
}
