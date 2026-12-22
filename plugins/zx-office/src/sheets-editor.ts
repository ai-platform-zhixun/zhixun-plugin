  // Within the pinned Sheets App. Reuse its active editor, journal and save gate.
  const zxHandlers=useRef<{
    status:()=>object
    request:(op:string,key?:string,id?:string)=>Promise<unknown>
  }|null>(null)
  function zxDirtySheet(){
    const state=lazyWorkbookRef.current
    return !!state && (journalSize(state.editJournal)>0 || redactionsPendingSave() || slicersDirtyRef.current)
  }
  function zxScopeName(scope:FrozenSelection|null|undefined){
    if(!scope)return ''
    return univerRef.current?.univerAPI.getActiveWorkbook()?.getSheetBySheetId(scope.sheetId)?.getSheetName()??''
  }
  function zxQuotedScope(scope:FrozenSelection|null){
    if(!scope)return undefined
    const label=scopeLabel(scope.a1,scope.columns??null,t)
    return {label:zxScopeName(scope)+' · '+label}
  }
  // A recovery or password prompt needs the editor in front before the
  // workbook can finish opening. Keep the native loading/save guard active.
  const zxPrompt=useRef<(()=>void)|null>(null)
  useEffect(()=>{
    if(recoveryPrompt||encryptedPasswordPrompt)zxPrompt.current?.()
  },[recoveryPrompt,encryptedPasswordPrompt])
  const zxTarget=aiRunScope===undefined?(aiScopeDismissed?null:aiScope):aiRunScope
  zxHandlers.current={
    status:()=>({
      name:workbookFile?.name??'Excel 工作台', dirty:zxDirtySheet(), writing:aiBusy,
      ready:!!univerRef.current&&!workbookOpeningRef.current,
      hasFile:!!lazyWorkbookRef.current,
      path:workbookFile&&!workbookFile.needsSaveAs?workbookFile.path:'',
      scope:zxTarget?.a1??'',sheet:zxScopeName(zxTarget),
    }),
    request:async(op,key,id)=>{
      if(op==='list')return window.desktopApi.zxList()
      if(op==='chat-id')return chatRefIdsRef.current
      if(op==='show-chat'){
        window.dispatchEvent(new Event('zx-compose'))
        return true
      }
      if(aiBusy||runStartingRef.current||agentLoopRef.current?.busy)throw Error('请等待智询完成，或先停止生成。')
      if(saveGateRef.current.busy&&(op==='save'||op==='save-as')){
        const ready=await awaitSheetSave(saveGateRef.current,()=>workbookOpeningRef.current?null:lazyWorkbookRef.current)
        if(!ready||runStartingRef.current||agentLoopRef.current?.busy)throw Error('当前工作簿或保存状态已变化，请核对后重试。')
      }
      if(workbookOpeningRef.current||saveGateRef.current.busy)throw Error('正在打开或保存工作簿，请稍后再试。')
      if(op==='compose' && typeof key==='string' && key.trim() && key.length<=16000){
        if(prompt.trim() && prompt!==key)throw Error('助手已有未发送内容，请先处理。')
        window.dispatchEvent(new Event('zx-compose'))
        setPrompt(key)
        return true
      }
      if(op==='new'||op==='recent'||op==='open'){
        if(op==='recent'&&(!key||!/^[0-9a-f]{64}$/.test(key)))throw Error('请重新选择工作簿。')

        const previous=lazyWorkbookRef.current
        const opening=handleInspectWorkbook(op==='new'?'new':op==='recent'?key:undefined,id)
        if(op!=='recent'){
          if(await opening==='cancelled')return 'cancelled'
          return previous!==lazyWorkbookRef.current
        }
        const prompt=new Promise<'prompt'>(resolve=>{zxPrompt.current=()=>resolve('prompt')})
        try{
          return await Promise.race([opening.then(result=>result==='cancelled'?'cancelled':previous!==lazyWorkbookRef.current),prompt])
        }finally{zxPrompt.current=null}
      }
      if(op==='save'||op==='save-as'){
        if(!lazyWorkbookRef.current)throw Error('请先打开工作簿。')
        const result=await handleSave(op)
        return result.ok
      }
      throw Error('未知表格操作。')
    },
  }
  useEffect(()=>{
    const origin=new URL(location.href).searchParams.get('zxHost')
    if(!origin||parent===window||!(origin==='dsh-app://app'||origin===document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')?.content||/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)))return
    let previous=''
    let disposed=false
    const handled=new Set<string>()
    const send=(payload:object)=>{if(!disposed)parent.postMessage({type:'zx-office',...payload},origin)}
    const publish=()=>{
      const state=zxHandlers.current?.status()
      const next=JSON.stringify(state)
      if(next!==previous){previous=next;send({state})}
    }
    const receive=async(e:MessageEvent)=>{
      if(e.origin!==origin||e.source!==parent||e.data?.type!=='zx-office:request')return
      const {id,op,key}=e.data
      if(typeof id!=='string'||handled.has(id))return
      handled.add(id)
      if(handled.size>256)handled.delete(handled.values().next().value!)
      try{
        const value=await zxHandlers.current!.request(op,key,id)
        publish()
        send({id,value})
      }
      catch(error){send({id,error:error instanceof Error?error.message:'表格操作失败'})}
      publish()
    }
    window.addEventListener('message',receive)
    const interval=setInterval(publish,220)
    return ()=>{disposed=true;clearInterval(interval);window.removeEventListener('message',receive)}
  },[])
