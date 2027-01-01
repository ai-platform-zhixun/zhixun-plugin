import {fileURLToPath} from 'node:url'
const entry=name=>JSON.stringify(fileURLToPath(new URL('../src/web/'+name+'.ts',import.meta.url)).replaceAll('\\','/'))
export function withWordOutput(file,source,replace){
  const change=(a,b)=>{source=replace(source,a,b)}
  const before=(a,b)=>change(a,b+'\n  '+a)
  if(file.endsWith('/apps/shell/src/web/index.ts')){
    before('void serveEmbeddedFiles(req, res,', "if(req.url==='/zx-output'&&process.env.ZX_OWNER_PID){void zxOutput(req,res,token);return}")
    return 'import {zxOutput} from '+entry('word-print')+'\n'+source
  }
  if(file.endsWith('/apps/docs/src/renderer/file-actions.ts')){
    before('const result = await window.desktop.exportHtml(', 'if(zxOutput)return textOutput(ctx.setStatus,doc.fileName,html)')
    before('const result = await window.desktop.exportMarkdown(', 'if(zxOutput)return textOutput(ctx.setStatus,doc.fileName,markdown,images)')
    before('const links = collectPdfInternalLinks(pvPages,', 'if(zxOutput)return await pdfOutput(ctx.setStatus,doc.fileName,pvPages,outPath)')
    change('const target = await window.desktop.pickExportImagesTarget()', "const target = zxOutput?{pdfPath:imageStage,dir:'浏览器下载'}:await window.desktop.pickExportImagesTarget()")
    change('void window.desktop.takeExportPdf(target.pdfPath)','if(!zxOutput)void window.desktop.takeExportPdf(target.pdfPath)')
    change('const pdf = await window.desktop.takeExportPdf(target.pdfPath)',"const pdf = zxOutput?{ok:true,base64:'staged',error:''}:await window.desktop.takeExportPdf(target.pdfPath)")
    change('const bytes = Uint8Array.from(atob(pdf.base64)', 'const bytes = zxOutput?takeStaged():Uint8Array.from(atob(pdf.base64)')
    before('const canvas = document.createElement(\'canvas\')', 'const outputs:Record<string,Uint8Array>={}\n      let total=0')
    before('canvas.width = Math.round(viewport.width)',"if(zxOutput&&viewport.width*viewport.height>24000000)return fail('单页像素过大')")
    before("let b64 = ''", "if(zxOutput){total+=png.byteLength;if(total>67108864)return fail('图片超过 64 MiB，请分段导出');outputs[outputName(outputTitle(doc.fileName).slice(0,-5).slice(0,124)+'-'+String(i).padStart(pad,'0'),'png')]=new Uint8Array(png);continue}")
    before("ctx.setStatus(t('appExportImagesDone'",'if(zxOutput)await saveImages(baseName,outputs)')
    return 'import {zxOutput,outputTitle,textOutput,pdfOutput,saveImages,imageStage,takeStaged} from '+entry('word-export')+'\nimport {outputName} from '+entry('word-output')+'\n'+source
  }
  if(file.endsWith('/apps/docs/src/renderer/components/PrintDialog.tsx')){
    change('IS_MAC ? SYSTEM_DIALOG','zxOutput || IS_MAC ? SYSTEM_DIALOG')
    before('window.desktop\n      .listPrinters()', 'if(zxOutput)return')
    change('const r = await window.desktop.print(', 'const r = zxOutput?printPages(els):await window.desktop.print(')
    change("<legend>{t('appPrintPrinter')}</legend>","<legend>{t('appPrintPrinter')}</legend>{zxOutput&&<p>在浏览器打印窗口选择设备、份数及双面选项。</p>}")
    change('className="print-select"\n                value={deviceName}', 'className="print-select" disabled={zxOutput}\n                value={deviceName}')
    return 'import {zxOutput,printPages} from '+entry('word-export')+'\n'+source
  }
  if(file.endsWith('/apps/docs/src/renderer/components/Ribbon.tsx')){
    before('\n                {convertItems}',`                {zxOutput&&<button disabled={!hasDoc} onClick={()=>{
                  setDropdown(null)
                  window.dispatchEvent(new Event('zx-print-word'))
                }}>{t('appPrintTitle')}… <span className="file-menu-key">Ctrl+P</span></button>}`)
    return 'import {zxOutput} from '+entry('word-export')+'\n'+source
  }
  if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    const hook='const printDoc = useCallback(() => printDocImpl(fileCtxRef.current), [])'
    change(hook,hook+`
  useEffect(()=>{
    if(!zxOutput)return
    const print=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='p'){
        e.preventDefault();e.stopImmediatePropagation()
        if(!showPrintDialogRef.current)printDoc()
      }
    }
    window.addEventListener('keydown',print,true)
    window.addEventListener('zx-print-word',printDoc)
    return ()=>{window.removeEventListener('keydown',print,true);window.removeEventListener('zx-print-word',printDoc)}
  },[printDoc])`)
    return 'import {zxOutput} from '+entry('word-export')+'\n'+source
  }
  return source
}
