  // Injected inside Slides App so file switches run the original applyOpen reset.
  const zxRunning = useRef(() => false) as {current:()=>boolean; label?:()=>string; chat?:()=>unknown}
  const zxChanging = useRef(false)
  const zxPaths = useRef(new Map<string,string>())
  const zxAction = useRef<(op:string,key?:string,id?:string)=>Promise<unknown>>(async()=>false)
  zxAction.current = async (op,key,id) => {
    if(op==='chat-id')return zxRunning.chat?.()??null
    if(op==='show-chat'){setShowAi(true);return true}
    if (op === 'list') {
      const recent = await window.slidesApi.getRecentFiles()
      zxPaths.current.clear()
      return recent.filter(file=>/\.pptx$/i.test(file)).map(file=>{
        const id=crypto.randomUUID()
        zxPaths.current.set(id,file)
        const name=baseName(file)
        return {key:id,name,folder:file.slice(0,-name.length)}
      })
    }
    if (zxChanging.current || path===null) throw Error('请等待演示文稿就绪。')
    if (zxRunning.current()) throw Error('请等待智询完成，或先停止生成。')
    if(op==='compose' && typeof key==='string' && key.trim() && key.length<=16000){
      setShowAi(true)
      setAiPreset({text:key,nonce:Date.now(),autoRun:false})
      return true
    }
    if (masterItems || slideShow) throw Error('请先退出母版或放映。')
    zxChanging.current=true
    try {
      if(op==='save-as'||(op==='save'&&!path)) return await fileActions.saveAsWithName(()=>ctxRef.current,null)
      if(op==='save')return await save()
      if(editingActiveRef.current)throw Error('请先结束当前文字编辑。')
      if(notesDraftRef.current)await flushNotes()
      if(dirty||notesDraftRef.current||await window.slidesApi.isDirty()){
        const answer=await askSwitch(id,path?baseName(path):'未命名演示文稿',!!path)
        if(zxRunning.current()||ctxRef.current.path!==path)return 'cancelled'
        if(answer==='save'||answer==='copy'){
          const saved=answer==='copy'?await fileActions.saveAsWithName(()=>ctxRef.current,null):await save()
          if(!saved||notesDraftRef.current||await window.slidesApi.isDirty())return 'cancelled'
        }else if(answer!=='discard')return 'cancelled'
      }
      if(op==='new')return !!await newBlank()
      if(op!=='catalog-open'&&op!=='recent'&&op!=='open')throw Error('未知演示文稿操作。')
      const file=op==='catalog-open'?await window.slidesApi.zxResolve(key):key&&zxPaths.current.get(key)
      if(op==='recent'&&!file)throw Error('请重新选择演示文稿。')
      const result=op!=='open' ? await window.slidesApi.openPptxPath(file!,FIT_WIDTH) : await window.slidesApi.openPptx(FIT_WIDTH)
      if (!result) return 'cancelled'
      applyOpen(result)
      return true
    } finally { zxChanging.current=false }
  }
  const zxStatus=useRef<()=>object>(()=>({}))
  zxStatus.current=()=>({
    path:path||'',name:path?baseName(path):'未命名演示文稿',dirty:dirty||!!notesDraftRef.current,
    writing:zxRunning.current(),progress:zxRunning.current()?zxRunning.label?.():undefined,ready:path!==null,hasFile:path!==null,
    scope:slides.length ? (current+1)+' / '+slides.length : '',
  })
  useEffect(()=>{
    const origin=new URL(location.href).searchParams.get('zxHost')
    if(!origin||parent===window||!(origin==='dsh-app://app'||origin===document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')?.content||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)))return
    let previous=''
    let disposed=false
    const handled=new Set<string>()
    const send=(payload:object)=>{if(!disposed)parent.postMessage({type:'zx-office',...payload},origin)}
    const publish=()=>{
      const state=zxStatus.current()
      const next=JSON.stringify(state)
      if(next!==previous){previous=next;send({state})}
    }
    const receive=async(e:MessageEvent)=>{
      if(e.origin!==origin||e.source!==parent||e.data?.type!=='zx-office:request')return
      const {id,op,key}=e.data
      if(typeof id!=='string'||handled.has(id))return
      handled.add(id)
      if(handled.size>256)handled.delete(handled.values().next().value!)
      try{send({id,value:await zxAction.current(op,key,id)})}
      catch(error){send({id,error:error instanceof Error?error.message:'演示文稿操作失败'})}
      publish()
    }
    window.addEventListener('message',receive)
    const interval=setInterval(publish,180)
    return ()=>{disposed=true;clearInterval(interval);window.removeEventListener('message',receive)}
  },[])
