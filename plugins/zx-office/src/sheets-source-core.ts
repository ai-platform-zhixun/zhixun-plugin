// Injected into the pinned merge-workbooks module, alongside its native range
// reader, sheet naming, command writer, and lazy workbook journal.
const installed=new WeakMap<LazyWorkbookState,Map<string,Set<string>>>()
type BatchOptions={
  keys?:string[]|'reconcile'|'tasks'|'staff'
  chart?:Parameters<typeof taskSummary>[2]
  people?:boolean
  verifyTasks?:(ids:string[],plan:ReturnType<typeof taskSummary>)=>Promise<void>
  report?:boolean
  append?:boolean
  signal?:AbortSignal
  valid?:()=>boolean
  applying?:(active:boolean)=>void
}

export async function mergeSourcesIntoCurrent(
  deps: MergeWorkbooksDeps,
  sources: WorkbookFile[],
  options: BatchOptions={},
){
  const {runtime,lazyWorkbookRef,setMessage}=deps
  const state=lazyWorkbookRef.current
  const workbook=runtime.univerAPI.getActiveWorkbook()
  const created=new Map<string,string>()
  let complete=0,commands=0
  const assertCurrent=()=>{
    if(options.signal?.aborted||!state||!workbook||lazyWorkbookRef.current!==state||
       runtime.univerAPI.getActiveWorkbook()?.getId()!==workbook.getId()||options.valid?.()===false)
      throw Error('当前工作簿或授权已变化，请重新核对。')
  }
  try{
    assertCurrent()
    if(!state||!workbook||!sources.length)throw Error('未找到可用的表格。')
    if(new Set(sources.map(f=>f.sha256)).size!==sources.length)
      throw Error('存在内容相同的附件，请去除重复文件后重试。')
    const remembered=installed.get(state)??new Map<string,Set<string>>()
    // A report and a raw import are independent. Corrected batches can
    // reuse one unchanged source without overwriting earlier results.
    const batchKey=options.report?JSON.stringify([options.keys,...sources.map(f=>f.sha256)]):null
    if(!options.keys||options.report){
      installed.set(state,remembered)
      for(const source of sources){
        const prior=remembered.get(batchKey??source.sha256)
        if(prior&&[...prior].some(id=>workbook.getSheetBySheetId(id)))
          throw Error(batchKey?'本批结果已生成，请先核对或撤销。':source.name+' 已在本工作簿中导入过，请核对现有表或先撤销。')
      }
    }
    const tables=[]
    let formulas=0
    // Read and verify the entire batch before the first journaled command.
    for(const file of sources){
      for(const sheet of file.sheets){
        assertCurrent()
        setMessage('正在核对 '+file.name+' · '+sheet.name)
        const table=sheetBrowser?sheet.local:await readSourceSheet(file,sheet,assertCurrent)
        formulas+=table.formulaCount
        tables.push({...table,fileName:file.name})
      }
    }
    assertCurrent()
    const taken=new Set<string>(workbook.getSheets().map(s=>s.getSheetName()))
    const tasks=options.keys==='tasks'?taskSummary(tables,dedupeSheetName('任务明细',taken),options.chart??'none',options.people):undefined
    const result=options.keys==='staff'?staffAudit(tables,!!options.report):options.keys==='tasks'?tasks:options.keys==='reconcile'?reconcile(tables,!!options.report)
      :options.keys?compareTables(tables,options.keys,!!options.report):undefined
    if(result&&!options.report){
      const {message}=result
      setMessage('附件核对完成，未修改工作簿。')
      return {message,importedSheets:0}
    }
    if(!tables.length)throw Error('未找到工作表。')
    const planned=result?.plans??(options.append?[appendTables(tables)]:tables)
    const commandService=runtime.univer.__getInjector().get(ICommandService)
    const unitId=workbook.getId()
    const batch=new Set<string>()
    const execute=async(id:string,params:unknown)=>{
      assertCurrent()
      options.applying?.(true)
      try{
        if(!await commandService.executeCommand(id,params))throw Error('工作表命令未执行：'+id)
        commands++
      }finally{options.applying?.(false)}
    }
    for(const imported of planned){
      const name=dedupeSheetName(imported.name,taken)
      taken.add(name)
      const sheetId='merge-'+crypto.randomUUID()
      try{
        await execute(InsertSheetCommand.id,{
          unitId,index:workbook.getSheets().length,
          sheet:{id:sheetId,name,rowCount:Math.max(1000,imported.rowCount+100),
            columnCount:Math.max(26,imported.columnCount+5)},
        })
      }finally{
        if(workbook.getSheetBySheetId(sheetId)){
          created.set(sheetId,name)
          batch.add(sheetId)
          for(const source of sources)remembered.set(batchKey??source.sha256,batch)
        }
      }
      if(!created.has(sheetId))throw Error('未收到新增工作表回执。')
      // Native command bands, row/column dimensions and merged ranges.
      // @genoffice-command-bands
      complete++
    }
    if(tasks){
      assertCurrent()
      if(!options.verifyTasks)throw Error('需要核对汇总公式。')
      await options.verifyTasks([...created.keys()],tasks)
      if(tasks.visual)commands++
      assertCurrent()
    }
    const names=[...created.values()]
    const size=options.append?'，共 '+(planned[0].rowCount-1)+' 行明细（保留重复行）':''
    const converted=formulas?'已将 '+formulas+' 个来源公式按本地重算值导入，不再联动。':'未转换公式。'
    const mapping=options.append||result?'':tables.map((t,i)=>t.fileName+' · '+t.name+' → '+names[i]).join('\n')+'\n'
    const message=result?result.message+'\n已新增：'+names.join('、')+(tasks?
      '。'+(tasks.visual?'已按部门插入'+(tasks.visual.chartType==='bar'?'条形图':'柱形图')+'。':'')+
      '修改本批明细状态可更新汇总。新增行或部门请重新汇总。尚未保存。':'。结果为本次核对快照，尚未保存。')+
      (formulas?'已在本地重算 '+formulas+' 个来源公式。':'')+'原件未修改。':'已从 '+sources.length+' 份附件新增 '+names.length+' 张工作表'+size+'，尚未保存。\n'+
      (options.append?'新表：'+names[0]+'，末三列标明来源。\n':mapping)+converted+'原件未修改。'
    setMessage(message)
    return {message,commands,importedSheets:complete}
  }catch(error){
    if(!created.size)throw error
    const names=[...created.values()]
    const message='导入中断，已完成 '+complete+' 张。已新增：'+names.join('、')+'。'+
      (names.length>complete?'最后一张可能不完整。':options.keys==='tasks'?'汇总或图表未通过核验。':'')+'尚未保存，请先撤销本批再重试。'
    setMessage(message)
    return {message,commands,importedSheets:names.length,partial:true}
  }finally{
    if(!sheetBrowser)await Promise.all(sources.map(file=>window.desktopApi.closeWorkbook(file.sessionId).catch(()=>{})))
  }
}
