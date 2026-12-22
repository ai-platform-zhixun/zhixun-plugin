import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,writeFile,unlink} from 'node:fs/promises'
import {join,basename,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tsImport} from 'tsx/esm/api'
import {kwSource,requireKw,wordSample} from './dev-paths.mjs'
import {fileAction,goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'

const Zip=requireKw('jszip')
const xml=(zip,part)=>zip.file(part).async('string')
const load=file=>tsImport(pathToFileURL(kwSource(file)).href,import.meta.url)
const masked='ZX-PRIVATE'
const label='旧标记'
const ns='https://genspark.ai/genoffice/redaction/2026'
const part='xl/gxRedactions.json'

async function fixture(type){
  if(type==='docx'){
    const zip=await Zip.loadAsync(await readFile(wordSample))
    const path='word/document.xml'
    zip.file(path,(await xml(zip,path)).replace('<w:body>','<w:body><w:p><w:r><w:rPr>'+
      '<w:bdr w:val="single" w:sz="6" w:color="6B4FC0"/><go:redact xmlns:go="'+ns+'" w:label="'+label+'"/>'+
      '</w:rPr><w:t>'+masked+'</w:t></w:r></w:p>'))
    return zip
  }
  if(type==='xlsx'){
    const {csvToXlsxBufferForOpen}=await load('packages/xlsx-gateway/src/gateway/csv-import-xlsx.ts')
    const zip=await Zip.loadAsync((await csvToXlsxBufferForOpen(masked+',10\n公开,20')).buffer)
    zip.file(part,JSON.stringify({version:1,sheets:[{name:'Sheet1',marks:[
      {startRow:0,endRow:0,startColumn:0,endColumn:0,label}]}]}))
    const rel='xl/_rels/workbook.xml.rels',types='[Content_Types].xml'
    zip.file(types,(await xml(zip,types)).replace('</Types>','<Override PartName="/'+part+'" ContentType="application/json"/></Types>'))
    zip.file(rel,(await xml(zip,rel)).replace('</Relationships>',
      '<Relationship Id="rId91" Type="https://schemas.genspark.ai/genoffice/2026/relationships/redactions" Target="gxRedactions.json"/></Relationships>'))
    return zip
  }
  const Deck=requireKw('pptxgenjs')
  const deck=new Deck()
  deck.layout='LAYOUT_16x9'
  const slide=deck.addSlide()
  slide.addText(masked,{x:1,y:.3,w:8,h:1,fontSize:26})
  slide.addImage({x:4,y:1.8,w:5.33,h:3.9,data:'data:image/png;base64,'+
    (await readFile(resolve(import.meta.dirname,'../src/assets/brand.png'))).toString('base64')})
  const zip=await Zip.loadAsync(await deck.write({outputType:'nodebuffer'}))
  const path='ppt/slides/slide1.xml'
  const ext='<a:extLst><a:ext uri="{9F1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D}" xmlns:go="'+ns+'"><go:redact label="'+label+'"/></a:ext></a:extLst>'
  zip.file(path,(await xml(zip,path)).replace('</a:rPr><a:t>'+masked,ext+'</a:rPr><a:t>'+masked))
  return zip
}

async function verifyFile(zip,type){
  if(type==='xlsx'){
    const mark=JSON.parse(await xml(zip,part)).sheets[0].marks[0]
    assert.equal(mark.label,label)
    assert.equal(mark.startRow,0)
    assert.equal(mark.startColumn,0)
    const data=await xml(zip,'xl/worksheets/sheet1.xml')
    assert.ok(data.includes(masked)||zip.file('xl/sharedStrings.xml')&&(await xml(zip,'xl/sharedStrings.xml')).includes(masked))
  }else{
    const data=await xml(zip,type==='docx'?'word/document.xml':'ppt/slides/slide1.xml')
    assert.ok(data.includes(masked)&&data.includes(label)&&data.includes('go:redact'),type+' lost the legacy mark or text')
  }
}

export async function verifyLegacyMarks({page,out=resolve(import.meta.dirname,'../.evidence')}){
  await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const title=page.locator('.zx-current')
  const action=fileAction(page)
  const open=async file=>{
    await Promise.all([page.getByRole('button',{name:'打开本地文件',exact:true}).click(),nativePicker(file)])
    await title.filter({hasText:basename(file)}).waitFor({timeout:30000})
  }
  async function menu(node,kind){
    await node.waitFor({timeout:5000})
    const text=await node.innerText()
    assert.match(text,/复制|剪切|粘贴/)
    assert.doesNotMatch(text,/对\s*AI\s*(?:隐藏|显示)|隐藏.*AI|Hide .*from AI/i)
    await node.screenshot({path:join(out,'legacy-'+kind+'.png')})
    await page.keyboard.press('Escape')
    console.log('PASS',kind,'context menu without hide or reveal')
  }
  for(const type of ['docx','xlsx','pptx']){
    const file=join(out,'legacy-'+randomUUID()+'.'+type)
    const copy=join(out,'copy-'+randomUUID()+'.'+type)
    const zip=await fixture(type)
    await verifyFile(zip,type)
    const bytes=await zip.generateAsync({type:'nodebuffer'})
    await writeFile(file,bytes,{flag:'wx'})
    try{
      await open(file)
      if(type==='docx'){
        const span=frame.locator('.ProseMirror .redact-span').filter({hasText:masked}).first()
        await span.waitFor()
        await span.evaluate(el=>{
          const r=el.ownerDocument.createRange()
          r.selectNodeContents(el)
          const s=el.ownerDocument.getSelection()
          s.removeAllRanges()
          s.addRange(r)
        })
        await span.click({button:'right'})
        await menu(frame.locator('.ctx-menu:visible').first(),'word')
        await frame.locator('.ProseMirror').first().focus()
        await page.keyboard.press('Control+End')
        await page.keyboard.insertText('已核对')
      }else if(type==='xlsx'){
        const grid=frame.locator('#univer-container')
        await grid.locator('canvas').first().waitFor()
        const panel=await (await grid.elementHandle()).ownerFrame()
        await panel.waitForFunction(text=>window.__genofficeDebug?.univerAPI.getActiveWorkbook()?.getActiveSheet()?.getRange('A1').getValue()===text,masked)
        await grid.click({button:'right',position:{x:80,y:55}})
        await menu(frame.locator('.univer-popup .univer-overflow-y-auto:visible').filter({hasText:'选择性粘贴'}).first(),'excel')
        await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B2').setValue(42))
      }else{
        const stage=frame.locator('.stage-rel').first()
        await stage.locator('canvas').first().waitFor()
        await stage.click({button:'right'})
        await menu(frame.locator('.ctx-menu:visible').first(),'ppt-picture')
        const rect=await stage.boundingBox()
        await page.mouse.dblclick(rect.x+rect.width*.16,rect.y+rect.height*.11)
        const run=frame.locator('.slide-text-editor [data-redact]').filter({hasText:masked}).first()
        await run.waitFor({timeout:6000})
        await run.dblclick()
        await run.click({button:'right'})
        await menu(frame.locator('.ctx-menu:visible').first(),'ppt-text')
        await page.keyboard.press('Escape')
        const notes=frame.locator('.notes-pane textarea')
        await notes.fill('已核对')
        await notes.blur()
      }
      await title.getByText('未保存',{exact:true}).waitFor()
      await Promise.all([action('另存为'),nativePicker(copy)])
      await title.filter({hasText:basename(copy)}).waitFor({timeout:30000})
      assert.ok(bytes.equals(await readFile(file)))
      await verifyFile(await Zip.loadAsync(await readFile(copy)),type)
      await action('新建')
      await title.filter({hasText:basename(copy)}).waitFor({state:'hidden'})
      await goHome(page)
      await open(copy)
      if(type==='docx'){
        await frame.locator('.ProseMirror .redact-span').filter({hasText:masked}).first().waitFor()
        await frame.locator('.ProseMirror').filter({hasText:'已核对'}).first().waitFor()
      }
      if(type==='xlsx'){
        const panel=await (await frame.locator('#univer-container').elementHandle()).ownerFrame()
        await panel.waitForFunction(text=>{
          const sheet=window.__genofficeDebug?.univerAPI.getActiveWorkbook()?.getActiveSheet()
          return sheet?.getRange('A1').getValue()===text&&sheet.getRange('B2').getValue()===42
        },masked)
      }
      if(type==='pptx')assert.equal(await frame.locator('.notes-pane textarea').inputValue(),'已核对')
      await goHome(page)
      console.log('PASS',type,'edit, save as, reopen with mark and original intact')
    }finally{
      for(const path of [file,copy])await unlink(path).catch(err=>{if(err.code!=='ENOENT')throw err})
    }
  }
}
