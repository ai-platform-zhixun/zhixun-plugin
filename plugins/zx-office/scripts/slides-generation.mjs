import {fileURLToPath} from 'node:url'

const entry=name=>JSON.stringify(fileURLToPath(new URL('../src/'+name,import.meta.url)).replaceAll('\\','/'))
const progress=entry('slides-progress.ts')

/** Adapt the pinned renderer without changing the reference editor or other document types. */
export function slideGeneration(file,source,replace){
  let code=source
  const change=(from,to)=>{code=replace(code,from,to)}
  if(file.endsWith('/ai/transport.ts')){
    code='import type {SlideProgress} from '+progress+'\n'+code
    change('getSettings: () => AiSettings)', 'getSettings: () => AiSettings, zxProgress: SlideProgress)')
    change('onStream: (listener) => window.slidesApi.onAiStream(listener),',`zxSlides: true,
    onStream: (listener) => window.slidesApi.onAiStream(chunk=>{
      zxProgress.observe(chunk)
      listener(chunk)
    }),`)
    change('start: (request) => window.slidesApi.aiStream(request),',`start: async (request) => {
      if(zxProgress.failure)throw Error(zxProgress.failure)
      zxProgress.begin(request.requestId)
      try { await window.slidesApi.aiStream({...request,zxSlides:true}) }
      catch { zxProgress.end(request.requestId); throw Error('模型请求未能发送。') }
    },`)
    change('cancel: (requestId) => void window.slidesApi.aiStreamCancel(requestId),',
      'cancel: (requestId) => { zxProgress.end(requestId); void window.slidesApi.aiStreamCancel(requestId) },')
    change("timeoutErrorText: () => t('aiErrStreamTimeout')","timeoutErrorText: () => '长时间未收到模型进展，已停止等待。'")
  }
  if(file.endsWith('/ai/slides-skill.ts')){
    change("        if (sr.ok && sr.styleSkill) styleSkill = sr.styleSkill",`        if(cancelled())return cancelResult(0,0)
        if (sr.ok && sr.styleSkill) styleSkill = sr.styleSkill`)
    change("label: t('aiStageStyle'),\n          status: 'done',",`label: styleSkill ? t('aiStageStyle') : style ? '沿用指定风格' : '已采用默认风格',
          status: 'done',`)
    // Never silently shorten the deck after a failed outline batch.
    change('if (pages.length === 0) {\n              // On failure', 'if (!cancelled()) {\n              // On failure')
    change("done: 0,\n                total: approx,\n                status: 'error',","done: planned,\n                total: approx,\n                status: 'error',")
    change("summary: t('aiStagePlanFailed'),","summary: t('aiStagePlanFailed')+' · '+(r.error || '未返回有效页面'),")
    change('break // A later planning batch failed; at least generate what was already planned','return cancelResult(0,approx)')
    change('if (r.outline.pages.length < count) break // The model returned fewer than requested; stop','if (cancelled()) return cancelResult(0,approx)')
    change("summary: t('aiStageDoneSummary', { n: landedPages }),",`summary: landedPages<total ? '已写入 '+landedPages+' / '+total+' 页，部分页面失败' : t('aiStageDoneSummary', { n: landedPages }),`)
    change("if (!marker) {\n            pageProgressItems[idx]", "if (cancelled()) break\n          if (!marker) {\n            pageProgressItems[idx]")
    change('      // User stopped midway:',`      if(!cancelled() && pageProgressItems.some(p=>p.status==='error')){
        access.onProgress?.({stage:'pages',label:t('aiStagePages'),done:landedPages,total,status:'error',
          summary:'部分页面生成失败',pages:[...pageProgressItems]})
      }
      // User stopped midway:`)
    change("summary: t('aiStageAllFailed', { n: total }),","summary: t('aiStageAllFailed', { n: total })+' · '+(pageErrors.find(Boolean)||'请检查模型设置'),")
  }
  if(file.endsWith('/ai/AiPanel.tsx')){
    code='import {SlideProgress} from '+progress+'\nimport {ActionIcon,SlideActivity,SlideDetails,useSlideActivity} from '+entry('slides-activity.tsx')+'\n'+code
    change('zxRunning: { current: () => boolean }','zxRunning: { current: () => boolean; label?:()=>string }')
    change('  const loopRef = useRef<AgentLoop | null>(null)',`  const [zxProgress] = useState(()=>new SlideProgress())
  useEffect(()=>zxProgress.pause(!!activeClarify),[activeClarify,zxProgress])
  zxRunning.label=()=>activeClarify?'等待确认':zxProgress.failure?'生成失败':zxProgress.phase==='制作幻灯片'?zxProgress.written:zxProgress.phase
  const loopRef = useRef<AgentLoop | null>(null)`)
    code=code.replaceAll('createElectronTransport(() => settingsRef.current)','createElectronTransport(() => settingsRef.current,zxProgress)')
      .replaceAll('runStartedAtRef.current = Date.now()', 'zxProgress.reset(); runStartedAtRef.current = Date.now()')
    change('      maxTokens?: number,\n    ): Promise<LlmResult> =>\n      new Promise',`      maxTokens?: number,
      label='',
    ): Promise<LlmResult> =>
      new Promise`)
    change("        let buf = ''", "        zxProgress.begin(requestId,label)\n        let buf = ''")
    change('          clearTimeout(to)\n          signal?', '          clearTimeout(to)\n          zxProgress.end(requestId,r.ok?"done":r.errKind==="stopped"?"stopped":"error")\n          signal?')
    change("          armTimeout() // any chunk (including pings) proves the turn is alive","          if(zxProgress.observe(chunk))armTimeout()")
    change('            requestId,\n            settings,','            requestId,\n            zxSlides:true,\n            settings,')
    change("errKind?: 'timeout' | 'empty' | 'stopped'", "errKind?: 'timeout' | 'empty' | 'stopped' | 'blocked'")
    change("error: chunk.error ?? tGlobal('aiErrUnknown'),",`error: chunk.error ?? tGlobal('aiErrUnknown'),
              ...(chunk.retryable===false?{errKind:'blocked' as const}:{}),`)
    change("if (r.errKind === 'timeout' || r.errKind === 'empty' || r.errKind === 'stopped') break",'if (r.errKind) break')
    change('      maxTokens?: number,\n    ): Promise<LlmResult> => {','      maxTokens?: number,\n      label="",\n    ): Promise<LlmResult> => {')
    change('        maxTokens,\n      )\n      if (first.ok','        maxTokens,label,\n      )\n      if (first.ok')
    change('runLlmAttempt(cur, system, user, timeoutMs, signal, maxTokens)','runLlmAttempt(cur, system, user, timeoutMs, signal, maxTokens,label)')
    change('runLlmOnce(sys, msg, 120000, true, args.signal, 16384)',"runLlmOnce(sys, msg, undefined, true, args.signal, 16384, '第 '+args.pageIndex+' 页'+(attempt?' · 重试':''))")
    change('          const r = await runLlmOnce(sys, userMsg, undefined, true, a.signal)\n          if (!r.ok',`          const r = await runLlmOnce(sys, userMsg, undefined, true, a.signal, undefined, attempt?'重试大纲':'大纲')
          if (!r.ok`)
    change('if (obj) return { ok: true as const, outline: obj }',`if (obj && Array.isArray(obj.pages) && obj.pages.length===a.count && obj.pages.every(p=>typeof p?.title==='string' && p.title.trim()))
            return { ok: true as const, outline: obj }
          if(obj)return {ok:false as const,error:'大纲页数或标题不完整'}`)
    const parseStart=code.indexOf('          // Keep the native parse error')
    const parseEnd=code.indexOf('\n        }\n        const maxAttempts = 2',parseStart)
    if(parseStart<0||parseEnd<=parseStart)throw Error('Outline validation changed')
    change(code.slice(parseStart,parseEnd),"          return {ok:false as const,error:'返回的大纲格式无效'}")
    change('        // Notify the App layer to update the canvas top progress bar',`        zxProgress.stage(event)
        if(event.stage==='plan' && event.status==='error')zxProgress.failure=event.summary
        if(event.stage==='done' && event.outcome==='failed')zxProgress.failure=event.summary
        if(event.stage==='done'||('status' in event && event.status==='error'))onDeckProgressRef.current?.(null)
        else`)
    change('        onToolStart: (call) => {',`        onToolStart: (call) => {
          zxProgress.phase=call.name==='generate_deck'?'准备演示文稿':'正在执行操作'`)
    change("summary: call.name.replace(/[_-]+/g, ' '),","summary: call.name==='generate_deck'?'制作演示文稿':call.name.replace(/[_-]+/g, ' '),")
    change('        onTurnEnd: () => {',`        onTurnEnd: () => {
          zxProgress.phase=zxProgress.failure?'生成失败':'整理回复'`)
    change('    qcRunningRef.current = true',"    zxProgress.phase='检查页面布局'\n    qcRunningRef.current = true")
    change('        const useScreenshot = !forceGeometryOnly',`        zxProgress.phase='检查第 '+(page+1)+' 页布局'
        const useScreenshot = !forceGeometryOnly`)
    change('  const cancel = () => {',`  const cancel = () => {
    zxProgress.stop()
    onDeckProgressRef.current?.(null)
    patchProgressInLastAssistant(prev=>{
      if(prev.isDone)return prev
      const kept=prev.pages?.done??0
      return {...prev,isDone:true,doneOutcome:'cancelled',finalTotal:kept,
        doneSummary:kept?'已停止，保留 '+kept+' 页':'已停止生成'}
    })`)
    change('          const isLast = i === chat.length - 1',`          const isLast = i === chat.length - 1
          const liveProgress=isLast&&entry.role==='assistant'&&busy&&!entry.error&&!activeClarify&&!zxProgress.failure
            ?zxProgress:undefined`)
    const from=code.indexOf('                <span className="ai-typing-row">')
    const to=code.indexOf("              ) : entry.role === 'assistant' ?",from)
    if(from<0||to<=from)throw Error('Slides typing row changed')
    change(code.slice(from,to),'                null\n')
    change('              {entry.deckProgress && <DeckProgressCard progress={entry.deckProgress} />}',`              {entry.deckProgress && <DeckProgressCard progress={entry.deckProgress}
                activity={entry.deckProgress.isDone?undefined:liveProgress} />}
              {liveProgress&&!entry.text&&(!entry.deckProgress||entry.deckProgress.isDone)&&
                <SlideActivity progress={liveProgress} Typing={AiTypingIndicator}/>}`)
    change('      next[next.length - 1] = { ...last, deckProgress: updater(last.deckProgress ?? {}) }',
      '      next[next.length - 1] = { ...last, deckProgress: { ...updater(last.deckProgress ?? {}), zxLog } }')
    change('    updater: (prev: DeckProgressSnapshot) => DeckProgressSnapshot,\n  ) => {',
      '    updater: (prev: DeckProgressSnapshot) => DeckProgressSnapshot,\n  ) => {\n    const zxLog=zxProgress.log')
    change('  deckProgress?: DeckProgressSnapshot','  deckProgress?: DeckProgressSnapshot & {zxLog?:SlideProgress["log"]}')
    change('function DeckProgressCard({ progress }: { progress: DeckProgressSnapshot }) {',`function DeckProgressCard({ progress,activity }: { progress: DeckProgressSnapshot & {zxLog?:SlideProgress["log"]}; activity?:SlideProgress }) {
  const live=useSlideActivity(activity)
  const rows=live?.rows??progress.zxLog`)
    change('<div className="deck-progress-card">','<div className={live?"deck-progress-card zx-slide-activity":"deck-progress-card"}>')
    change(`{head.tone === 'running' && <span className="deck-progress-spinner" aria-hidden />}`,
      '<ActionIcon kind="model"/>')
    change('        {head.tone === \'done\' ? (',`        {live ? (
          <><span className="deck-progress-title" role="status">{live.phase}</span><time>{live.duration}</time></>
        ) : head.tone === 'done' ? (`)
    change('          <div className="deck-progress-steps">',`          {rows?.length?
            <SlideDetails rows={rows} Markdown={Markdown}/>:
          <div className="deck-progress-steps">`)
    change('          {pages && pages.items.length > 0 && (','          }\n          {pages && pages.items.length > 0 && (')
    change('            <div className="deck-progress-pages">',`            <details className="zx-slide-pages">
              <summary className="zx-slide-line"><ActionIcon kind="model"/>查看页面明细</summary>
              <div className="deck-progress-pages">`)
    change('              ))}\n            </div>\n          )}\n        </div>\n      </div>\n    </div>\n  )\n}\n\n/** Survey card:',
      '              ))}\n              </div>\n            </details>\n          )}\n        </div>\n      </div>\n    </div>\n  )\n}\n\n/** Survey card:')
    change("const label = anyRunning ? tr('aiGroupWorking') : tr('aiWorkedSteps', { n: tools.length })",
      "const label = anyRunning ? '执行中' : tools.some(tool=>tool.isError) ? '有步骤失败' : tr('aiWorkedSteps', { n: tools.length })")
    change('  const [open, setOpen] = useState(false)\n  const { head, steps }', '  const [open, setOpen] = useState(true)\n  const { head, steps }')
    // Streaming changes only the activity component. Follow its actual height
    // with the same user-controlled scroll preference as the main transcript.
    change('  const onLogScroll = () => {',`  useEffect(()=>{
    const log=logRef.current
    const row=log?.querySelector('.zx-slide-activity')
    if(!log||!row)return
    const observer=new ResizeObserver(()=>{
      if(stickToBottomRef.current)log.scrollTop=log.scrollHeight
    })
    observer.observe(row)
    return ()=>observer.disconnect()
  },[chat,open,busy])

  const onLogScroll = () => {`)
    change('  const pages = progress.pages',`  const pages = progress.pages
  const currentStep=steps.findLast(s=>s.stepStatus==='running')
  if(head.tone==='running')head.text=currentStep?.label||head.text
  if(head.tone==='error'&&progress.plan?.status==='error')
    head.text=progress.plan.label==='内容与版式'?'内容与版式校验失败':'大纲规划失败'
  if(progress.doneOutcome==='cancelled')for(const step of steps)if(step.stepStatus==='running'){
    step.stepStatus='stopped'
    step.label='已停止'
  }
  if(progress.isDone&&pages&&progress.finalTotal!=null&&progress.finalTotal<pages.total&&!progress.doneOutcome){
    head.text=progress.doneSummary||'部分页面未完成'
    head.tone='error'
  }`)
  }
  if(file.endsWith('/styles.css'))code+=`
.ai-msg-assistant .deck-progress-card{padding:0;border:none;border-radius:0;box-shadow:none;background:transparent}
.deck-progress-head{line-height:1.55}
.deck-progress-head svg,.zx-slide-activity .ai-typing-row svg{flex:none}
.deck-progress-head .ai-tool-chip-caret{margin-left:0}
.deck-progress-head :is(.deck-progress-title,.deck-progress-done){min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.deck-progress-head:hover :is(.deck-progress-title:not(.is-error),.deck-progress-done){color:var(--color-text-primary)}
.deck-progress-body.open{margin-top:9px}
.deck-progress-body .deck-progress-body-inner{margin-inline-start:7.5px;padding-inline-start:16px;border-inline-start:1px solid var(--color-border-default)}
.deck-progress-body.open .deck-progress-body-inner{padding-top:0}
.deck-progress-body:not(.open){visibility:hidden}
.zx-slide-activity :is(.deck-progress-head,.ai-typing-row)>time{order:2;margin-inline-start:auto;color:var(--color-text-secondary);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.zx-slide-activity .ai-typing-row{display:flex;align-items:center;gap:8px}
.zx-slide-log{max-height:min(36vh,320px);overflow-y:auto;scrollbar-width:thin;font-size:14px;line-height:1.55;overflow-wrap:anywhere;color:var(--color-text-secondary)}
.zx-slide-log>*+*,.zx-slide-pages{margin-top:9px}
.zx-slide-line{display:flex;gap:8px;align-items:flex-start}
.zx-slide-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.zx-slide-line time{white-space:nowrap;font-size:12px;line-height:22px;font-variant-numeric:tabular-nums}
.zx-slide-pages,.zx-slide-log details{color:inherit;font:inherit}
.deck-progress-card summary.zx-slide-line{color:inherit;font:inherit;cursor:pointer;list-style:none}
.deck-progress-card [data-state=error]{color:var(--slides-ai-step-error)}
.zx-slide-line svg{margin-top:3px;flex:none}
.deck-progress-card summary.zx-slide-line:hover{color:var(--color-text-primary)}
.deck-progress-card summary.zx-slide-line::after{content:"›";flex:none;opacity:.7}
.deck-progress-card details[open]>summary.zx-slide-line::after{transform:rotate(90deg)}
.zx-slide-copy [role=status]{color:var(--color-text-secondary);font-size:13px}
.zx-slide-copy{margin:6px 4px 0 24px;color:var(--color-text-primary);line-height:1.65;user-select:text}
.zx-slide-copy .ai-md .ai-md-h{margin:12px 0 4px;line-height:1.5;font-weight:600}
.zx-slide-copy .ai-md .ai-md-h:first-child{margin-top:0}
.zx-slide-record .ai-md>:last-child::after,.zx-slide-activity .ai-typing-elapsed{display:none}
.deck-progress-step-label{min-width:0;overflow-wrap:anywhere}
`
  return code
}
