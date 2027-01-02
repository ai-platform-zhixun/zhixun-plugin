// Added to the pinned GenOffice renderer at build time for the local zx-office preview.
import { showToast as zxToast } from './components/toast-bus'
import { isDocDirty as zxDirty } from './doc-dirty'
import { selectionForHost } from './host-bridge'
import { registerAiBusy } from './editor/ai-busy'

export function installZxOffice(deps: McpBridgeDeps & { open(path:string|undefined,confirm?:(target:string)=>Promise<boolean>):Promise<boolean>; create():Promise<boolean>; fromMaster(id:'committee-minutes'|'open-source-review'):Promise<boolean> }): () => void {
  const origin = new URL(location.href).searchParams.get('zxHost')
  if (!origin || (origin !== 'dsh-app://app' && origin !== document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')?.content && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) || parent === window) return () => {}
  // Keep the same editor throughout the session. Validate a write against
  // the live document without serialising prior versions to disk.
  const currentEditor = deps.getCtx().editor!
  const removeMarks = registerAiBusy(currentEditor)
  window.zxEvidenceReady=()=>{
    const ctx=deps.getCtx()
    return ctx.editor===currentEditor&&!!ctx.doc&&!ctx.saveInFlightRef.current&&!currentEditor.view.composing&&!zxLoading()
  }
  const unbind = bindWriteCheck(currentEditor, async () => {
    const ctx = deps.getCtx()
    if(new URL(location.href).searchParams.get('zxSessions')==='1'&&!window.zxCheckTurn)throw Error('会话未就绪。')
    await currentEditor.storage.aiScopeGuard.writing?.verifySources?.()
    await window.zxCheckTurn?.(true)
    if (ctx.editor !== currentEditor || !ctx.doc || ctx.saveInFlightRef.current ||
        currentEditor.view.composing || zxLoading()) throw Error('当前文档尚未就绪')
  })
  const handled = new Set<string>()
  let paths = new Map<string, string>()
  let previous = ''
  let chain = Promise.resolve()
  let chatShot: ChatSelection | undefined
  let disposed = false
  let snapshot: { editor: Editor; doc: unknown; key: string; index: number } | undefined
  function publish(message: object) {
    if (!disposed) parent.postMessage({ type: 'zx-office', ...message }, origin!)
  }
  function status() {
    const ctx = deps.getCtx()
    if (!ctx.editor || !ctx.doc) return
    const state = { path:ctx.doc.filePath||'', writing: document.documentElement.hasAttribute('data-zx-writing'),
      progress: document.documentElement.hasAttribute('data-zx-decision') ? '等待确认' : undefined, name: ctx.doc.fileName, dirty: zxDirty(ctx), ready: true }
    const next = JSON.stringify(state)
    if (next !== previous) { previous = next; publish({ state }) }
  }
  async function saveBeforeSwitch(choice:unknown,draft=false){
    const ctx=deps.getCtx()
    const editor=ctx.editor
    if(!editor||!ctx.doc)throw Error('文档尚未就绪')
    const ok=draft?await save(ctx,false,true,undefined,undefined,true):await save(ctx,choice==='copy'||!ctx.doc.filePath)
    if(!ok){
      if(choice==='copy'||!draft&&!ctx.doc.filePath)throw Error('未完成另存，当前稿件已保留。')
      throw Error('保存失败，当前稿件已保留。请继续编辑并另存为。')
    }
    // The native save can succeed with a stale snapshot. Wait for the new
    // file identity, then recheck unsaved edits before permitting a swap.
    await new Promise(resolve=>setTimeout(resolve,0))
    const live=deps.getCtx()
    if(!live.doc?.filePath||live.editor!==editor||live.saveIncompleteRef.current||zxDirty(live)||
      live.saveInFlightRef.current||editor.view.composing||zxLoading()||document.documentElement.hasAttribute('data-zx-writing'))
      throw Error('文档仍有未保存的修改，请继续编辑后重试。')
    if(draft){
      const files=await window.desktop.getRecentFiles()
      if(!files.includes(live.doc.filePath))throw Error('草稿已保存，但最近文件未更新。请继续编辑并另存到指定位置。')
      zxToast('上一份文稿已存为本机草稿，可从“最近文件”打开。')
    }
  }
  async function command(data: Record<string, unknown>) {
    const ctx = deps.getCtx()
    if (!ctx.editor || !ctx.doc || disposed) throw Error('文档尚未就绪')
    const editor = ctx.editor
    const invoke = (tool: string, input: object, track = false) => {
      const payload = { name: tool, input, track, author: '智询' }
      return withCommandAuthor(payload, () => runAgentCommand('run_tool', payload, editor, numIdsFor(ctx), deps.getAccess?.() ?? null))
    }
    switch (data.op) {
      case 'compose': {
        if(typeof data.key!=='string'||!data.key.trim()||data.key.length>16000)throw Error('请检查任务内容。')
        if(document.documentElement.hasAttribute('data-zx-writing'))throw Error('请等待智询写作完成。')
        return !window.dispatchEvent(new CustomEvent('zx-compose',{detail:data.key,cancelable:true}))
      }
      case 'prepare-new': {
        if(ctx.saveInFlightRef.current||editor.view.composing||zxLoading()||
          document.documentElement.hasAttribute('data-zx-writing'))throw Error('请等待当前文档处理完成。')
        if((ctx.doc.filePath||'')!==(data.path||''))throw Error('当前文档已经切换，请重新选择。')
        if(!zxDirty(ctx))return true
        const draft=!ctx.doc.filePath
        if(!draft&&data.choice!=='save'&&data.choice!=='copy')throw Error('文档有新的修改，请重新选择保存方式。')
        await saveBeforeSwitch(data.choice,draft)
        return true
      }
      case 'draft': {
        const text=data.text
        if(zxDirty(ctx)||ctx.saveInFlightRef.current||editor.view.composing||zxLoading()||
          document.documentElement.hasAttribute('data-zx-writing'))throw Error('请先保存当前文档并等待写作完成。')
        if(data.master==='committee-minutes'||data.master==='open-source-review')return deps.fromMaster(data.master)
        if(typeof text!=='string'||!text.trim()||text.length>100000||text.includes('\0'))throw Error('请输入不超过十万字的正文。')
        // Use text nodes only. Markup from conversations must never become executable HTML.
        const palette={notice:'B32625',report:'214A80',research:'116861',plain:'222222'}
        const tone=typeof data.tone==='string'&&Object.hasOwn(palette,data.tone)?palette[data.tone as keyof typeof palette]:undefined
        const blocks=text.split(/\r?\n/).map(line=>{
          const heading=/^(#{1,6})\s+(.+)$/.exec(line)
          return heading?{type:'docHeading',attrs:{level:heading[1].length},value:heading[2]}:
            {type:'docParagraph',attrs:{},value:line.replace(/^[-*]\s+/,'• ')}
        })
        const {schema}=editor.state
        const content=formatDraft(blocks,!tone).map(({type,attrs,value})=>{
          const node=schema.nodes[type]
          if(tone&&type==='docHeading'){
            const level=Number(attrs.level)
            const style=schema.marks.docTextStyle.create({bold:true,color:level>1&&tone===palette.notice?palette.plain:tone})
            return node.createChecked({level,align:level===1?'center':'left'},schema.text(value,[style]))
          }
          return node.createChecked(attrs,value?schema.text(value):null)
        })
        // The browser has already allocated a blank working copy on the server.
        const remote=origin===document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')?.content
        const blank=remote?'/office/'+new URL(location.href).searchParams.get('id'):''
        if(remote){
          if(data.blankPath!==blank||ctx.doc.filePath!==blank||editor.state.doc.textContent.trim())
            throw Error('模板仅能写入刚新建的空白文档。')
        }else if(!await deps.create())throw Error('已取消新建草稿。')
        // Let React commit the new file identity before using the live context.
        await new Promise(resolve=>setTimeout(resolve,0))
        const live=deps.getCtx()
        if(live.editor!==editor||!live.doc||(live.doc.filePath||'')!==blank||editor.state.doc.textContent.trim()||zxDirty(live))
          throw Error('新文档状态发生变化，请确认当前文档后重试。')
        const state=editor.state
        const transaction=state.tr.replaceWith(0,state.doc.content.size,content)
        editor.view.dispatch(transaction)
        if(!editor.state.doc.textContent.trim())throw Error('写入草稿失败。')
        if(remote&&data.materials?.length){
          const accepted=!window.dispatchEvent(new CustomEvent('zx-word-quotes',{
            cancelable:true,detail:{editor,path:blank,materials:data.materials}
          }))
          if(!accepted)throw Error('正文已转入，材料未载入，请在 Word 中重新添加。')
        }
        return true
      }
      case 'show-chat':
        window.dispatchEvent(new Event('zx-show-chat'))
        return true
      case 'resume-chat': {
        if(document.documentElement.hasAttribute('data-zx-writing'))throw Error('请先等待当前写作完成。')
        return new Promise<boolean>((resolve,reject)=>{
          const event=new CustomEvent('zx-resume-chat',{cancelable:true,detail:{doc:data.doc,session:data.session,resolve,reject}})
          if(window.dispatchEvent(event))resolve(false)
        })
      }
      case 'disk': return window.desktop.zxDisk(data.path)
      case 'pick': return window.desktop.zxPick()
      case 'list': {
        const list = (await window.desktop.getRecentFiles()).filter(path => /\.docx$/i.test(path))
        paths = new Map(list.slice(0,100).map(path => [crypto.randomUUID(),path]))
        return Array.from(paths, ([key,path]) => {
          const parts = path.split(/[\\/]/)
          return { key, name: parts.pop(), folder: parts.join('\\'), current: path === ctx.doc?.filePath }
        })
      }
      case 'delivery':
      case 'catalog-open':
      case 'recent':
      case 'open':
      case 'new': {
        const path = data.op==='delivery'?String(data.path):data.op==='catalog-open'?await window.desktop.zxResolve(data.key):paths.get(String(data.key))
        if(data.op==='delivery'&&!/[/\\\\]deliveries[/\\\\][a-f0-9]{64}[/\\\\][^/\\\\]+\.docx$/i.test(path!))throw Error('无效的工作副本。')
        if (data.op === 'recent' && !path) throw Error('最近文档列表已更新，请重新选择。')
        if (path && path === ctx.doc.filePath&&!data.reload) return true
        if (document.documentElement.hasAttribute('data-zx-writing')) throw Error('请等待智询写作完成，或先停止生成。')
        const interactive=data.op==='open'||data.op==='catalog-open'&&data.interactive===true
        if (!interactive&&zxDirty(ctx)) throw Error('请先保存当前文档，再切换文件。')
        snapshot = undefined
        if (data.op === 'new') return deps.create()
        let cancelled = false
        const cancel = () => { cancelled = true }
        window.addEventListener('zx-recovery-cancel',cancel)
        try {
          let discard:string|undefined
          const confirm=async(target:string)=>{
            const current=deps.getCtx()
            const doc=current.doc
            const before=editor.state.doc
            const check=()=>{
              const live=deps.getCtx()
              if(disposed||!doc||live.doc!==doc||live.editor!==editor||before!==editor.state.doc||
                live.saveInFlightRef.current||editor.view.composing||zxLoading()||document.documentElement.hasAttribute('data-zx-writing'))
                throw Error('当前文档正在处理或已变化，请稍后重新打开。')
            }
            check()
            if(doc.filePath===target){cancelled=true;return false}
            if(!zxDirty(current))return true
            const choice=await askSwitch(data.id,doc.fileName,!!doc.filePath)
            if(choice!=='save'&&choice!=='copy'&&choice!=='discard'){cancelled=true;return false}
            check()
            if(choice==='discard')discard=doc.filePath
            else {
              await saveBeforeSwitch(choice)
              // Save As may have replaced the picked file after it was read.
              if(deps.getCtx().doc?.filePath===target){cancelled=true;return false}
            }
            return true
          }
          if (await deps.open(path,interactive?confirm:undefined)){
            // Only remove recovery after a successful replacement, never on a failed parse.
            if(discard&&discard!==path)await window.desktop.zxDiscardRecovery(discard)
            return true
          }
          if (cancelled||data.op==='open') return 'cancelled'
          throw Error('未能打开文档，请检查文件位置或重新选择。')
        } finally { window.removeEventListener('zx-recovery-cancel',cancel) }
      }
      case 'chat-capture':
      case 'chat-apply': {
        if(zxLoading()||ctx.saveInFlightRef.current||editor.view.composing||!editor.isEditable||
          document.documentElement.hasAttribute('data-zx-writing')||ctx.doc.filePath!==data.path)
          throw Error('当前文件不可修改，请等待操作结束并核对文件。')
        const {doc,selection}=editor.state
        if(data.op==='chat-capture'){
          chatShot=undefined
          const {from,to,$from,$to}=selection
          const slice=doc.slice(from,to).content
          const text=doc.textBetween(from,to)
          if(!$from.sameParent($to)||!$from.parent.isTextblock||!text.trim()||text.length>4000||
              slice.childCount!==1||!slice.firstChild?.isText)
            throw Error('请在同一段落内选取格式一致的正文，最多 4000 个字符。')
          const key=crypto.randomUUID()
          chatShot={key,doc,from,to,text}
          return {key,text}
        }
        const shot=chatShot
        const replacement=chatReplacement(shot,doc,data.key,data.text)
        if(!shot)throw Error('请重新选择正文。')
        chatShot=undefined
        // The selected text node owns the formatting, even at a run boundary.
        const {from,to}=shot
        const marks=doc.slice(from,to).content.firstChild!.marks
        const tr=editor.state.tr.replaceWith(from,to,editor.schema.text(replacement,marks))
        editor.view.dispatch(tr.scrollIntoView())
        if(editor.state.doc!==tr.doc)throw Error('请检查文档是否允许编辑。')
        return true
      }
      case 'read': {
        const selection = selectionForHost(editor)
        const index = Number(data.index ?? selection.startBlockIndex)
        if (!Number.isSafeInteger(index) || index < 0 || index >= editor.state.doc.childCount) throw Error('段落位置已变化')
        const doc = editor.state.doc
        const block = doc.child(index)
        const result = await invoke('read_blocks', { startBlockIndex: index, endBlockIndex: index })
        if (editor.state.doc !== doc) throw Error('文档已变化，请重新读取')
        snapshot = { editor, doc, key: crypto.randomUUID(), index }
        return { key: snapshot.key, text: block.textContent, selection, result }
      }
      case 'revise': {
        const prior = snapshot
        snapshot = undefined
        if (!prior || prior.key !== data.key || prior.editor !== editor || prior.doc !== editor.state.doc) {
          throw Error('文档已变化，请重新选取后再修订')
        }
        const { find, replace } = data
        const text = editor.state.doc.child(prior.index).textContent
        if (typeof find !== 'string' || !find || typeof replace !== 'string' || replace === find ||
            find.length > 4000 || replace.length > 8000 || text.split(find).length !== 2) {
          throw Error('请在同一段中选择唯一的原文，并输入不同的替换内容')
        }
        if (zxLoading() || ctx.saveInFlightRef.current || editor.view.composing) throw Error('文档尚未就绪')
        if (editor.state.doc !== prior.doc) throw Error('文档已变化，请重新选取后再修订')
        return invoke('apply_ops', { ops: [{ op: 'findReplace', find, replace, matchCase: true,
          target: { blockIndexes: [prior.index] } }] }, true)
      }
      case 'revisions': return invoke('read_revisions', {})
      case 'save': return save(ctx, data.as === true || !ctx.doc.filePath)
      default: throw Error('不支持的编辑请求')
    }
  }
  const receive = (e: MessageEvent) => {
    if (e.origin !== origin || e.source !== parent || e.data?.type !== 'zx-office:request' || typeof e.data.id !== 'string') return
    if (handled.has(e.data.id)) return
    handled.add(e.data.id)
    if (handled.size > 256) handled.delete(handled.values().next().value!)
    chain = chain.then(async () => {
      try { publish({ id: e.data.id, value: await command(e.data) }) }
      catch (err) { publish({ id: e.data.id, error: err instanceof Error ? err.message : '编辑失败' }) }
      status()
    })
  }
  const timer = setInterval(status, 250)
  window.addEventListener('message', receive)
  return () => { disposed = true; delete window.zxEvidenceReady; removeMarks(); unbind(); clearInterval(timer); window.removeEventListener('message', receive) }
}
