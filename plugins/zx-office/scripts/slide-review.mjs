import {fileURLToPath} from 'node:url'
const entry=file=>JSON.stringify(fileURLToPath(new URL('../src/'+file,import.meta.url)).replaceAll('\\','/'))

export function withSlideReview(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  const after=(a,b)=>change(a,a+'\n'+b)
  if(file.endsWith('/apps/slides/src/main/session-state.ts')){
    code="import {webTabById} from '../../../shell/src/web/tab-registry'\n"+code
    change("webContents.fromId(id)?.send('slides:history-changed', {",
      "(webTabById(id)?.asWebContents()??webContents.fromId(id))?.send('slides:history-changed', {")
    // Only the engine can decide whether an old rollback is still safe. Keep Ctrl+Z independent.
    after('    undoStart: number','    zxMixed?: boolean')
    after('export function pushHistory(session: Session): void {','  if (!session.historyBatch) session.aiSnapshots?.clear()')
    after('export function markMetaDirty(session: Session): void {',`  if (!session.historyBatch && session.aiSnapshots?.size) {
    session.aiSnapshots.clear()
    scheduleHistoryNotify(session)
  }`)
    after('  session.historyBatch = undefined',`  if (batch.zxMixed) {
    session.aiSnapshots?.clear()
    scheduleHistoryNotify(session)
    return null
  }`)
    after('  map.set(id, cloneSnapshot(snap))','  scheduleHistoryNotify(session)')
    after('        canRedo: session.redoStack.length > 0,','        zxSnapshots: Array.from(session.aiSnapshots?.keys() ?? []),')
  }
  if(file.endsWith('/apps/slides/src/main/slides-main.ts')){
    after('    journalOps(session, source, r.records ?? [])',`    if (source==='edit' && session.historyBatch) {
      session.historyBatch.zxMixed=true
      session.aiSnapshots?.clear()
    }`)
    for(const name of ['undo','redo']){
      const line='    if (session.'+name+'Stack.length === 0) return null'
      after(line,'    session.aiSnapshots?.clear()')
    }
    change('    if (!session || session.masterEdit || session.historyBatch) return null\n    if (!restoreAiSnapshot',
      '    if (!session || session.masterEdit || session.historyBatch || session.transformPreview) return null\n    if (!restoreAiSnapshot')
  }
  if(file.endsWith('/apps/slides/src/renderer/App.tsx')){
    after('  const [current, setCurrent] = useState(0)',`  const [zxMarks,setZxMark]=useState<{part:string;ids:string[];label:string}[]|null>(null)
  const zxMark=zxMarks?.find(mark=>mark.part===slides[current]?.partPath)`)
    after('      setSlides(result.slides)\n      setDefaultFont(result.defaultFont ?? null)','      setZxMark(null)')
    change('  const [histState, setHistState] = useState({ canUndo: false, canRedo: false })',
      '  const [histState, setHistState] = useState({ canUndo:false, canRedo:false, zxSnapshots:[] as number[] })')
    after('                zxRunning={zxRunning}',`                zxSnapshots={histState.zxSnapshots}
                zxMark={setZxMark}
                zxCanRollback={()=>!editingActiveRef.current&&!notesDraftRef.current&&!masterItems&&!slideShow}
                zxLocate={(index,ids)=>{
                  if(editingActiveRef.current||masterItems||slideShow)return
                  setCurrent(index)
                  setSelectedSlides([index])
                  setSelectedIds(ids)
                }}`)
    change('      {hostAi.busy && hostAi.busy.slide === current && (',`      {zxMark && slides[current]?.partPath===zxMark.part && (
        <HostBusyFrame label={zxMark.label} rect={()=>selectionRect(zxMark.ids)}/>
      )}
      {hostAi.busy && hostAi.busy.slide === current && (`)
  }
  if(file.endsWith('/apps/slides/src/renderer/ai/AiPanel.tsx')){
    code='import {EditDetails} from '+entry('edit-details.tsx')+'\nimport {slideChanges,slideLocation,slideMarks,type SlideMark,type SlideChange} from '+entry('slide-changes.ts')+'\n'+code
    after('  snapshotId?: number','  zxChanges?:SlideChange[]')
    after('  onBeforeRun?: () => Promise<void> | void',`  zxSnapshots:number[]
  zxMark:(target:SlideMark[]|null)=>void
  zxCanRollback:()=>boolean
  zxLocate:(index:number,ids:string[])=>void`)
    after('  onBeforeRun,','  zxSnapshots,zxMark,zxCanRollback,zxLocate,')
    after('  const historyBatchActiveRef = useRef(false)',`  const zxBefore=useRef<RenderSlide[]>([])
  const zxBeginBatch=async()=>{
    zxBefore.current=slidesRef.current
    return window.slidesApi.beginHistoryBatch()
  }
  useEffect(()=>{if(!busy)zxMark(null)},[busy,zxMark])
  useEffect(()=>()=>zxMark(null),[zxMark])`)
    change('if (await window.slidesApi.beginHistoryBatch()) historyBatchActiveRef.current = true','if (await zxBeginBatch()) historyBatchActiveRef.current = true')
    change('.then(() => window.slidesApi.beginHistoryBatch())','.then(() => zxBeginBatch())')
    after('    lastScopeRef.current = scope',`    const part=slidesRef.current[currentRef.current]?.partPath
    if(part&&scope&&!opts?.retry&&selectedRef.current.length)
      zxMark([{part,ids:[...selectedRef.current],label:'智询处理中'}])`)
    after('        onToolStart: (call) => {',`          if(call.name==='generate_deck')zxMark(null)
          if(call.name==='apply_ops'||typeof call.input?.sourceId==='string')
            zxMark(slideMarks(slidesRef.current,call.input))`)
    after('        onToolExecuted: ({ call, execution }) => {','          if(execution.mutated||execution.isError)zxMark(null)')
    after('  const cancel = () => {','    zxMark(null)')
    after('    historyBatchActiveRef.current = false',`    zxMark(null)
    const before=zxBefore.current
    zxBefore.current=[]`)
    change('    patchLastAssistant({ snapshotId: id })',`    patchLastAssistant({ snapshotId:id })
    const latest=await window.slidesApi.getRenderSlides().catch(()=>null)
    if(latest)patchLastAssistant({zxChanges:slideChanges(before,latest)})`)
    after('  const rollback = async (snapshotId: number) => {',`    if(!zxCanRollback()||!zxSnapshots.includes(snapshotId))return
    await onBeforeRunRef.current?.()
    if(!zxCanRollback())return`)
    change('                  {entry.snapshotId != null && (','                  {entry.snapshotId != null && zxSnapshots.includes(entry.snapshotId) && (')
    change('                        disabled={busy}\n                        onClick={() => void rollback', '                        disabled={busy||!zxCanRollback()}\n                        onClick={() => void rollback')
    change('        e.snapshotId != null && e.snapshotId >= snapshotId ? { ...e, snapshotId: undefined } : e,',
      '        e.snapshotId != null && e.snapshotId >= snapshotId ? { ...e, snapshotId: undefined, zxChanges:undefined } : e,')
    change('              {showToolbar && (',`              {entry.zxChanges?.length>0 && <EditDetails count={entry.zxChanges.length} rows={(start,end)=>
                entry.zxChanges.slice(start,end).map(change=>{
                  const target=slideLocation(slides,change)
                  return {...change,label:(target?'第 '+(target.index+1)+' 页':'原第 '+change.page+' 页')+' · '+change.kind,
                    locate:target?()=>zxLocate(target.index,target.ids):undefined}
                })}/>}
              {entry.snapshotId!=null&&!busy&&!zxSnapshots.includes(entry.snapshotId)&&
                <p className="zx-edit-caution">文稿状态已变化，本轮回滚已失效。可在“开始”中逐步撤销。</p>}
              {showToolbar && (`)
  }
  return code
}
