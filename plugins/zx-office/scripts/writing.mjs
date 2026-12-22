import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const sourcePath = JSON.stringify(resolve(import.meta.dirname, '../src/writing.ts').replaceAll('\\', '/'))

/** Apply only to the pinned Docs bundle. Fail the build when a hook moves. */
export function protectWriting(file, source, replace) {
  let code = source
  const replaceSection = (start, end, body) => {
    const a = code.indexOf(start)
    const b = code.indexOf(end,a+start.length)
    if (a<0 || b<0) throw Error('Missing Word integration hook: '+start)
    change(code.slice(a,b), body)
  }
  const change = (before, after) => { code = replace(code, before, after) }
  const append = (before, addition) => change(before, before + '\n' + addition)
  if (file.endsWith('/packages/agent-core/src/electron-transport.ts')) {
    append('          options.start({', '            zxModelTurn: request.zxModelTurn, zxRun: globalThis.zxWordRun, zxSelectionOnly: globalThis.zxSelectionOnly, zxNoHistory: globalThis.zxNoHistory, zxAssessment: globalThis.zxWordRun && globalThis.zxAssessment?.run===globalThis.zxWordRun && !globalThis.zxSelectionOnly ? globalThis.zxAssessment.data : undefined,')
    // Slides has a request-scoped idle watchdog in the model bridge. Keep the
    // longer IPC watchdog for lost events, without imposing a total deadline.
    change('export interface IpcTransportOptions<S> {','export interface IpcTransportOptions<S> {\n  zxSlides?: boolean')
    change('const settle = () => {', `const zxReport = globalThis.zxWordRun && request.tools?.some(t=>t.name==='fill_assessment')
      const trackProgress = options.zxSlides || !!request.zxModelTurn || !!globalThis.zxWordRun
      const zxAssessmentReview = globalThis.zxWordRun && globalThis.zxNoHistory && !request.tools?.length && request.system?.includes('为技术架构委员会起草会前评估')
      const deadline = options.zxSlides || zxReport ? undefined : setTimeout(expire, zxAssessmentReview ? 900_000 : 180_000)
      function expire() {
        if (settled) return
        fail(timeoutText())
        options.cancel(requestId)
      }
      const settle = () => {
        clearTimeout(deadline)`)
    change(`silenceTimer = setTimeout(() => {
          options.cancel(requestId)
          fail(timeoutText())
        }, IPC_STREAM_SILENCE_TIMEOUT_MS)`, 'silenceTimer = setTimeout(expire, options.zxSlides ? IPC_STREAM_SILENCE_TIMEOUT_MS : 45_000)')
    change(`if (chunk.type === 'ping') {
          armSilence()`, `if (chunk.type === 'ping') {
          if (trackProgress && 'zxActivity' in chunk && chunk.zxActivity === 'arguments') armSilence()
          return`)
    change(`if (chunk.type === 'delta') {
          armSilence()`, `if (chunk.type === 'delta') {
          if (chunk.text?.trim()) armSilence()`)
    change("if (chunk.type === 'reasoning') {\n          armSilence()",`if (chunk.type === 'reasoning') {
          if (trackProgress && chunk.text?.trim()) armSilence()`)
    change('                      : (chunk.error ?? options.unknownErrorText()),',
      '                      : (chunk.error ?? options.unknownErrorText()),\n            chunk.errorCode,')
    // Ignore legacy usage messages explicitly. Unknown events reset the idle timer.
    change(`if (chunk.type === 'usage') {
          armSilence()
          if (chunk.usage) cb.onUsage?.(chunk.usage)`, `if (chunk.type === 'usage') {
          return`)
    change('return { cancel: () => options.cancel(requestId) }', `return { cancel: () => {
        if (settled) return
        settle()
        options.cancel(requestId)
        cb.onDone()
      } }`)
    return code
  }
  if (file.endsWith('/apps/docs/src/renderer/ai/doc-writer.ts')) {
    append('export interface AiDocWriter {', `  onEdit?(conflict: boolean, whole: boolean): void\n  onPreview?(show: (() => void) | null): void`)
    change('    position: WritePosition,', `    private readonly position: WritePosition,
    private readonly onEdit?: AiDocWriter['onEdit'],`)
    change(`    this.from = transaction.mapping.map(this.from, 1)
    this.to = Math.max(this.from, transaction.mapping.map(this.to, -1))`, `    if (this.closed || this.preserveDraft) return
    // Compare the complete slice, including marks, attributes and structure.
    // Steps such as AddMark have an empty position map.
    const start = transaction.mapping.mapResult(this.from, 1)
    const end = transaction.mapping.mapResult(this.to, -1)
    const whole = this.position.kind === 'whole'
    const overlaps = this.to > this.from
      ? start.deletedAcross || end.deletedAcross || end.pos <= start.pos ||
        !transaction.before.slice(this.from, this.to).eq(transaction.doc.slice(start.pos, end.pos))
      : start.deletedAcross || start.pos !== end.pos
    if (!overlaps) {
      this.from = start.pos
      this.to = end.pos
    }
    if (whole || overlaps) {
      this.preserveDraft = overlaps
      this.conflict = true
      this.pending = null
      if (this.timer !== null) clearTimeout(this.timer)
      this.timer = null
    }
    this.onEdit?.(this.conflict, whole)
    queueMicrotask(()=>this.zxShowRange())`)
    code="import {setAiBusy as zxMark} from '../editor/ai-busy'\n"+code
    append('  private follow = true',`  private zxShowRange() {
    if(this.closed||this.editor.isDestroyed||this.conflict||this.to<=this.from)return
    const doc=this.editor.state.doc
    if(this.to>doc.content.size)return
    const start=doc.resolve(this.from).index(0)
    const end=doc.resolve(this.to-1).index(0)
    zxMark(this.editor.view,[{start,end,label:'智询草稿'}])
  }`)
    append('    this.to = at + next.slice(keep).reduce((size, n) => size + n.nodeSize, 0)','    this.zxShowRange()')
    append('    this.closed = true','    if(!this.editor.isDestroyed)zxMark(this.editor.view,[])')
    append('  private follow = true', `  showPreview(): void {
    if (this.closed) return
    if (this.timer !== null) clearTimeout(this.timer)
    this.flush()
    this.scrollToEnd()
  }`)
    append('  private closed = false', '  conflict = false\n  private preserveDraft = false')
    change('if (this.closed) return\n    this.pending', 'if (this.closed || this.conflict) return\n    this.pending')
    change('if (this.to > this.from && !this.editor.isDestroyed)', 'if (!this.preserveDraft && this.to > this.from && !this.editor.isDestroyed)')
    return code
  }
  if (file.endsWith('/apps/docs/src/renderer/ai/tools.ts')) {
    change('new DraftLanding(editor, numIds, position)', 'new DraftLanding(editor, numIds, position, writer.onEdit)')
    append('  const draft = new DraftLanding(editor, numIds, position, writer.onEdit)', '  writer.onPreview?.(() => draft.showPreview())')
    change('    rendered = draft.finish()', '    writer.onPreview?.(null)\n    rendered = draft.finish()')
    append('    rendered = draft.finish()\n  }', `  if (signal?.aborted) return fail(summary, 'Draft cancelled.')
  if (draft.conflict) return fail(summary, 'Draft edited by the user. Generation stopped.')`)
    append('  const staleSummary = staleSummaryOf(call)', `  if (staleSummary && hasProtocol(JSON.stringify(call.input))) {
    return fail(staleSummary(), 'Tool markup is not document content. Do not insert it.')
  }`)
    return code + '\nimport { hasProtocol } from ' + sourcePath + '\n'
  }
  if (!file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')) return
  code="import {setAiBusy as zxMark,sanitizeAiBusyRanges} from '../editor/ai-busy'\n"+code
  append('    if (scope) setInactiveSelectionShown(editor, true)',`    if(scope&&!retryScope&&!editor.state.selection.empty){
      const { $from,$to }=editor.state.selection
      zxMark(editor.view,[{start:$from.index(0),end:$to.index(0),label:'智询处理中'}])
    }`)
  append('    if (!busy) setInactiveSelectionShown(editor, false)','    if(!busy&&!editor.isDestroyed)zxMark(editor.view,[])')
  append('        onToolExecuted: ({ call, execution, snapshotBefore }) => {',`          if((execution.mutated||execution.isError)&&!editorRef.current.isDestroyed)
            zxMark(editorRef.current.view,[])`)
  append('  const writerEpochRef = useRef(0)', `  const writerStop = useRef<AbortController | null>(null)
  const notice = useRef('')
  const concurrentEdit = useRef(false)
  const rollbackDocs = useRef(new WeakMap<PmNode, typeof editor.state.doc>())
  const lastMutation = useRef<typeof editor.state.doc | null>(null)
  const unsafeReplay = useRef(false)`)
  const injected = name => readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
  replaceSection('    const attempt = () =>\n      streamText({','  }\n  const runDocWriterRef',injected('writer-flow.ts'))
  change('useState<{ blocks: number } | null>(null)',
    'useState<{ blocks:number; stopped:boolean; stalled:boolean; canResume:boolean } | null>(null)')
  change('const partialResolverRef = useRef<((keep: boolean)', "const showDraft = useRef<(() => void) | null>(null)\n  const partialResolverRef = useRef<((keep: boolean | 'resume')")
  change('const decidePartial = (keep: boolean)', "const decidePartial = (keep: boolean | 'resume')")
  append('  const [activePartial, setActivePartial] = useState<{ blocks:number; stopped:boolean; stalled:boolean; canResume:boolean } | null>(null)', `  useEffect(()=>{
    const root=document.documentElement
    root.toggleAttribute('data-zx-decision',!!activePartial)
    return ()=>root.removeAttribute('data-zx-decision')
  },[activePartial])`)
  replaceSection('        {activePartial && (','        {revisionCount > 0 && (',injected('word-decision.tsx'))
  change('        <AiComposer\n','        {!activePartial && <AiComposer\n')
  change('        />\n      </div>\n    </aside>', '        />}\n      </div>\n    </aside>')
  append('          const isLast = i === chat.length - 1', "          if (activePartial && isLast && entry.role === 'assistant') return null")
  append('            write: (spec, onProgress, signal) => runDocWriterRef.current(spec, onProgress, signal),', `            onPreview: show => { showDraft.current = show },\n            onEdit: (conflict, whole) => {
              concurrentEdit.current = true
              unsafeReplay.current = true
              if (!conflict) return
              notice.current = whole ? writingNotice.rewrite : writingNotice.conflict
              writerStop.current?.abort()
              decidePartial(false)
            },`)
  append('        onToolStart: (call) => {', `          const target=call.input
          if(call.name==='replace_blocks'||call.name==='apply_ops'||call.name==='write_document'){
            const blocks=call.name==='apply_ops'&&Array.isArray(target.ops)
              ?target.ops.flatMap(op=>Array.isArray(op?.target?.blockIndexes)?op.target.blockIndexes.map(index=>({start:index,end:index})):[])
              :call.name==='replace_blocks'?[{start:target.startBlockIndex,end:target.endBlockIndex}]:[]
            const ranges=sanitizeAiBusyRanges(blocks).filter(r=>r.end<editorRef.current.state.doc.childCount)
            if(!editorRef.current.isDestroyed)zxMark(editorRef.current.view,ranges.map(r=>({...r,label:'智询正在修改'})))
          }
          if (lastMutation.current && lastMutation.current !== editorRef.current.state.doc)
            concurrentEdit.current = true`)
  // A temporary paragraph flag is independent of native pending revisions.
  replaceSection('            // tracking off: accept immediately', '          // mind maps ride', `            clearAiHighlights(true)
          }
`)
  append('            clearAiHighlights(true)\n          }', `          if (execution.mutated) {
            unsafeReplay.current = true
            lastMutation.current = editorRef.current.state.doc
            if (runSnapshotRef.current && !concurrentEdit.current)
              rollbackDocs.current.set(runSnapshotRef.current, lastMutation.current)
          }
          if (call.name === 'write_document') {
            if (execution.isError && (!notice.current || notice.current === writingNotice.adopted))
              notice.current = writingNotice.failed
            if (notice.current) {
              msgQueue.hold()
              loopRef.current?.cancel()
            }
          }`)
  change('          const finalText = truncated', '          const finalText = notice.current || (truncated')
  change('            : baseText\n          patchLastAssistant', '            : baseText)\n          patchLastAssistant')
  change("          window.dispatchEvent(new Event('ai-docs-run-done'))", "          if (!cancelled) window.dispatchEvent(new Event('ai-docs-run-done'))")
  change('if (!cancelled && (finalText || runToolsRef.current.length > 0))', 'if (notice.current || (!cancelled && (finalText || runToolsRef.current.length > 0)))')
  change('    loopRef.current?.cancel()\n  }', `    if (writerStop.current) writerStop.current.abort()
    else if (!partialResolverRef.current) loopRef.current?.cancel()
  }`)
  append('    runSnapshotRef.current = null', `    notice.current = ''
    concurrentEdit.current = false
    lastMutation.current = null
    unsafeReplay.current = false`)
  change('isLast && !busy && lastInstructionRef.current &&', 'isLast && !busy && !unsafeReplay.current && lastInstructionRef.current &&')
  change('                  {entry.snapshot && (', '                  {entry.snapshot && rollbackDocs.current.get(entry.snapshot) === editor.state.doc && (')
  append('  const rollback = (entryIdx: number, snapshot: PmNode) => {', '    if (rollbackDocs.current.get(snapshot) !== editor.state.doc) return')
  append('      writerEpochRef.current++', '      writerStop.current?.abort()')
  return code + '\nimport { writerFragment, retryWriter, writingFailure, writingNotice, continuationPrompt, joinDraft } from ' + sourcePath + '\n'
}
