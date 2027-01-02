// Inserted inside the pinned Word AiPanel. Mutable run state also serves the native loop's callbacks.
  type ZxRow={id:string;workspace:string;title:string;updated?:number;lastUsed?:boolean}
  type ZxSpace={workspace:string}
  type ZxBinding={workspace:string;doc:string;path:string;session:string}
  type ZxRun=ZxBinding&{run:string;generation:number;stop:()=>void}
  const zxHost=new URL(location.href).searchParams.get('zxHost')
  const zxUnified=!!zxHost&&new URL(location.href).searchParams.get('zxSessions')==='1'
  // Defer only the first history lookup. Collapsing again must not tear down a live run.
  const [zxDeferred,zxDefer]=useState(()=>window.parent!==window&&new URL(location.href).searchParams.get('zxBeside')==='1')
  useEffect(()=>{if(open&&zxDeferred)zxDefer(false)},[open,zxDeferred])
  const [zxDraft]=useState(()=>crypto.randomUUID())
  const zxBound=useRef<ZxBinding|null>(null)
  const zxJob=useRef<ZxRun|null>(null)
  const zxSeq=useRef(0)
  const zxSaving=useRef(Promise.resolve())
  const zxEdits=useRef(new Map<string,ZxBinding&{run:string}>())
  const zxProgress=useRef(0)
  const zxStream=(text:string)=>{
    const job=zxJob.current
    if(!job||performance.now()-zxProgress.current<150)return
    zxProgress.current=performance.now()
    const {session,workspace,doc,run}=job
    void zxCall({op:'progress',session,workspace,doc,run,text}).catch(()=>{})
  }
  const [zxSpace,zxSetSpace]=useState<ZxSpace>()
  const [zxRows,zxSetRows]=useState<ZxRow[]>([])
  const [zxOpen,zxShowHistory]=useState(false)
  const zxTrigger=useRef<HTMLButtonElement>(null)
  const zxMenu=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!zxOpen)return
    const outside=(event:Event)=>{
      if(event.target instanceof Node&&!zxMenu.current?.contains(event.target)&&!zxTrigger.current?.contains(event.target))zxShowHistory(false)
    }
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape')return
      event.preventDefault()
      event.stopPropagation()
      zxShowHistory(false)
      zxTrigger.current?.focus()
    }
    const current=zxMenu.current?.querySelector<HTMLButtonElement>('button[aria-current="true"]')
    const focus=current??zxMenu.current?.querySelector<HTMLButtonElement>('button')??zxMenu.current
    focus?.focus({preventScroll:true})
    current?.scrollIntoView({block:'nearest'})
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('focusin',outside,true)
    document.addEventListener('keydown',escape,true)
    return ()=>{
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('focusin',outside,true)
      document.removeEventListener('keydown',escape,true)
    }
  },[zxOpen])
  const [zxId,zxSelect]=useState('')
  const [zxEarlier,zxSetEarlier]=useState(0)
  const [zxIssue,zxReport]=useState('')
  const [zxLoadingList,zxLoadingChange]=useState(false)
  const zxError=(e:unknown)=>zxReport(e instanceof Error?e.message:'无法连接智询，请重试。')
  function zxCall<T>(input:object){
    return new Promise<T>((resolve,reject)=>{
      const id=crypto.randomUUID()
      const clear=()=>{window.removeEventListener('message',receive);clearTimeout(timer)}
      const receive=(e:MessageEvent)=>{
        if(e.source!==parent||e.origin!==zxHost||e.data?.type!=='zx-word:reply'||e.data.id!==id)return
        clear()
        if(e.data.error)reject(Error(e.data.error))
        else resolve(e.data.value)
      }
      const timer=setTimeout(()=>{clear();reject(Error('智询未响应，请重新加载会话。'))},36000)
      window.addEventListener('message',receive)
      parent.postMessage({type:'zx-word:request',id,input},zxHost!)
    })
  }
  const zxEnd=(text:string,abort=false)=>{
    const job=zxJob.current
    if(!job)return
    job.stop()
    zxJob.current=null
    const {workspace,session,run,doc}=job
    const mutated=!!lastMutation.current&&!abort
    if(mutated)zxEdits.current.set(session,{workspace,session,run,doc,path:job.path})
    zxSaving.current=zxCall({op:abort?'cancel':'finish',workspace,session,run,doc,text,mutated})
      .then(()=>{}).catch(e=>{if(!abort)zxError(e)})
  }
  async function zxBegin(instruction:string,pending:{aborted:boolean},generation:number,original:typeof editor.state.doc,range:typeof editor.state.selection,attachments:AttachmentMeta[]){
    const bound=zxBound.current
    if(!bound)throw Error('请先选择会话。')
    await zxSaving.current
    if(pending.aborted||generation!==currentDocGeneration()||bound!==zxBound.current)return
    const name=bound.path.split(/[\\/]/).pop()||'未命名文档'
    const result=await zxCall<{run:string;session:string}>({
      op:'start',...bound,name,text:instruction,attachments
    })
    const {session,run}=result
    const scope={...bound,session,run}
    if(pending.aborted||pendingSendRef.current!==pending||generation!==currentDocGeneration()||bound!==zxBound.current){
      await zxCall({...scope,op:'cancel'})
      return
    }
    if(!bound.session){
      zxSetRows(prev=>[{id:session,workspace:bound.workspace,title:instruction.slice(0,48)},...prev])
      zxSelect(session)
      bound.session=session
    }
    loopRef.current?.reset()
    window.zxWordRun=run
    const check=async(write=false)=>{
      if(zxJob.current?.run!==run||generation!==currentDocGeneration())throw Error('当前文档已切换。')
      await zxCall({...scope,op:'check'})
      if(zxJob.current?.run!==run||generation!==currentDocGeneration())throw Error('本轮已停止。')
      // Heartbeats authorize the run. Only the entry to a tool needs the original target.
      // During streaming DraftLanding maps edits and owns the range until commit.
      if(!write)return
      const current=editorRef.current.state
      const base=lastMutation.current??original
      if(!current.doc.eq(base)||(!lastMutation.current&&!range.empty&&!range.eq(current.selection))){
        notice.current='写入前目标已变化，智询已停写。请核对正文后再试。'
        unsafeReplay.current=true
        throw Error(notice.current)
      }
    }
    let checking=false
    const timer=setInterval(()=>{
      if(checking)return
      checking=true
      void check().catch(e=>{
        if(zxJob.current?.run!==run)return
        notice.current=writingNotice.session
        zxEnd('',true)
        decidePartial(false)
        cancel()
      }).finally(()=>{checking=false})
    },2000)
    window.zxCheckTurn=check
    zxJob.current={...scope,generation,stop:()=>{
      if(window.zxWordRun===run){delete window.zxWordRun;delete window.zxNoHistory;delete window.zxAssessment}
      clearInterval(timer)
      if(window.zxCheckTurn===check)delete window.zxCheckTurn
    }}
  }
  async function zxRead(scope:ZxBinding,seq:number,before?:number){
    const page=await zxCall<{items:ChatEntry[];earlier:number}>({...scope,op:'page',before})
    if(seq!==zxSeq.current)return
    zxSetEarlier(page.earlier)
    setHistoricChat(previous=>before?[...page.items,...previous]:page.items)
  }
  async function zxOlder(){
    const bound=zxBound.current
    if(!bound?.session||!zxEarlier||zxLoadingList)return
    const seq=zxSeq.current
    zxLoadingChange(true)
    try{await zxRead(bound,seq,zxEarlier)}
    catch(e){if(seq===zxSeq.current)zxError(e)}
    finally{if(seq===zxSeq.current)zxLoadingChange(false)}
  }
  async function zxLoad(pick?:string){
    zxShowHistory(false)
    const seq=++zxSeq.current
    const prior=zxBound.current
    zxBound.current=null
    zxReport('')
    zxLoadingChange(true)
    zxSetEarlier(0)
    zxSelect('')
    zxSetRows([])
    newChat()
    setInput('')
    lastAttachmentsRef.current=[]
    lastScopeRef.current=null
    lastInstructionRef.current=''
    const path=filePath||''
    const first=prior&&!prior.path&&path
    // Capture the saved identity while the file is current. A subsequent new
    // document cancels rendering, not the link for an already completed save.
    // New/open remounts AiPanel. Its local ref cannot order the next panel's
    // lookup after this save. Share only the pending bind for the same file.
    const bindings=window.zxFirstSaves??=new Map<string,Promise<void>>()
    if(first){
      const pending=Promise.all([zxSaving.current,window.desktop.zxHistory({op:'document',file:path})])
        .then(async([,doc])=>{
          await zxCall({...prior,path,doc,op:'bind',previous:prior.doc,firstSave:true})
        }).catch(()=>zxReport('已保存文件，未能关联原对话。请核对本文历史。'))
      zxSaving.current=pending
      bindings.set(path,pending)
      void pending.then(()=>{if(bindings.get(path)===pending)bindings.delete(path)})
    }
    try{
      await Promise.all([zxSaving.current,bindings.get(path)])
      if(seq!==zxSeq.current)return
      const space=await zxCall<ZxSpace>({op:'workspace'})
      if(seq!==zxSeq.current)return
      zxSetSpace(space)
      const {workspace}=space
      if(!workspace)return
      const doc=path?await window.desktop.zxHistory({op:'document',file:path}):zxDraft
      if(seq!==zxSeq.current)return
      const scope={workspace,doc,path,session:''}
      const {rows,source}=await zxCall<{rows:ZxRow[];source?:string}>({...scope,op:'list'})
      if(seq!==zxSeq.current)return
      zxSetRows(rows)
      const selected=source??pick??(first&&prior.workspace===workspace?prior.session:rows.find(row=>row.lastUsed)?.id??rows[0]?.id??'')
      zxSelect(selected)
      scope.session=selected
      if(selected){
        const row=rows.find(item=>item.id===selected)
        if(!row)throw Error('这条会话已不可用，请重新选择。')
        scope.workspace=row.workspace
        await zxRead(scope,seq)
        if(seq!==zxSeq.current)return
      }
      zxSetSpace({workspace:scope.workspace})
      zxBound.current=scope
    }catch(e){if(seq===zxSeq.current)zxError(e)}
    finally{if(seq===zxSeq.current)zxLoadingChange(false)}
  }
  useEffect(()=>{
    if(!zxUnified||zxDeferred)return
    const refresh=(e:MessageEvent)=>{
      if(e.origin!==zxHost||e.source!==parent||e.data?.type!=='zx-word:refresh')return
      zxEnd('',true)
      void zxLoad()
    }
    const saved=(e:Event)=>{
      const path=(e as CustomEvent<string>).detail
      if(!path)return
      const name=path.split(/[\\/]/).pop()
      for(const [session,edit] of zxEdits.current){
        if(edit.path&&edit.path!==path)continue
        zxEdits.current.delete(session)
        zxSaving.current=zxSaving.current.then(async()=>{
          await zxCall({...edit,op:'saved',name})
        }).catch(()=>zxReport('文档已保存，会话回执未同步。'))
      }
    }
    window.addEventListener('zx-word:saved',saved)
    window.addEventListener('message',refresh)
    void zxLoad()
    return ()=>{
      zxSeq.current++
      zxEnd('',true)
      window.removeEventListener('message',refresh)
      window.removeEventListener('zx-word:saved',saved)
    }
  },[filePath,zxDeferred])
  useEffect(()=>{
    if(!zxUnified)return
    const resume=(event:CustomEvent)=>{
      const bound=zxBound.current
      if(!bound||zxLoadingList)return
      event.preventDefault()
      const {doc,session,resolve,reject}=event.detail
      if(bound.doc!==doc)return reject(Error('文档已变化，请重新打开原文件。'))
      if(bound.session===session)return resolve(true)
      if(busy||input.trim()||attachmentsRef.current.length)return reject(Error('请先处理当前会话的输入或附件。'))
      if(!zxRows.some(row=>row.id===session))return reject(Error('这条会话已不可用，请重新搜索。'))
      void zxLoad(session).then(()=>{
        if(zxBound.current?.doc===doc&&zxBound.current.session===session)resolve(true)
        else reject(Error('会话未能恢复，请重新搜索。'))
      },reject)
    }
    window.addEventListener('zx-resume-chat',resume)
    return ()=>window.removeEventListener('zx-resume-chat',resume)
  })
  const zxHistoryChoice=(id:string)=>{
    if(id===zxId){
      zxShowHistory(false)
      zxTrigger.current?.focus()
    }else void zxLoad(id)
  }
  const zxHistoryButton=()=> <button type="button" className="ai-header-btn" ref={zxTrigger}
    aria-label="历史会话" data-tip="历史会话" aria-expanded={zxOpen} aria-haspopup="dialog"
    disabled={busy||zxLoadingList||!zxSpace?.workspace} onClick={()=>zxShowHistory(open=>!open)}>
    <IconClock size={17}/>
  </button>
  const zxControls=()=> <>
    {zxOpen&&<div ref={zxMenu} role="dialog" aria-label="本文历史" tabIndex={-1} className="zx-word-history">
      <strong>本文历史</strong>
      <div className="zx-word-list">
        {!zxRows.length&&<p>暂无会话</p>}
        {zxRows.map(row=><button type="button" key={row.id} data-session={row.id} title={row.title}
          aria-current={row.id===zxId} onClick={()=>zxHistoryChoice(row.id)}>
          <span>{row.title}</span>
          {row.updated!=null&&<time>{new Date(row.updated).toLocaleDateString()}</time>}
          <span className="zx-check" aria-hidden="true">{row.id===zxId?'✓':''}</span>
        </button>)}
      </div>
    </div>}
    <div className="zx-word-sessions" aria-label="本文会话">
    {zxLoadingList&&location.protocol==='https:'&&<small role="status">正在连接本文会话，可先编辑文档。连接后再发送。</small>}
    {zxEarlier>0&&<button type="button" disabled={busy||zxLoadingList} onClick={()=>void zxOlder()}>查看更早消息</button>}
    {zxIssue&&<small role="alert">{zxIssue} <button disabled={busy} onClick={()=>void zxLoad()}>重新加载</button></small>}
    </div>
  </>
