import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const path=name=>JSON.stringify(fileURLToPath(new URL('../src/'+name+'.ts',import.meta.url)).replaceAll('\\','/'))
const core=readFileSync(new URL('../src/sheets-source-core.ts',import.meta.url),'utf8')
function section(code,start,end){
  const a=code.indexOf(start),b=code.indexOf(end,a)
  if(a<0||b<=a)throw Error('Missing GenOffice merge boundary '+start)
  return code.slice(a,b)
}

export function sheetSources(file,code,replace){
  const change=(before,after)=>{code=replace(code,before,after)}
  if(file.endsWith('/renderer/ai/merge-skill.ts')){
    const helpers=section(code,'/** attachment indexes','export interface MergeSkillDeps')
    return "import type { AttachmentMeta } from '../../shared/desktop-api'\n"+
      section(code,'export const SPREADSHEET_ATTACHMENT_EXTS','const MERGE_SYSTEM_PROMPT')+helpers+
      'export {createMergeSkill} from '+path('sheet-source-tools')+'\n'
  }
  if(file.endsWith('/renderer/ai/files-skill.ts')){
    change('read it with read_attachment first','use the dedicated spreadsheet comparison/merge tools for tabular batches, otherwise read it with read_attachment first')
  }
  if(file.endsWith('/renderer/merge-workbooks.ts')){
    code='import {staffAudit} from '+path('staff-audit')+'\nimport {taskSummary} from '+path('task-summary')+'\nimport {reconcile} from '+path('reconcile')+'\nimport {appendTables,compareTables,verifyFormulas} from '+path('sheet-sources')+'\n'+code
    change('  readonly cellCount: number','  readonly formulaCount: number\n  readonly cellCount: number')
    change('): Promise<ImportedSheet> {','  assertCurrent:()=>void,\n): Promise<ImportedSheet> {\n  let formulaCount=0')
    change('    for (const cell of result.cells) {',`    assertCurrent()
    const checked=await verifyFormulas(file.sessionId,sheet,result.cells,q=>window.desktopApi.recalcWorkbook(q))
    formulaCount+=checked.size
    assertCurrent()
    for (const cell of result.cells) {`)
    change('      const value = cell.value','      const value = checked.has(cell)?checked.get(cell):cell.value')
    change('    cellCount,','    cellCount,formulaCount,')
    change('      if (Date.now() > deadline)','      assertCurrent()\n      if (Date.now() > deadline)')
    // This Univer version expects column width in params.value, like row height.
    // Keep the pinned command writer. Route each command through the same
    // target guard and require a successful command result.
    const writer=section(code,'        const bandRows = chunkRowsFor','        importedSheets += 1')
      .replaceAll('await commandService.executeCommand(', 'await execute(')
    change(section(code,'export interface MergeSourcesResult','/** Ribbon entry point:'),
      replace(core,'      // @genoffice-command-bands',replace(writer,'width: width.width,','value: width.width,'))+'\n')
    change('  paths: string[],\n): Promise<MergeSourcesResult> {','  paths: string[],\n  options:BatchOptions,\n) {')
    change('  if (workbookStructureLocked(deps.lazyWorkbookRef.current)) {','  if ((!options.keys||options.report)&&workbookStructureLocked(deps.lazyWorkbookRef.current)) {')
    change('  return mergeSourcesIntoCurrent(deps, sources)',`  if(sources.length!==paths.length){
    await Promise.all(sources.map(file=>window.desktopApi.closeWorkbook(file.sessionId).catch(()=>{})))
    throw Error('有附件未能打开，未处理本批。')
  }
  return mergeSourcesIntoCurrent(deps,sources,options)`)
  }
  if(file.endsWith('/renderer/visual-actions.ts')){
    // Keep the standard renderer, undo and XLSX journal. Four adjacent value
    // labels would collide, and the exact values are already in the table.
    change('  op: AddChartOperation,\n): Promise<void> {',
      '  op: AddChartOperation,\n  taskGuard?:()=>boolean,\n): Promise<void> {')
    change('    columns: op.columns,\n    values,\n  })\n  pushVisualAddUndo(ctx, runtime, state, visual)',
      '    columns: op.columns,\n    values,\n  })\n'+
      '  if(taskGuard&&!taskGuard())throw Error("汇总已变化，请重新核对。")\n'+
      '  pushVisualAddUndo(ctx, runtime, state, taskGuard&&visual.chart?{...visual,chart:{...visual.chart,dataLabels:"none"}}:visual)')
  }
  if(file.endsWith('/renderer/App.tsx')){
    code="import {insertAiChartVisual as zxTaskChart} from './visual-actions'\n"+code
    change('        createFilesSkill(availableAttachments),','        createFilesSkill(()=>zxBatch.current),')
    change(section(code,'          getAttachments: availableAttachments,','        }),\n        createSearchSkill()'),`          getAttachments:()=>zxBatch.current,
          run:async(paths,keys,signal)=>{
            const runtime=univerRef.current
            const grant=zxSheetGrant.current
            const run=zxRun.current
            const valid=()=>grant&&grant===zxSheetGrant.current&&run===zxRun.current&&run.active&&!run.changed&&
              grant.book===lazyWorkbookRef.current&&!editingCellRef.current&&!saveGateRef.current.busy
            if(!runtime||!valid()||!keys&&grant.authority.kind!=='merge')throw Error('未获本轮合并授权。')
            const tasks=grant.authority.kind==='tasks'
            if(tasks!==(keys==='tasks'))throw Error('本轮未授权任务汇总。')
            if(tasks&&isManualCalculation(runtime))throw Error('请先开启自动计算，再生成进度汇总。')
            const staff=grant.authority.kind==='report'&&grant.authority.report==='staff'
            if(grant.authority.kind!=='read'&&staff!==(keys==='staff'))throw Error('本轮未授权人力核查表。')
            const report=tasks||grant.authority.kind==='report'
            if(report&&(grant.authority.report==='reconcile')!==(keys==='reconcile'))throw Error('本轮未授权此类报表。')
            const before=undoStackDepth(runtime)
            const result=await mergeAttachedWorkbooks({runtime,lazyWorkbookRef,setMessage},paths,{
              report,keys:keys??undefined,append:grant.authority.kind==='merge'&&grant.authority.append,
              chart:tasks?grant.authority.chart:undefined,
              people:tasks&&grant.authority.people,
              verifyTasks:async(ids,plan)=>{
                const sheetId=ids[1]
                const book=runtime.univerAPI.getActiveWorkbook()
                const sheet=book?.getSheetBySheetId(sheetId)
                if(!sheet||!valid())throw Error(zxConflict)
                await zxWaitForSaveCalculation(runtime)
                const rows=sheet.getRange('B2:H'+(plan.expected.length+1)).getRawValues()
                for(const [i,counts] of plan.expected.entries()){
                  const cells=rows[i]
                  const ratio=counts[5]?counts[0]/counts[5]:null
                  if(!cells||counts.some((n,j)=>cells[j]!==n)||
                    (ratio===null?cells[6]!=null&&cells[6]!=='':typeof cells[6]!=='number'||Math.abs(cells[6]-ratio)>1e-9))
                    throw Error('汇总公式尚未核平。')
                }
                if(plan.people.length){
                  const tracking=book.getSheetBySheetId(ids[2])?.getRange('D2:H'+(plan.people.length+1)).getRawValues()
                  if(!tracking||plan.people.some((row,i)=>row.some((v,j)=>tracking[i]?.[j]!==v)))
                    throw Error('人员进度尚未核平。')
                }
                if(!valid()||signal?.aborted)throw Error(zxConflict)
                run.applying=true
                try{book.setActiveSheet(sheet)}finally{run.applying=false}
                if(plan.visual)await zxTaskChart(visualContext(),runtime,grant.book,
                  {op:'add_chart',sheetId,...plan.visual},()=>valid()&&!signal?.aborted)
              },
              valid,signal,applying:value=>{run.applying=value}
            })
            if(result.importedSheets>0){
              const undoSteps=undoStackDepth(runtime)-before
              if(undoSteps>0&&undoSteps===result.commands&&valid()){
                zxUndo.current=true
                patchLastAssistant(entry=>({...entry,autoApplied:{opCount:result.importedSheets,undoSteps}}))
                result.message+='可在下一次编辑前撤销本批。'
              }else result.message=result.message.replace('请先撤销本批再重试。','')+'无法确认整批撤销范围，请核对新增表后再保存。'
            }
            return result
          },
`)
    change('  const sentAttachmentsRef = useRef<readonly AttachmentMeta[]>([])',`  const zxBatch=useRef<readonly AttachmentMeta[]>([])
  const sentAttachmentsRef = useRef<readonly AttachmentMeta[]>([])`)
    change('    sentAttachmentsRef.current = []','    sentAttachmentsRef.current = []\n    zxBatch.current=[]')
    change('    runStartingRef.current = true',`    if(sentAttachments.length)zxBatch.current=[...sentAttachments]
    runStartingRef.current = true`)
  }
  return code
}
