import {fileURLToPath} from 'node:url'
const entry=file=>JSON.stringify(fileURLToPath(new URL('../src/web/'+file,import.meta.url)).replaceAll('\\','/'))

export function sheetBrowserHooks(file,code,replace){
  if(!file.includes('/apps/sheets/src/renderer/'))return code
  const session=entry('sheet-session.ts')
  const change=(before,after)=>{code=replace(code,before,after)}
  if(file.endsWith('/merge-workbooks.ts')){
    code='import {sheetBrowser,sheetFiles,selectForMerge} from '+session+'\n'+code
    change('    const sources = await window.desktopApi.selectWorkbooksForMerge()',`    const active=lazyWorkbookRef.current
    const sources = sheetBrowser?await selectForMerge():await window.desktopApi.selectWorkbooksForMerge()
    if(sheetBrowser&&(active!==lazyWorkbookRef.current||workbookStructureLocked(active)))throw Error('工作簿或权限已变化。')`)
    change('  const sources = await window.desktopApi.openWorkbooksForMerge(paths)',
      '  const sources = sheetBrowser?sheetFiles?.open(paths):await window.desktopApi.openWorkbooksForMerge(paths)')
  }
  if(file.endsWith('/ai/files-skill.ts')){
    code='import {sheetBrowser,sheetFiles} from '+session+'\n'+code
    change('      const result = await window.desktopApi.readAttachment(att.path, offset, READ_CHUNK_CHARS)',`      const result = sheetBrowser?
        sheetFiles?.read(att.path,offset,READ_CHUNK_CHARS)??{ok:false,error:'请重新添加附件。'}:
        await window.desktopApi.readAttachment(att.path, offset, READ_CHUNK_CHARS)`)
  }
  if(file.endsWith('/formula-stream-hold.ts')){
    code='import {finishImport as zxFinishImport} from '+entry('viewport.ts')+'\n'+code
    change('schedule: (() => void) | null','schedule: ((delay?: number) => void) | null')
    change('const schedule = () => {','const schedule = (delay = FORMULA_STREAM_HOLD_MS + 20) => {')
    change('setTimeout(flush, FORMULA_STREAM_HOLD_MS + 20)','setTimeout(flush, delay)')
    change('zxWaitForSaveCalculation(runtime: UniverRuntime)','zxWaitForSaveCalculation(runtime: UniverRuntime, initial = false)')
    change('  const hold = states.get(runtime)','  const hold = states.get(runtime)\n  if(initial)await zxFinishImport(hold)')
  }
  if(file.endsWith('/univer-sync.ts')){
    // Keep the original dense payload in Electron. The Web bridge must not
    // clear formulas owned by the dependency closure while moving the window.
    change('  const range = createBufferedRange(\n    normalizeVisibleRange(visible, screenRowCount, screenColumnCount),',`  const view = normalizeVisibleRange(visible, screenRowCount, screenColumnCount)
  const loadedWindow = state.loadedRanges.get(sheetId)
  const reuseWindow = zxHostedGrid && viewportStart && loadedWindow && !state.flags.preloadRunning &&
    !state.loadingKeys.has(sheetId) && !state.retryTimers.has(sheetId) && !state.decorationsPendingSheets.has(sheetId) &&
    zxCanReuseWindow(loadedWindow, view, screenRowCount, screenColumnCount)
  const range = reuseWindow ? loadedWindow : createBufferedRange(
    view,`)
    code='import {canReuseWindow as zxCanReuseWindow,viewportValues as zxViewportValues} from '+entry('viewport.ts')+'\n'+code
    code+=`\nconst zxHostedGrid=location.protocol==='https:'&&!!document.querySelector('meta[name="zx-parent"]')\n`
    for(const indent of ['        ','      ']){
      const call=indent+'worksheet.getRange(clearStartRow, clearStartColumn, clearRows, clearColumns).setValues('
      change('\n'+call+'wipe)','\n'+call+'zxViewportValues(wipe,clearStartRow,clearStartColumn,zxHostedGrid?pinnedKeys:undefined))')
    }
    const fill='worksheet.getRange(range.startRow, range.startColumn, rows, columns).setValues('
    change(fill+'matrix)',fill+'zxViewportValues(matrix,range.startRow,range.startColumn,zxHostedGrid?pinnedKeys:undefined))')
  }
  if(file.endsWith('/save-actions.ts')){
    code='import {saveCaches as zxSaveCaches} from '+entry('continuity.ts')+'\n'+code
    change('  const formulaValues = dedupeFormulaValues([','  const zxLiveValues = dedupeFormulaValues([')
    change('    ...journaledValues,\n  ])','    ...journaledValues,\n  ])\n  const formulaValues = ctx.zxCheckCaches ? zxSaveCaches(state,zxLiveValues) : zxLiveValues')
  }
  if(file.endsWith('/App.tsx')){
    code='import {saveWithReopen as zxSaveWithReopen} from '+entry('reopen.ts')+'\n'+code
    change('const result=await handleSaveImpl(saveContext(), mode, quiet, explicitTarget, defaultName)',`const result=sheetBrowser
        ? await zxSaveWithReopen({...saveContext(),zxCheckCaches:runtime&&!isManualCalculation(runtime)},
            ctx=>handleSaveImpl(ctx,mode,quiet,explicitTarget,defaultName),
            busy=>{
              workbookOpeningRef.current=busy
              setOpeningWorkbook(busy)
              if(!busy)focusSheetGrid()
            })
        : await handleSaveImpl(saveContext(),mode,quiet,explicitTarget,defaultName)`)

    code='import {ensureClosure as zxEnsureClosure} from '+entry('viewport.ts')+'\n'+code
    const activate='activateFormulaClosure(runtime, lazyWorkbookRef, setMessage)'
    // Reuse the native opening mask and focus restoration. Installing a
    // deferred closure after accepting keys can replace the active cell
    // during the first edit. Keep the delayed native path in Electron.
    change('          () => opts?.onInitialRangeLoaded?.(),',`          async () => {
            if(sheetBrowser&&!state.formulaMode&&lazyWorkbookRef.current===state){
              try{
                await zxEnsureClosure(state,()=>${activate})
                if(lazyWorkbookRef.current!==state)return
                if(state.closure.status==='active'&&state.cachedFormulaValues.size&&!isManualCalculation(runtime))
                  await zxWaitForSaveCalculation(runtime, true)
              }catch{
                if(lazyWorkbookRef.current===state)setMessage('公式未就绪，保存时将再次检查。')
              }
            }
            if(!sheetBrowser||opts?.continueChat||lazyWorkbookRef.current===state)opts?.onInitialRangeLoaded?.()
          },`)
    change('            void '+activate,`            if(!sheetBrowser)void ${activate}`)
    // Reuse the existing calculation timeout and edit-revision check. Do not
    // turn a save into a recalculation in manual mode or force a full load.
    change('        if(automatic||charts){',`        const zxStreamSave=sheetBrowser&&!state.formulaMode&&!isManualCalculation(runtime)
        if(automatic||charts||zxStreamSave){`)
    change('            if(automatic)await zxWaitForSaveCalculation(runtime)',`            if(zxStreamSave)await zxEnsureClosure(state,()=>${activate})
            if(state!==lazyWorkbookRef.current)return {ok:false}
            if(zxStreamSave&&state.closure.status==='pending')throw Error('Formula initialization incomplete')
            if(automatic||(zxStreamSave && state.closure.status==='active'&&state.cachedFormulaValues.size)){
              await zxWaitForSaveCalculation(runtime)
            }`)
    // Keep streaming value-mode workbooks until a command requests all rows.
    change('if (autoFullLoadsAtOpen(cellCounts)) {','if (!sheetBrowser && autoFullLoadsAtOpen(cellCounts)) {')
    code='import {sheetBrowser,sheetFiles} from '+session+'\n'+code
    change('  async function handlePickAttachments(): Promise<void> {',`  async function localAttach(files:File[]){
    if(!sheetFiles){setAttachNotice('请先连接智询模型再添加表格。');return}
    if(!files.length)return
    setAttachNotice(null)
    try{
      const accepted=await sheetFiles.add(files)
      if(accepted.length)mergeAttachments({accepted,rejected:[]})
    }catch(error){setAttachNotice(error instanceof Error?error.message:'无法读取表格。')}
  }
  async function handlePickAttachments(): Promise<void> {
    if(sheetBrowser){
      if(!sheetFiles){setAttachNotice('请先连接智询模型再添加表格。');return}
      await zxSuite.areaMaterials(()=>document.getElementById('zx-sheet-picker')?.click(),localAttach,setAttachNotice)
      return
    }`)
    change('        onPickAttachments={() => void handlePickAttachments()}',`        onLocalFiles={localAttach}
        onPickAttachments={() => void handlePickAttachments()}`)
    change("    void window.desktopApi.zxAttachment('clear').catch(()=>{})",`    if(sheetBrowser){
      sheetFiles?.clear()
      attachmentsRef.current=[]
    }else void window.desktopApi.zxAttachment('clear').catch(()=>{})`)
    change('    const id=attachmentsRef.current.find(a=>a.path===path)?.zxPreviewTicket',`    if(sheetBrowser){
      sheetFiles?.remove(path)
      attachmentsRef.current=attachmentsRef.current.filter(a=>a.path!==path)
    }
    const id=attachmentsRef.current.find(a=>a.path===path)?.zxPreviewTicket`)
  }
  if(file.endsWith('/ExcelShell.tsx')){
    change('  onPickAttachments,','  onPickAttachments,onLocalFiles,')
    change('  readonly onPickAttachments: () => void','  readonly onLocalFiles:(files:File[])=>void\n  readonly onPickAttachments: () => void')
    change('          onPickAttachments={onPickAttachments}', '          onLocalFiles={onLocalFiles}\n          onPickAttachments={onPickAttachments}')
  }
  if(file.endsWith('/ai/AiChatPanel.tsx')){
    code='import {sheetBrowser,sheetFiles,sheetTypes} from '+session+'\nimport {useSheetPreview} from '+entry('sheet-preview.tsx')+'\nimport '+entry('sheet-preview.css')+'\n'+code
    change('  onPickAttachments,','  onPickAttachments,onLocalFiles,')
    change('  readonly onPickAttachments: () => void','  readonly onLocalFiles:(files:File[])=>void\n  readonly onPickAttachments: () => void')
    change('  const {previewButton,dismiss}=useAttachmentPreview((card,image)=>',`  const browserPreview=useSheetPreview()
  const nativePreview=useAttachmentPreview((card,image)=>`)
    change('  useEffect(()=>{if(!attachments.length&&!chat.length&&!historicChat.length)dismiss()}',`  const {previewButton,dismiss}=sheetBrowser?browserPreview:nativePreview
  useEffect(()=>{if(!attachments.length&&!chat.length&&!historicChat.length)dismiss()}`)
    change('    const paths = Array.from(e.dataTransfer.files)',`    if(sheetBrowser)return onLocalFiles(Array.from(e.dataTransfer.files))
    const paths = Array.from(e.dataTransfer.files)`)
    change('  const onPasteFiles = (files: File[]): void => {',`  const onPasteFiles = (files: File[]): void => {
    if(sheetBrowser)return onLocalFiles(files)`)
    change('        {attachNotice &&',`        {browserPreview.reader}
        {sheetFiles&&<input hidden id="zx-sheet-picker" type="file" aria-label="选择表格附件" multiple accept={sheetTypes}
          onChange={e=>{const added=Array.from(e.currentTarget.files??[]);e.currentTarget.value='';onLocalFiles(added)}}/>}
        {attachNotice &&`)
  }
  return code
}
