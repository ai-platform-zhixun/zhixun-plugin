import {fileURLToPath} from 'node:url'
const entry=JSON.stringify(fileURLToPath(new URL('../src/web/suite.ts',import.meta.url)).replaceAll('\\','/'))

// Adapt renderer commands only in an authorized Web iframe. Keep each native
// job builder, editor state machine and desktop IPC path intact.
export function suiteWeb(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  const after=(a,b)=>change(a,a+'\n'+b)
  if(file.endsWith('/apps/docs/src/renderer/editor/wrap-obstacles.ts')){
    const modulePath=JSON.stringify(fileURLToPath(new URL('../src/web/viewport.ts',import.meta.url)).replaceAll('\\','/'))
    // Decoration cleanup must still run when the last float is removed.
    const start='  const pmRect = pm.getBoundingClientRect()'
    change(start,`  if(location.protocol==='https:' && document.querySelector('meta[name="zx-parent"]') &&
      !pageReaderShadow.enabled && !key.getState(view.state)?.find().length &&
      !pm.querySelector('.doc-protected-floating,[data-obs-mode="1"],'+SIDE_IMG_SEL) &&
      zxPlainFlow(pageLeads,headerObstaclesOf))return false
`+start)
    return 'import {plainFlow as zxPlainFlow} from '+modulePath+'\n'+code
  }
  const continuity=JSON.stringify(fileURLToPath(new URL('../src/web/continuity.ts',import.meta.url)).replaceAll('\\','/'))
  if(file.endsWith('/apps/docs/src/renderer/file-actions.ts')){
    change('async function writeRecoveryCopy(ctx: FileActionContext): Promise<void>', 'async function writeRecoveryCopy(ctx: FileActionContext): Promise<boolean|void>')
    change('    await window.desktop.writeRecoveryCopy(doc.filePath, buffer)', '    return (await window.desktop.writeRecoveryCopy(doc.filePath, buffer))?.ok===true')
    return code
  }else if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    code='import {checkpointOnce as zxCheckpointOnce} from '+continuity+'\n'+code
    change('      void writeRecoveryCopyImpl(fileCtxRef.current)\n    }, 30_000)',`      const ctx=fileCtxRef.current
      if(!zxSuite.hosted){
        void writeRecoveryCopyImpl(fileCtxRef.current)
        return
      }
      if(!ctx?.doc?.filePath)return
      if(ctx?.editor&&!ctx.editor.view.composing)
        void saveDraft(ctx.editor.state.doc,async()=>await writeRecoveryCopyImpl(ctx)===true)
    }, zxSuite.hosted?2000:30_000)
    const saveDraft=zxCheckpointOnce()
    const guard=(event:BeforeUnloadEvent)=>{
      if(isDocDirty(fileCtxRef.current)){event.preventDefault();event.returnValue=''}
    }
    if(zxSuite.hosted)window.addEventListener('beforeunload',guard)`)
    change('    return () => window.clearInterval(timer)\n  }, [tornDown])',
      "    return () => {window.removeEventListener('beforeunload',guard);window.clearInterval(timer)}\n  }, [tornDown])")
  }else if(file.endsWith('/apps/sheets/src/renderer/App.tsx')){
    code='import {checkpointOnce as zxCheckpointOnce} from '+continuity+'\n'+code
    change("      void handleSaveRef.current('recovery')\n    }\n    const id = window.setInterval(tick, 30_000)", `      if(!zxSuite.hosted){void handleSaveRef.current('recovery');return}
      void saveDraft(zxEditVersion.current,async()=>(await handleSaveRef.current('recovery')).ok)
    }
    const saveDraft=zxCheckpointOnce()
    const guard=(event:BeforeUnloadEvent)=>{
      const state=lazyWorkbookRef.current
      if(state&&(journalSize(state.editJournal)||editingCellRef.current||redactionsPendingSave())){
        event.preventDefault();event.returnValue=''
      }
    }
    if(zxSuite.hosted)window.addEventListener('beforeunload',guard)
    const id = window.setInterval(tick,zxSuite.hosted?2000:30_000)`)
    change('zxSuite.hosted?2000:30_000)\n    return () => window.clearInterval(id)',
      "zxSuite.hosted?2000:30_000)\n    return () => {window.removeEventListener('beforeunload',guard);window.clearInterval(id)}")

    after("async function handleInspectWorkbook(choice?:string,id?:string): Promise<void|'cancelled'> {",
      "    if(zxSuite.hosted&&!choice&&!id&&lazyWorkbookRef.current){await zxSuite.zxWordFile('open');return}")
    after("  ): Promise<SaveOutcome> {\n    // Manual and AI saves take the same gate as the timers: a recovery copy",
      "    if(zxSuite.hosted&&mode==='save-as'&&!quiet&&!explicitTarget){if(await commitActiveEditor())await zxSuite.zxWordFile('save-as');return {ok:false}}")
    after("        onSaveAs={() => void handleSave('save-as')}", "        zxPrintAction={action=>menuActionRef.current(action)}")
  }else if(file.endsWith('/apps/sheets/src/renderer/ExcelShell.tsx')){
    after('  readonly onSaveAs: () => void',"  readonly zxPrintAction:(action:'export-pdf'|'print')=>void")
    after('  onSaveAs,','  zxPrintAction,')
    after('            <SaveAsIcon />\n          </button>', `          {zxSuite.hosted&&<>
            <button type="button" className="qa-btn" disabled={!canSaveAs} aria-label="导出 PDF" data-tip="导出 PDF"
              style={{width:'auto',padding:'0 6px',fontSize:12}} onClick={()=>zxPrintAction('export-pdf')}>PDF</button>
            <button type="button" className="qa-btn" disabled={!canSaveAs} aria-label="打印" data-tip="打印"
              style={{width:'auto',padding:'0 6px',fontSize:12}} onClick={()=>zxPrintAction('print')}>打印</button>
          </>}`)
  }else if(file.endsWith('/apps/sheets/src/renderer/visual-actions.ts')){
    after("export function handleInsertPicture(ctx: VisualActionContext): void {\n  if (!pictureTargetReady(ctx)) return",
      '  if(zxSuite.hosted){void zxSuite.imageFile().then(file=>{if(file)handleInsertPictureFile(ctx,file)});return}')
  }else if(file.endsWith('/apps/sheets/src/renderer/page-layout-actions.ts')){
    change('listPrinters: () => window.desktopApi.listPrinters()', 'listPrinters: () => zxSuite.hosted ? Promise.resolve([]) : window.desktopApi.listPrinters()')
    change('await window.desktopApi.printWorkbook(', 'await (zxSuite.hosted?zxSuite.sheetPrint:window.desktopApi.printWorkbook)(')
    if(code.split('await window.desktopApi.exportPdf(').length!==3)throw Error('Sheet export hooks changed')
    code=code.replaceAll('await window.desktopApi.exportPdf(', 'await (zxSuite.hosted?zxSuite.sheetPdf:window.desktopApi.exportPdf)(')
  }else if(file.endsWith('/apps/slides/src/renderer/App.tsx')){
    after('  const openDialog = useCallback(async () => {',"    if(zxSuite.hosted){await zxSuite.zxWordFile('open');return}")
  }else if(file.endsWith('/apps/slides/src/renderer/export-fonts.ts')){
    // CSS font URLs are relative to their stylesheet, not the Web iframe.
    change('data = fetch(url)',"data = fetch(zxSuite.hosted?new URL(url,sheet.href||document.baseURI).href:url)")
  }else if(file.endsWith('/apps/slides/src/renderer/file-actions.ts')){
    change('  await saveAsWithName(getCtx, null)',"  if(zxSuite.hosted){await zxSuite.zxWordFile('save-as');return}\n  await saveAsWithName(getCtx, null)")
    change('const target = outPath ?? (await window.slidesApi.pickExportPdfPath(', "const target = zxSuite.hosted?'browser':outPath ?? (await window.slidesApi.pickExportPdfPath(")
    change('const links = await collectPdfLinks(ctx)','const links = zxSuite.hosted?[]:await collectPdfLinks(ctx)')
    change('await window.slidesApi.exportPdf(', 'await (zxSuite.hosted?zxSuite.slidePdf:window.slidesApi.exportPdf)(')
  }else if(file.endsWith('/apps/slides/src/renderer/insert-actions.ts')){
    change('await window.slidesApi.insertImage(ctx.current, FIT_WIDTH)','zxSuite.hosted?await zxSuite.slideImage(window.slidesApi,ctx.current,FIT_WIDTH):await window.slidesApi.insertImage(ctx.current, FIT_WIDTH)')
  }else if(file.endsWith('/apps/slides/src/renderer/components/PrintDialog.tsx')){
    change('window.slidesApi\n      .listPrinters()', ';(zxSuite.hosted?Promise.resolve([]):window.slidesApi.listPrinters())')
    change('const r = await window.slidesApi.printSlides({', "const r = zxSuite.hosted?await zxSuite.browserPrint(buildPrintDocumentHtml({srcs:selected.map(i=>'data:image/png;base64,'+pngs[i]),ratio:first.widthPx/first.heightPx,layout,notes:selected.map(i=>notes[i]??''),orientation,order,frame})):await window.slidesApi.printSlides({")
  }else return code
  return 'import * as zxSuite from '+entry+'\n'+code
}
