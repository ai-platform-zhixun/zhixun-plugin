import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { kwSource } from './dev-paths.mjs'
import {sheetSources} from './sheets-sources.mjs'
const taskSource=JSON.stringify(fileURLToPath(new URL('../src/sheet-tasks.ts',import.meta.url)).replaceAll('\\','/'))
const authoritySource=JSON.stringify(fileURLToPath(new URL('../src/sheet-authority.ts',import.meta.url)).replaceAll('\\','/'))
const source=name=>readFileSync(new URL('../src/sheets-'+name+'.ts',import.meta.url),'utf8')
const main=source('main')
const editor=source('editor')

/** Build against the pinned KnowWork source without editing its checkout. */
export function withSheets(file,code,replace,brand){
  if(file.includes('/apps/sheets/src/renderer/'))code=sheetSources(file,code,replace)
  const change=(from,to)=>{code=replace(code,from,to)}
  if(file.endsWith('/apps/sheets/src/renderer/i18n/ai/zh.ts')){
    change("aiWorkedSteps: '已完成 · {n} 个步骤'", "aiWorkedSteps: '操作记录 · {n} 个步骤'")
    change("aiUndelivered: '未发送成功'", "aiUndelivered: '本轮未完成'")
  }
  if(file.endsWith('/apps/sheets/src/renderer/WorkbookVisuals.tsx')){
    // The horizontal axis estimates Latin advances. Full-width category
    // labels need a complete em, including when we budget wrapped lines.
    change('    const charUnits = CHAR_EM * catFont',`    const wideLabel = (label: string) => /[\\u2e80-\\u9fff\\uac00-\\ud7af\\uf900-\\ufaff\\uff01-\\uff60]/u.test(label)
    const charUnits = categories.some(wideLabel) ? catFont : CHAR_EM * catFont`)
    change('      const lines = canWrap ? categoryTickLines(label, labelWidth, charUnits) : [label]',`      if(wideLabel(label)){
        const chars=Array.from(label)
        if(chars.length<=budget)return [label]
        const tail=canWrap?chars.slice(budget):chars
        const last=tail.length<=budget?tail.join(''):tail.slice(0,budget-1).join('')+'…'
        return canWrap?[chars.slice(0,budget).join(''),last]:[last]
      }
      const lines = canWrap ? categoryTickLines(label, labelWidth, charUnits) : [label]`)
  }
  if(file.endsWith('/apps/sheets/src/main/sheets-main.ts')){
    code='import {sheetPreviewGrants} from '+JSON.stringify(fileURLToPath(new URL('../src/sheet-preview-grants.ts',import.meta.url)).replaceAll('\\','/'))+'\n'+code
    change('    return collectAttachments(selection.filePaths)',`    const files=collectAttachments(selection.filePaths)
    const grants=sheetPreviewGrants(sessionFor(event))
    return {...files,accepted:await grants.issue(files.accepted)}`)
    change('  ipcMain.handle(IPC_CHANNELS.filesPick,',`  ipcMain.handle('zx-sheets:attachment',(event,op,id)=>{
    const grants=sheetPreviewGrants(sessionFor(event))
    if(op==='clear'){grants.clear();return true}
    if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw Error('无效预览凭据。')
    if(op==='release'){grants.release(id);return true}
    if(op==='read')return grants.read(id).catch(()=>{throw Error('原件已变化或不可用，请重新添加。')})
    throw Error('无效预览操作。')
  })
  ipcMain.handle(IPC_CHANNELS.filesPick,`)
    change('ipcMain.handle(IPC_CHANNELS.selectWorkbook, async (event) => {',`ipcMain.handle('zx-sheets:list',event=>{
    sessionFor(event)
    return zxBooks().map(({path,...row})=>row)
  })
  ipcMain.handle(IPC_CHANNELS.selectWorkbook, async (event, choice) => {`)
    change('const result = await openSelectedWorkbook(event)','const result = await openSelectedWorkbook(event,await zxSelectBook(choice))')
    // A new workbook has a temporary XLSX backing. Its path must not become
    // a permanent chat key. The native save flow rebinds unsaved-* on first save.
    change('return sheetsTabs.get(senderId)?.sessions.get(sessionId)?.path ?? null',`const session = sheetsTabs.get(senderId)?.sessions.get(sessionId)
  return session?.unsavedNew ? null : session?.path ?? null`)
    change('if (!prepared.unsavedNew) workbookOpenedHook?.(event.sender, path)',`if (!prepared.unsavedNew) {
      zxNoteBook(path)
      workbookOpenedHook?.(event.sender, path)
    }`)
    change('    // The file on disk now carries these edits','    if (!csvInPlace) zxNoteBook(targetPath)\n    // The file on disk now carries these edits')
    return code+'\n'+main
  }
  if(file.endsWith('/packages/xlsx-gateway/src/domain/chart-visual.ts')){
    // The range reader caps a chart at 2000 cells. Each series can travel
    // through the desktop API with at most 1000 points. Never cache a prefix.
    change('const MAX_CHART_ROWS = 500','const MAX_CHART_ROWS = 1000')
    change('  const body = (hasHeaderRow ? grid.slice(1) : grid).slice(0, MAX_CHART_ROWS)',
      '  const body = hasHeaderRow ? grid.slice(1) : grid\n  if(body.length>MAX_CHART_ROWS)return null')
    change('  const body = source.slice(1, MAX_CHART_ROWS + 1)',
      '  const body = source.slice(1)\n  if(body.length>MAX_CHART_ROWS)throw Error("单个系列超过 1000 个点，请先汇总。")')
  }
  if(file.endsWith('/apps/sheets/src/renderer/univer-sync.ts')){
    change("    throw new Error(t('appRangeTooManyCells', { range, max: 2000 }))\n  if (state.formulaMode)",
      "    throw new Error(t('appRangeTooManyCells', { range, max: 2000 }))\n"+
      "  if(Math.max(bounds.endRow-bounds.startRow,bounds.endColumn-bounds.startColumn)>=1000)throw Error('单个方向最多选择 1000 格，请先汇总或缩小范围。')\n  if (state.formulaMode)")
    // Univer treats a style-only setValues on a formula cell as a formula deletion.
    // Replay the current formula, including shared-formula IDs, with each style patch.
    change('    // The set-range-values mutation merges style patches',`    const prior=(entry.styleReset||entry.style)?worksheet.getSheet().getCellRaw(entry.row,entry.column):null
    const keepFormula=prior?.f||prior?.si?{f:prior.f,si:prior.si}:{}
    // The set-range-values mutation merges style patches`)
    change('cellRange.setValues([[{ s: null } as unknown as ICellData]])','cellRange.setValues([[{ ...keepFormula, s: null } as unknown as ICellData]])')
    change('cellRange.setValues([[{ s: fromNeutralStyle(entry.style) as IStyleData }]])','cellRange.setValues([[{ ...keepFormula, s: fromNeutralStyle(entry.style) as IStyleData }]])')
    change('cellRange.setValues([[{ custom: { ...existing, ...flags } }]])','cellRange.setValues([[{ ...keepFormula, custom: { ...existing, ...flags } }]])')
  }
  if(file.endsWith('/apps/sheets/src/renderer/ai/tools.ts')){
    change('  if (raw === undefined || raw === null) return { sheetId: undefined }',
      '  if (raw === undefined || raw === null) return { sheetId: info.selectionFrozen ? info.sheetId : undefined }')
    change('  proposeOperations(\n    operations:', '  zxCanRead?:()=>boolean\n  proposeOperations(\n    operations:')
    // Read at finalization, after recalc. Do not expand the operation's range
    // to neighbouring cells or copy workbook content into a model tool result.
    const anchor='        if (formulaCells.length === 0) {'
    change(anchor,`        const zxReadback=()=>{
          if(!deps.zxCanRead?.())return []
          const cells=outcome.plan.cellChanges
          if(!cells.length||cells.some(c=>c.sheetId!==cells[0].sheetId))return []
          const id=cells[0].sheetId
          const addresses=[...new Set(cells.slice(0,8).map(c=>c.address))]
          const data=deps.readCells(addresses,id)
          const masks=deps.redactions?.()??NO_REDACTIONS
          return addresses.map(address=>{
            const raw=data[address]?.value
            const value=typeof raw==='number'?modelCellValueAt(masks,id,address,raw):null
            return {address,value}
          })
        }
`+anchor)
    change('          return { output: base, mutated: true, summary }','          return { output: base, mutated: true, summary, zxReadback }')
    change('            mutated: true,\n            summary,','            mutated: true,\n            summary, zxReadback,')
    // A formula hold during import can outlast the upstream fixed 300 ms delay.
    // Wait for actual results across all affected sheets, sharing one deadline.
    change('          const lines: string[] = []\n          const redactions = deps.redactions?.() ?? NO_REDACTIONS',`          const deadline=performance.now()+5000
          while(performance.now()<deadline){
            if(deps.zxCanRead&&!deps.zxCanRead())return {output:base,mutated:true,summary,zxReadback}
            const pending=[...bySheet].some(([id,addresses])=>{
              const cells=deps.readCells(addresses,id)
              return addresses.some(addr=>cells[addr]?.formula && cells[addr].value==null)
            })
            if(!pending)break
            await new Promise(resolve=>setTimeout(resolve,100))
          }
          const lines: string[] = []
          const redactions = deps.redactions?.() ?? NO_REDACTIONS`)
    change("      'charts(add_chart/edit_chart/delete_visual/add_sparkline/add_shape/edit_shape/add_image) | ' +",
      "      'charts(add_chart/edit_chart/delete_visual/add_sparkline/add_shape/edit_shape/add_image). Create sheets first, refresh sheet IDs, then write the data. Check formula results and send add_chart in a separate batch after the source is ready. ' +")
  }
  if(file.endsWith('/apps/sheets/src/renderer/visual-edit-sync.ts')){
    change('async function runChartDataSync(ctx: VisualSyncContext): Promise<void> {',`const zxSyncJobs=new WeakMap<object,Promise<void>>()
export async function zxFlushCharts(ctx: VisualSyncContext):Promise<void>{
  const queue=ctx.chartSyncRef.current
  if(queue.timer){clearTimeout(queue.timer);queue.timer=null}
  await runChartDataSync(ctx)
}
function runChartDataSync(ctx:VisualSyncContext):Promise<void>{
  const key=ctx.chartSyncRef.current
  const next=(zxSyncJobs.get(key)??Promise.resolve()).catch(()=>{}).then(()=>zxSyncNow(ctx))
  zxSyncJobs.set(key,next)
  return next
}
async function zxSyncNow(ctx: VisualSyncContext): Promise<void> {`)
    change('    void runChartDataSync(ctx)','    void runChartDataSync(ctx).catch(()=>ctx.setMessage("图表数据刷新失败，请核对来源后重试。"))')
  }
  if(file.endsWith('/apps/sheets/src/renderer/ai/workbook-readers.ts')){
    // File metadata predates unsaved input. Include the same journal cells
    // and bulk fills as aggregate_range without scanning the entire grid.
    change('        const extent = lazySheetScreenExtent(state, sheet.getSheetId())', `        const id=sheet.getSheetId()
        const extent=lazySheetScreenExtent(state,id)??{rows:0,columns:0}
        for(const cell of state.editJournal.cells.get(id)?.values()??[]){
          if(!cell.hasValue)continue
          extent.rows=Math.max(extent.rows,cell.row+1)
          extent.columns=Math.max(extent.columns,cell.column+1)
        }
        for(const fill of state.editJournal.bulkConstantFills.get(id)??[]){
          extent.rows=Math.max(extent.rows,fill.endRow+1)
          extent.columns=Math.max(extent.columns,fill.endColumn+1)
        }`)
    // Default reads and the context's sheetId must agree with the frozen selection.
    change("  if (state) {\n    const worksheet = workbook?.getActiveSheet()\n    if (!workbook || !worksheet)",`  if (state) {
    const worksheet = frozen ? workbook?.getSheetBySheetId(frozen.sheetId) : workbook?.getActiveSheet()
    if (!workbook || !worksheet)`)
  }
  if(file.endsWith('/apps/sheets/src/renderer/formula-stream-hold.ts'))code+=`
/** The engine may report "nothing started" while the importer still holds dirty ranges. */
export async function zxWaitForSaveCalculation(runtime: UniverRuntime): Promise<void> {
  const hold = states.get(runtime)
  const deadline = performance.now() + 8000
  do {
    const remaining = deadline - performance.now()
    if (remaining <= 0) throw new Error('Formula calculation did not settle before saving')
    await runtime.univerAPI.getFormula().onCalculationResultApplied(remaining)
  } while (hold && (hold.timer !== null || hold.vetoed || hold.fullRecalc ||
    Date.now() - hold.lastChunkAt < FORMULA_STREAM_HOLD_MS))
}
`
  if(file.endsWith('/apps/sheets/src/renderer/App.tsx')){
    code='import {awaitSheetSave} from '+JSON.stringify(fileURLToPath(new URL('../src/sheet-save.ts',import.meta.url)).replaceAll('\\','/'))+'\nimport {sheetAuthority,permitsSheetBatch} from '+authoritySource+'\n'+code
    change('    return proposeOperationsImpl(planContext(), operations, summary)',`    const grant=zxSheetGrant.current
    if(zxRun.current.changed)return {ok:false,error:zxConflict}
    if(!grant||!zxRun.current.active||grant.book!==lazyWorkbookRef.current||
      !permitsSheetBatch(grant.authority,operations,grant.original,grant.active,grant.range)){
      return {ok:false,error:'操作超出本轮授权。请只处理指定的单元格或新建的结果表。'}
    }
    return proposeOperationsImpl(planContext(), operations, summary)`)
    change('    const outcome = runDeterministicPlan(instruction)',`    const outcome = sheetAuthority(instruction).kind==='edit'
      ? runDeterministicPlan(instruction)
      : {text:'当前模型不可用，未执行操作。请稍后重试，或继续手动编辑。',isError:true}`)
    // Even a new empty book has a backing XLSX. Inspect live cells without
    // serializing the workbook, and account for rows still outside the grid.
    const contentStart=code.indexOf('      // A file opened from disk always counts as having content.')
    const contentEnd=code.indexOf('    })\n  }, [])',contentStart)
    const content=code.slice(contentStart,contentEnd)
    if(contentStart<0||!content.includes('snapshot.sheets'))throw Error('Unknown workbook content check')
    change(content,`      const state=lazyWorkbookRef.current
      if(state && !state.flags.preloadComplete && workbookCellCounts(state.file.sheets).valueCells>0)return true
      const workbook=univerRef.current?.univerAPI.getActiveWorkbook()
      if(!workbook)return false
      return workbook.getSheets().some(sheet=>{
        let found=false
        sheet.getSheet().getCellMatrix().forValue((_row,_column,cell)=>{
          if(cell?.f || cell?.p || (cell?.v!=null && String(cell.v)!=='')){
            found=true
            return false
          }
          return undefined
        })
        return found
      })
`)
    change('import { installFormulaStreamHold }', 'import { installFormulaStreamHold, zxWaitForSaveCalculation }')
    const start=code.indexOf('  useEffect(() => {\n    const handlers = mcpSheetHandlersRef')
    const end=code.indexOf('  /// Re-renders the floating visuals',start)
    if(start<0||end<start||!code.slice(start,end).includes('installSheetsMcpBridge'))throw Error('Unknown Sheets bridge')
    change(code.slice(start,end),editor+'\n')
    // A file switch reuses the same React root. Drop the previous live turns,
    // model context and attachments before restoring the next file's history.
    // A save also replaces the session but keeps the same conversation.
    change('  function handleNewChat(): void {',`  function handleNewChat(): void {
    zxResetBookChat()
    setMessage(t('appNewConversation'))
  }

  function zxResetBookChat(): void {
    void window.desktopApi.zxAttachment('clear').catch(()=>{})`)
    change('  function handleRemoveAttachment(path: string): void {',`  function handleRemoveAttachment(path: string): void {
    const id=attachmentsRef.current.find(a=>a.path===path)?.zxPreviewTicket
    if(id)void window.desktopApi.zxAttachment('release',id).catch(()=>{})`)
    change("    lazyPreviewRef.current = null\n    setMessage(t('appNewConversation'))","    lazyPreviewRef.current = null")
    change('    if (opts?.continueChat) chatContinuesRef.current = true',`    if (opts?.continueChat) chatContinuesRef.current = true
    else if (workbookFile) {
      zxResetBookChat()
      setPrompt('')
    }`)
    // On a failed continuation the model context is rolled back, but the
    // workbook is not. Never offer a replay of an already applied batch.
    change('        onError: (error) => {\n          setMessage(error)',`        onError: (error) => {
          const applied=runMutatedRef.current
          if(applied)error='部分修改已应用，后续操作未完成。'+error+' 请核对修改明细，继续处理剩余内容或撤销。'
          setMessage(error)`)
    change("                next[i] = { ...entry, undelivered: true }",
      "                if(!applied)next[i] = { ...entry, undelivered: true }")
    // After an edit the terminal answer comes from the workbook. Do not
    // stream speculative recalculations while that read-back is pending.
    change('        onText: (text) => {','        onText: (text) => {\n          if(runMutatedRef.current)return')
    change('  resetCalculationMode,','  isManualCalculation,\n  resetCalculationMode,')
    change('  flushPendingChartDataSync,','  zxFlushCharts,\n  flushPendingChartDataSync,')
    change('      proposeOperations,\n      createDocument:', '      zxCanRead:()=>zxRun.current.active&&!zxRun.current.changed,\n      proposeOperations,\n      createDocument:')
    // Calculated values can feed a chart on a different sheet from the manual edit.
    // Keep them out of the user-edit journal while notifying the native chart sync.
    change('        if (options?.fromFormula) return\n        // The copy finished',`        if(options?.fromFormula){
          const state=lazyWorkbookRef.current
          if(event.id===SET_RANGE_VALUES_MUTATION&&state&&
            (state.file.visuals.length||state.editJournal.visualAdds.length)&&journalSize(state.editJournal)>0){
            const params=event.params as {subUnitId?:string;cellValue?:unknown}|undefined
            const bounds=cellValueBounds(params?.cellValue)
            if(bounds&&params?.subUnitId)queueChartDataSync(params.subUnitId,bounds)
          }
          return
        }
        // The copy finished`)
    change('    if (!instruction || aiBusy) return',`    if (!instruction || aiBusy) return
    const target=aiScopeDismissed?null:aiScope
    const zxScopeKey=JSON.stringify([target?.sheetId??univerRef.current?.univerAPI.getActiveWorkbook()?.getActiveSheet()?.getSheetId(),target?.a1??null])
    if(retryIndex!==undefined&&chat[retryIndex]?.zxScopeKey!==zxScopeKey){
      setMessage('选区已变化，请回到原工作表和选区重试，或重新发送指令。')
      return
    }`)
    change('      text: instruction,\n      tools: [],\n      persisted,','      text: instruction,\n      tools: [],\n      zxScopeKey,\n      persisted,')
    change('{ label: scopeLabel(aiScope.a1, aiScope.columns ?? null, t) }','zxQuotedScope(aiScope)')
    change('async function handleInspectWorkbook(): Promise<void> {',`async function handleInspectWorkbook(choice?:string,id?:string): Promise<void|'cancelled'> {
    if(workbookOpeningRef.current||saveGateRef.current.busy||agentLoopRef.current?.busy)return 'cancelled'
    const current=lazyWorkbookRef.current
    if(current){
      if(!await commitActiveEditor())return 'cancelled'
      if(zxDirtySheet()){
        const named=!!workbookFile?.path&&!workbookFile.needsSaveAs
        const answer=await askSwitch(id,workbookFile?.name||'工作簿.xlsx',named)
        if(current!==lazyWorkbookRef.current||workbookOpeningRef.current||agentLoopRef.current?.busy)return 'cancelled'
        if(answer==='save'||answer==='copy'){
          const result=await handleSave(answer==='copy'||!named?'save-as':'save')
          if(!result.ok||zxDirtySheet())return 'cancelled'
        }else if(answer!=='discard')return 'cancelled'
      }
    }`)
    change('let selected = await window.desktopApi.selectWorkbook()', 'let selected = await window.desktopApi.selectWorkbook(choice)')
    change('  const [aiBusy, setAiBusy] = useState(false)',`  const [aiBusy, setAiBusy] = useState(false)
  const zxRun=useRef({active:false,changed:false,applying:false})
  const zxSheetGrant=useRef<{
    authority:ReturnType<typeof sheetAuthority>;original:Set<string>;active:string;range:string;book:LazyWorkbookState
  }|null>(null)
  // The inline undo button targets the current top of Univer's shared undo stack.
  // Once another command intervenes, the old batch no longer owns those steps.
  const zxEditVersion=useRef(0)
  const zxUndo=useRef(false)
  function zxExpireUndo(){
    if(!zxUndo.current)return
    zxUndo.current=false
    setChat(messages=>messages.map(message=>message.autoApplied?.undoSteps
      ?{...message,autoApplied:{...message.autoApplied,undoSteps:0}}:message))
  }
  const zxConflict='工作簿已被手动修改，智询已停止写入。请重新选择单元格后再试。'`)
    change('    runStartingRef.current = true',`    if(workbookOpeningRef.current||!lazyWorkbookRef.current||saveGateRef.current.busy)return
    zxExpireUndo()
    const workbook=univerRef.current?.univerAPI.getActiveWorkbook()
    if(!workbook)return
    const selected=aiScopeDismissed?null:aiScope
    zxSheetGrant.current={authority:sheetAuthority(instruction),book:lazyWorkbookRef.current,
      original:new Set(workbook.getSheets().map(sheet=>sheet.getSheetId())),
      active:selected?.sheetId??workbook.getActiveSheet().getSheetId(),range:selected?.a1??''}
    zxRun.current={active:true,changed:false,applying:false}
    runStartingRef.current = true`)
    change('    const applies = aiApplyPromisesRef.current','    zxRun.current.active=false\n    zxSheetGrant.current=null\n    if(zxRun.current.changed)setMessage(zxConflict)\n    const applies = aiApplyPromisesRef.current')
    change('          const finalText = truncated','          const finalText = zxRun.current.changed ? zxConflict : truncated')
    change('  function handleNewChat(): void {',`  function handleNewChat(): void {
    if(zxRun.current.active){setMessage('请先停止生成。');return}`)
    change('        if (SHEET_LIFECYCLE_MUTATIONS.has(event.id)) {',`        zxEditVersion.current++
        if(!zxRun.current.applying)zxExpireUndo()
        if(zxRun.current.active&&!zxRun.current.applying&&event.id!==SET_ZOOM_OPERATION&&event.id!==SET_ZOOM_COMMAND){
          zxRun.current.changed=true
          setMessage(zxConflict)
        }
        if (SHEET_LIFECYCLE_MUTATIONS.has(event.id)) {`)
    change('    const opCount =\n      plan.cellChanges.length',`    if(zxRun.current.changed){
      lazyPreviewRef.current=null
      setPreview(null)
      setMessage(zxConflict)
      return {ok:false,reason:zxConflict}
    }
    const opCount =
      plan.cellChanges.length`)
    change('      const apply = handleLazyApply(state).then((outcome) => {',`      const run=zxRun.current
      const apply = handleLazyApply(state).finally(()=>{run.applying=false}).then((outcome) => {`)
    change('          // Patch last assistant message with inline undo button.',`          if(undoSteps>0)zxUndo.current=true`)
    change('    const fromAiBatch = typeof steps === \'number\'',`    const fromAiBatch = typeof steps === 'number'
    if(fromAiBatch){
      if(!zxUndo.current||editingCellRef.current||zxRun.current.active||saveGateRef.current.busy)return
      zxExpireUndo()
    }`)
    change('      return handleSaveImpl(saveContext(), mode, quiet, explicitTarget, defaultName)',`      const state=lazyWorkbookRef.current
      const runtime=univerRef.current
      if(state&&runtime&&journalSize(state.editJournal)>0){
        const charts=state.file.visuals.some(v=>v.kind==='chart')||state.editJournal.visualAdds.some(v=>v.kind==='chart')
        const automatic=state.formulaMode&&!isManualCalculation(runtime)
        // The save request snapshots live formula caches before the file picker opens.
        // Wait even in workbooks without charts, including the first save of a new formula.
        if(automatic||charts){
          const revision=zxEditVersion.current
          try{
            if(automatic)await zxWaitForSaveCalculation(runtime)
            if(charts)await zxFlushCharts(visualSyncContext())
          }catch{
            if(mode!=='recovery')setMessage(charts?'图表计算尚未完成，请核对来源后重试。':'公式计算尚未完成，请稍后再次保存。')
            return {ok:false}
          }
          if(state!==lazyWorkbookRef.current||revision!==zxEditVersion.current||editingCellRef.current){
            if(mode!=='recovery')setMessage('计算期间工作簿有新修改，请再次保存。')
            return {ok:false}
          }
        }
      }
      const result=await handleSaveImpl(saveContext(), mode, quiet, explicitTarget, defaultName)
      if(mode!=='recovery'&&result.ok)zxExpireUndo()
      return result`)
    change('          if (stillMatches) return null','          if (stillMatches) {zxRun.current.applying=true;return null}')
    change('          if (lazyPreviewRef.current !== stored || lazyWorkbookRef.current !== state) {',`          if(zxRun.current.changed||editingCellRef.current)return {ok:false,reason:zxConflict}
          if (lazyPreviewRef.current !== stored || lazyWorkbookRef.current !== state) {`)
    change("    const gate = saveGateRef.current\n    if (mode === 'recovery'",`    if(zxRun.current.active&&mode!=='recovery'){setMessage('请等待智询完成，或先停止生成。');return {ok:false}}
    const gate = saveGateRef.current
    if (mode === 'recovery'`)
  }
  if(file.endsWith('/apps/sheets/src/renderer/ribbon-icons.tsx')){
    const start=code.indexOf('export function GensparkMark(')
    const end=code.indexOf('\n}',start)
    if(start<0||end<start)throw Error('Unknown spreadsheet logo')
    return code.slice(0,start)+'export function GensparkMark({size=18}:{size?:number}){return <img width={size} height={size} src="'+brand+'" alt="" draggable={false} />}'+code.slice(end+2)
  }
  if(file.endsWith('/apps/sheets/src/renderer/styles.css')){
    code+=`
.copilot .zx-attachment-open{position:absolute;inset:0;z-index:1;padding:0;border:0;border-radius:inherit;background:transparent;cursor:pointer}
.copilot .zx-attachment-open:is(:hover,:focus-visible){outline:2px solid var(--accent,#4087ec);outline-offset:-2px}
.copilot .ai-attachment-thumb-remove{z-index:2}
`
    const word=readFileSync(kwSource('apps/docs/src/renderer/styles.css'),'utf8')
    const start=word.indexOf('.ai-starter-list {')
    const end=word.indexOf('/* Chat messages',start)
    if(start<0||end<start||!word.slice(start,end).includes('.ai-starter:active'))throw Error('Unknown Word starter style')
    code+='\n'+word.slice(start,end)+`
.ai-starter{max-width:100%;white-space:normal}
.ai-starter:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.ai-ask-chip:disabled{opacity:.55;cursor:default}
`
  }
  if(file.endsWith('/apps/sheets/src/renderer/ExcelShell.tsx')){
    change('<strong>Genspark AI</strong>','<strong>智询</strong>')
    change('aiSelectionAskAnchor && aiScopeRange && !aiBusy && (','aiSelectionAskAnchor && aiScopeRange && !aiBusy && !prompt && (')
  }
  if(file.endsWith('/apps/sheets/src/renderer/ai/AiSelectionAsk.tsx')){
    code='import {selectionStarters} from '+taskSource+'\n'+code
    change("const askLabel = t('aiAskBtn')","const askLabel = 'AI 助手'")
    const start=code.indexOf('      <div className="ai-ask-pop-chips">')
    const end=code.indexOf('      <div className="ai-ask-pop-foot">',start)
    if(start<0||end<start||!code.slice(start,end).includes('aiCheckPrompt'))throw Error('Unknown selection starters')
    change(code.slice(start,end),`      <div className="ai-ask-pop-chips">
        {selectionStarters.map(([label,example])=>
          <button key={label} type="button" className="ai-ask-chip" title={example}
            disabled={!!text && !selectionStarters.some(([,value])=>text===value)}
            onClick={()=>{setText(example);inputRef.current?.focus()}}>{label}</button>)}
      </div>
`)
  }
  if(file.endsWith('/apps/sheets/src/renderer/ai/AiChatPanel.tsx')){
    const previewSource=file=>JSON.stringify(fileURLToPath(new URL('../src/'+file,import.meta.url)).replaceAll('\\','/'))
    code='import {useAttachmentPreview} from '+previewSource('attachment-button.tsx')+'\nimport {sheetPreviewContent} from '+previewSource('attachment-preview.ts')+'\n'+code
    change('  const chatRef = useRef<HTMLDivElement | null>(null)',`  const {previewButton,dismiss}=useAttachmentPreview((card,image)=>
    sheetPreviewContent(card,image,async id=>Uint8Array.from(atob(await window.desktopApi.zxAttachment('read',id)),c=>c.charCodeAt(0)).buffer))
  useEffect(()=>{if(!attachments.length&&!chat.length&&!historicChat.length)dismiss()},[attachments,chat,historicChat])
  const chatRef = useRef<HTMLDivElement | null>(null)`)
    const echo='<SentAttachments atts={entry.attachments} previews={attachmentPreviews} />'
    const chip='data-tip={attachment.path}\n                      >'
    const remove='onClick={() => onRemoveAttachment(attachment.path)}'
    for(const part of [echo,chip,remove])if(code.split(part).length!==3)throw Error('Unknown Excel attachment markup: '+part)
    code=code.replaceAll(echo,echo.replace(' />',' previewButton={previewButton} />'))
      .replaceAll(chip,'data-tip={attachment.name}>{previewButton(attachment,attachmentPreviews[attachment.path])}')
      .replaceAll(remove,'onClick={() => {dismiss(attachment.path);onRemoveAttachment(attachment.path)}}')
    // Stored paths are metadata, not permission to read old image files.
    change('      ...historicChat.flatMap((m) => m.attachments ?? []),','')
    code='import {blankSheetStarters,dataSheetStarters} from '+taskSource+'\n'+code
    change("{t(hasContent ? 'aiEmptyTitle' : 'aiEmptyBuildTitle')}",
      "{hasContent ? '让 AI 帮你分析和处理数据' : '让 AI 帮你创建表格'}")
    change(`              {t(hasContent ? 'aiEmptyBodyLine1' : 'aiEmptyBuildBody')}
            </div>`,`              {hasContent
                ? <>可以直接提问，也可以描述修改要求。<br/>选中单元格后，优先处理所选区域。</>
                : <>描述你需要的表格，<br/>也可以添加附件，让 AI 帮你整理。</>}
            </div>
            {!aiBusy && !prompt && (
              <div className="ai-starter-list" role="group" aria-label="表格任务示例">
                {(hasContent ? dataSheetStarters : blankSheetStarters).map(([label,example])=>
                  <button key={label} type="button" className="ai-starter" title={example}
                    onClick={()=>{onPromptChange(example);inputRef.current?.focus()}}>{label}</button>)}
              </div>
            )}`)
    change("placeholder={t(hasContent ? 'aiComposerPlaceholder' : 'aiComposerPlaceholderBuild')}",
      'placeholder={hasContent ? "输入要求或粘贴参考材料" : "描述要建的表格，或粘贴参考材料"}')
    change('          Genspark\n','          智询\n')
    change('  readonly scope?: AiScopeQuoteData | undefined','  readonly zxScopeKey?: string\n  readonly scope?: AiScopeQuoteData | undefined')
  }
  if(file.endsWith('/apps/sheets/src/renderer/i18n/ai/zh.ts'))code=code.replaceAll('Genspark 账号','智询账号').replaceAll('登录 Genspark','登录智询')
  return code
}
