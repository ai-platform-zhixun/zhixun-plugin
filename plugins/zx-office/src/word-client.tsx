/** Session routing for the trusted parent of the Word frame. */
import { useEffect, useState, useRef } from 'react'
import type {Kind} from './home'
import type { OfficeView } from './client'
import {connectHistory,type HistoryService} from './history-client'

type Store<T>={list:{getSnapshot():T;subscribe(fn:()=>void):()=>void}}
type Workspace={workspaceId:string;title:string;sessionIds:string[]}
export type WordClient = {
  get(service:'uiWorkspace'):HistoryService|undefined
  get(service:'workspaces'):Store<{items:Workspace[];archivedSessionIds:string[]}>
}
type Coordinates={workspace:string;session:string;seq:number;index:number}
type Action={actionUrl:string;pending:boolean;available:boolean}

export async function officeRequest<T>(input:object,signal?:AbortSignal){
  const timeout=AbortSignal.timeout(35000)
  const result=await fetch('api/zx-office',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({...input,origin:location.origin}),signal:signal?AbortSignal.any([timeout,signal]):timeout})
  const body=await result.json()
  if(!result.ok)throw Error(body.error||'无法连接智询会话。')
  return body.value as T
}

/** The host owns session routing. A delivery retains its original session. */
export function wordClient(ctx:WordClient,views:Record<Kind,OfficeView>,show:(kind:Kind)=>void,working:()=>boolean=()=>false){
  const send=officeRequest
  const view=views.docs
  const groups=ctx.get('workspaces').list
  let source:(Coordinates&{path:string})|undefined
  let primary=''
  let opening=false
  const service=ctx.get('uiWorkspace')
  const history=service?.registerWorkbenchHistory?connectHistory(service,views,send,show,()=>opening||working(),v=>{opening=v}):undefined
  let generation=0
  let permitted=new Map<string,string>()
  const off=groups.subscribe(()=>{
    void history?.refresh()
    const pending=source
    const {items,archivedSessionIds}=groups.getSnapshot()
    // A newly registered workspace may not have reached the client snapshot yet.
    // The host checks live membership on every operation.
    if([...permitted.keys()].some(id=>archivedSessionIds?.includes(id))||
       pending&&!items.some(row=>row.workspaceId===pending.workspace&&row.sessionIds.includes(pending.session))){
      generation++
      source=undefined
      permitted.clear()
      view.notifyWord()
    }
  })
  view.word=async input=>{
    const {op,session,doc,path}=input
    if(op==='workspace'){
      const ticket=++generation
      const workspace=await send<string>({op:'documentWorkspace'})
      if(ticket!==generation)throw Error('当前文档已切换。')
      primary=workspace
      return {workspace}
    }
    if(op==='list'){
      const ticket=generation
      const origin=source?.path===path?source:undefined
      if(origin)await send({...origin,doc,op:'source'})
      const rows=await send<{id:string;workspace:string}[]>({op:'documentSessions',doc})
      if(ticket!==generation)throw Error('当前文档已切换。')
      permitted=new Map(rows.map(row=>[row.id,row.workspace]))
      if(source===origin)source=undefined
      return {rows,source:origin?.session}
    }
    if(!['check','finish','cancel','start','page','bind','progress','saved','officeModels'].includes(String(op)))throw Error('无效的会话请求。')
    if(op==='start'||op==='page'||op==='officeModels'){
      const expected=typeof session==='string'&&session?permitted.get(session):primary
      if(!expected||expected!==input.workspace)throw Error('会话已变化，请重新选择。')
    }
    if(op==='start'){
      const result=await send<{session:string;run:string}>(input)
      permitted.set(result.session,String(input.workspace))
      if(!session)history?.created(result.session)
      return result
    }
    return send(input)
  }
  function Reply({getReplyText}:{getReplyText?:()=>string}){
    const dialog=useRef<HTMLDialogElement>(null)
    const [value,edit]=useState('')
    const [busy,wait]=useState(false)
    const [error,report]=useState('')
    if(!getReplyText)return null
    async function submit(kind:Kind){
      if(opening||!value.trim())return
      opening=true
      wait(true)
      report('')
      try{
        const target=views[kind]
        await target.ensure()
        if(kind==='docs'){
          await target.request('draft',{text:value})
          target.notifyWord()
        }else{
          if(value.length>15000)throw Error('请将选段缩短至一万五千字以内。')
          if(!await target.request('new'))throw Error('未能新建文件。')
          if(kind==='sheets'){
            target.hasSession=true
            show(kind)
          }
          await target.ensure()
          const task=kind==='slides'?'根据以下资料制作一份演示文稿。':'请将以下资料整理为可核对的表格。'
          if(!await target.request('compose',{key:task+'\n'+value}))throw Error('助手尚未就绪。')
        }
        target.hasSession=true
        dialog.current?.close()
        show(kind)
      }catch(err){report(err instanceof Error?err.message:'转入失败。')}
      finally{opening=false;wait(false)}
    }
    return <><button className="zx-word-open zx-reply-open" title="转入文档工作台" aria-label="转入文档工作台" onMouseDown={e=>e.preventDefault()}
      onClick={()=>{
        const text=getReplyText!()
        const selected=window.getSelection()?.toString().trim()
        edit(selected&&text.includes(selected)?selected:text)
        report('')
        dialog.current?.showModal()
      }}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M10 2H4v16h12v-6M8 12l1-4 6-6 3 3-6 6z"/></svg>
    </button>
    <dialog className="zx-reply-dialog" aria-label="转入文档工作台" ref={dialog} onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>edit('')}>
      <strong>转入文档工作台</strong><p>核对正文或选段。Word 会创建草稿，表格和演示将内容带入新文件的助手。</p>
      <textarea aria-label="待转入正文" value={value} onChange={e=>edit(e.target.value)}/>
      {error&&<p role="alert">{error}</p>}
      <div><button disabled={busy} onClick={()=>dialog.current?.close()}>取消</button>
        <button disabled={busy||!value.trim()} onClick={()=>submit('sheets')}>表格</button>
        <button disabled={busy||!value.trim()} onClick={()=>submit('slides')}>演示</button>
        <button disabled={busy||!value.trim()} onClick={()=>submit('docs')}>创建 Word 草稿</button>
      </div>
    </dialog></>
  }
  function Action({actionUrl,pending,available}:Action){
    const query=new URL(actionUrl,location.href).searchParams
    const session=query.get('sessionId')??''
    const group=groups.getSnapshot().items.find(row=>row.sessionIds.includes(session))
    const workspace=group?.workspaceId
    const [label,setLabel]=useState('')
    const [error,report]=useState('')
    const [busy,wait]=useState(false)
    const [choose,showVersions]=useState(false)
    const point={session,workspace:workspace??'',seq:Number(query.get('seq')),index:Number(query.get('index'))}
    useEffect(()=>{
      let live=true
      setLabel('')
      showVersions(false)
      if(workspace)void send<{name:string}|null>({op:'inspect',...point}).then(value=>{
        if(!live||!value)return
        const ext=value.name?.split('.').pop()?.toLowerCase()
        setLabel(ext==='xlsx'?'用 Excel 打开':ext==='pptx'?'用 PPT 打开':ext==='md'||ext==='markdown'?'转为 Word 草稿':'用 Word 打开')
      }).catch(()=>{})
      return ()=>{live=false}
    },[actionUrl,workspace])
    if(!label||!workspace)return null
    async function open(version?:'original'|'delivery'){
      if(opening)return
      opening=true
      wait(true)
      report('')
      try{
        const file=await send<{path:string;changed:boolean;text?:string;kind?:'sheets'|'slides';key?:string}>({op:version??'delivery',...point})
        if(!file)throw Error('来源文件不可用。')
        if(!version&&file.changed){showVersions(true);return}
        showVersions(false)
        const target=views[file.kind??'docs']
        await target.ensure()
        if(!groups.getSnapshot().items.some(row=>row.workspaceId===workspace&&row.sessionIds.includes(session)))throw Error('来源会话不可用。')
        if(file.kind&&file.key){
          const ok=await target.request(file.kind==='sheets'?'recent':'catalog-open',{key:file.key})
          if(!ok)throw Error('打开工作副本失败。')
          target.hasSession=true
          show(file.kind)
          return
        }
        if(file.text){
          await view.request('draft',{text:file.text})
          view.hasSession=true
          view.notifyWord()
          show('docs')
          return
        }
        if(view.state.dirty&&file.path!==view.state.path)throw Error('请先保存当前文档。')
        if(view.state.writing)throw Error('请先停止生成。')
        if(!groups.getSnapshot().items.some(row=>row.workspaceId===point.workspace&&row.sessionIds.includes(session)))throw Error('来源会话不可用。')
        generation++
        source={...point,path:file.path}
        if(await view.request('delivery',{path:file.path})==='cancelled'){source=undefined;return}
        view.hasSession=true
        view.notifyWord()
        show('docs')
      }catch(err){source=undefined;showVersions(false);report(err instanceof Error?err.message:'无法打开工作副本。')}
      finally{opening=false;wait(false)}
    }
    if(choose)return <><button className="zx-word-open" disabled={busy} onClick={()=>void open('delivery')}>继续工作副本</button>
      <button className="zx-word-open" disabled={busy} onClick={()=>void open('original')}>打开交付版</button></>
    return <><button className="zx-word-open" title={label==='用 Word 打开'?'在 Word 中编辑工作副本':label} disabled={!available||pending||busy} onClick={()=>void open()}>
      {busy?'打开中':label}</button>{error&&<span role="alert">{error}</span>}</>
  }
  return {Action,Reply,close(){history?.close();off();delete view.word}}
}
