import {fileURLToPath} from 'node:url'
const entry=file=>JSON.stringify(fileURLToPath(new URL('../src/'+file,import.meta.url)).replaceAll('\\','/'))

export function withSheetReview(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  if(file.endsWith('/apps/sheets/src/renderer/ai-busy-range.ts')){
    change('let busy: BusyState | null = null','let busy: BusyState[] = []')
    change('    const state = busy',`    for(const state of busy)this.zxDraw(ctx,skeleton,state)
  }
  private zxDraw(ctx:UniverRenderingContext,skeleton:SpreadsheetSkeleton,state:BusyState){`)
    change('    ctx.font = ', '    if(!state.label){ctx.restore();return}\n    ctx.font = ')
    change(`  const previous = busy?.workbookId ?? ''
  busy = resolve(cells)
  repaint(previous)
  if (busy && busy.workbookId !== previous) repaint(busy.workbookId)`,`  zxShowRanges(cells?[cells]:[])
}
export function zxShowRanges(cells:AiBusyCells[]){
  const previous=busy[0]?.workbookId
  busy=cells.map(resolve).filter((mark):mark is BusyState=>!!mark)
  if(previous)repaint(previous)
  if(busy.length&&busy[0].workbookId!==previous)repaint(busy[0].workbookId)`)
  }
  if(file.endsWith('/apps/sheets/src/renderer/App.tsx')){
    code="import {zxShowRanges,showAiBusyCells} from './ai-busy-range'\nimport {sheetChanges,sheetMarks} from "+entry('sheet-changes.ts')+'\n'+code
    change('    setAiRunScope(aiScopeDismissed ? null : aiScope)',`    setAiRunScope(aiScopeDismissed ? null : aiScope)
    const frozen=aiRunScopeRef.current
    showAiBusyCells(frozen?{sheet:zxScopeName(frozen),range:frozen.a1,label:'智询处理中'}:null)`)
    change('    zxRun.current.active=false','    showAiBusyCells(null)\n    zxRun.current.active=false')
    change('          zxRun.current.changed=true','          showAiBusyCells(null)\n          zxRun.current.changed=true')
    change('    const opCount =\n      plan.cellChanges.length',`    const details=sheetChanges(plan,id=>univerRef.current?.univerAPI.getActiveWorkbook()?.getSheetBySheetId(id)?.getSheetName())
    zxShowRanges(sheetMarks(details))
    const opCount =
      plan.cellChanges.length`)
    change('finally(()=>{run.applying=false})','finally(()=>{run.applying=false;if(run===zxRun.current)showAiBusyCells(null)})')
    change("    } catch (error: unknown) {\n      // Fall back to leaving the preview up", "    } catch (error: unknown) {\n      showAiBusyCells(null)\n      // Fall back to leaving the preview up")
    change('      // Patch last assistant message to show inline undo button.', '      showAiBusyCells(null)')
    const hook='opCount: (entry.autoApplied?.opCount ?? 0) + opCount,'
    if(code.split(hook).length!==3)throw Error('Sheet apply hooks changed')
    code=code.replaceAll(hook,hook+'\n              details:[...(entry.autoApplied?.details??[]),...details],')
    change('      // Saving reopens the sidecar session and resets Univer\'s undo stack.\n      patchLastAssistant(({ autoApplied: _autoApplied, ...entry }) => entry)',
      '      zxExpireUndo()')
    change('  function handleAiCitation(href: string): void {',`  function handleAiCitation(href:string,id?:string):void {
    if(id){
      const sheet=univerRef.current?.univerAPI.getActiveWorkbook()?.getSheetBySheetId(id)
      if(!sheet){setMessage('原工作表已不存在。');return}
      const name=sheet.getSheetName().replaceAll("'","''")
      const issue=goToReferenceImpl(dataToolsContext(),"'"+name+"'!"+href)
      if(issue)setMessage(issue)
      return
    }`)
  }
  if(file.endsWith('/apps/sheets/src/renderer/ExcelShell.tsx'))
    change('readonly onAiCitation: (href: string) => void','readonly onAiCitation: (href: string,id?:string) => void')
  if(file.endsWith('/apps/sheets/src/renderer/ai/AiChatPanel.tsx')){
    code='import {EditDetails} from '+entry('edit-details.tsx')+'\nimport type {SheetChange} from '+entry('sheet-changes.ts')+'\n'+code
    change('readonly onCitation: (href: string) => void','readonly onCitation: (href: string,id?:string) => void')
    change('readonly autoApplied?: { readonly opCount: number;', 'readonly autoApplied?: { readonly details?:SheetChange[]; readonly opCount: number;')
    change('                {entry.autoApplied && (',`                {entry.autoApplied?.details?.length>0&&<EditDetails count={entry.autoApplied.details.length}
                  rows={(start,end)=>entry.autoApplied.details.slice(start,end).map(row=>({
                    ...row,label:(row.sheet?row.sheet+' · ':'')+row.label,
                    locate:row.sheetId&&row.address?()=>onCitation(row.address,row.sheetId):undefined
                  }))}/>}
                {entry.autoApplied && (`)
  }
  return code
}
