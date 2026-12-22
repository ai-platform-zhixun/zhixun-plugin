/** Validate the active editor and coalesce repeated editing tools in a model run. */
type DocumentEditor = { state: { doc: object }; isDestroyed: boolean }
type Call = { name:string; id:string; input:Record<string,unknown> }
type Result = { summary:string; output:string; mutated?:boolean; isError?:boolean }
type Run = {
  requests: Map<string,{signature:string; result:Promise<Result>}>
  mutations: Map<string,Promise<Result>>
}
const runs = new WeakMap<AbortSignal,Run>()
const readers = new Set(['get_document_context','read_blocks','read_revisions','read_comments',
  'read_notes','list_styles','web_search','image_search','analyze_media','generate_mindmap'])
const guards = new WeakMap<DocumentEditor,()=>Promise<void>>()

/** @param editor Active editor. @param check Validate the live document. @returns Teardown for this registration. */
export function bindWriteCheck(editor:DocumentEditor,check:()=>Promise<void>) {
  guards.set(editor,check)
  return () => { if (guards.get(editor)===check) guards.delete(editor) }
}

function refused(message:string): Result {
  return {isError:true,summary:message,output:message}
}

/** @param editor Current document. @param call Model tool request. @param signal Per-run cancellation.
 * @param execute Native editor tool. @returns The first execution or an acknowledgement of a duplicate. */
export async function guardDocumentTool(editor:DocumentEditor,call:Call,signal:AbortSignal|undefined,
  execute:()=>Result|Promise<Result>):Promise<Result> {
  if (signal?.aborted || editor.isDestroyed) return refused('写入已取消。')
  if (readers.has(call.name) || call.input.dryRun === true && call.name === 'apply_ops') return execute()
  const guard = guards.get(editor)
  if (!guard) return refused('编辑器尚未就绪，请稍后重试。')
  const run:Run = signal && runs.get(signal) || {requests:new Map(),mutations:new Map()}
  if (signal) runs.set(signal,run)
  const signature = JSON.stringify([call.name,call.input])
  const previous = run.requests.get(call.id)
  if (previous) {
    if (previous.signature!==signature) return refused('请求编号已使用，未重复写入。')
    const first = await previous.result
    return {...first,mutated:false}
  }
  const inFlight = run.mutations.get(signature)
  if (inFlight) {
    const first = await inFlight
    return {...first,mutated:false}
  }
  const before = editor.state.doc
  const result = (async () => {
    try {
      await guard()
    } catch {
      return refused('当前文档尚未就绪，本次未写入。请稍后重试。')
    }
    if (signal?.aborted || editor.isDestroyed || guards.get(editor)!==guard || editor.state.doc!==before)
      return refused('文档已变化，请重新读取后再修改。')
    return execute()
  })()
  // Reserve before the asynchronous permission check. A failed write can have partial effects.
  run.mutations.set(signature,result)
  void result.then(response=>{
    if(!response.mutated)run.mutations.delete(signature)
  },()=>{})
  run.requests.set(call.id,{signature,result})
  return result
}
