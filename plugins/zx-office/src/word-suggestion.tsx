import {GenerationWait} from './generation-wait.tsx'
import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Editor} from '@tiptap/core'
import type {Transaction} from '@tiptap/pm/state'
import {askOffice} from './skill-request.ts'
import {evidenceRequest,evidenceScope,resolveFinding,type Finding,type Material} from './word-evidence.ts'
import {actions,shortcuts,languageRequest,resolveLanguage,type Action} from './word-language.ts'
import './word-assist.css'

type Options={
  editor:Editor;enabled:boolean;ready:boolean;only:boolean;busy:boolean;tracking:boolean
  policy:string;names:string[];load:()=>Promise<Material[]>
  commit:(from:number,to:number,value:string,turn:string)=>boolean
}
type Job={
  action:Action;start:number;end:number;original:string;style:string;uniform:boolean;preview?:React.CSSProperties
  abort:AbortController;materials:Material[];rules:string[];result?:Finding;retry?:boolean
}

function capture(editor:Editor,from:number,to:number){
  const doc=editor.state.doc
  if(from<0||from>=to||to>doc.content.size||to-from>500)return
  const a=doc.resolve(from),b=doc.resolve(to)
  if(!a.sameParent(b)||a.depth!==1||!a.parent.isTextblock||a.parent.attrs.blockRevision)return
  const runs=doc.slice(from,to).content
  if(!runs.childCount)return
  for(let i=0;i<runs.childCount;i++){
    const node=runs.child(i)
    if(!node.isText||node.marks.some(m=>m.type.name!=='docTextStyle'))return
  }
  const original=doc.textBetween(from,to)
  if(!original.trim())return
  const uniform=runs.childCount===1
  const {node}=editor.view.domAtPos(from,1)
  const element=node.nodeType===Node.TEXT_NODE?node.parentElement:node as Element
  const rendered=uniform&&element?getComputedStyle(element):undefined
  const preview=rendered?{fontFamily:rendered.fontFamily,fontSize:rendered.fontSize,
    fontWeight:rendered.fontWeight,fontStyle:rendered.fontStyle,letterSpacing:rendered.letterSpacing}:undefined
  return {start:from,end:to,original,uniform,preview,
    style:JSON.stringify([a.parent.type.name,a.parent.attrs.styleId,a.parent.attrs.numId,runs.toJSON()])}
}

// This path never enters the chat loop, file tools or session history.
async function suggest(job:Job){
  const {action,original,materials,rules,abort:{signal}}=job
  const {selected,limited}=evidenceScope(materials)
  const {system,user}=action==='核对依据'?evidenceRequest(original,selected,rules):languageRequest(action,original,rules)
  const api=window.desktop
  const settings=await api.getAiSettings()
  signal.throwIfAborted()
  const requestId=crypto.randomUUID()
  let interruption=''
  const raw=await new Promise<string|null>(resolve=>{
    let value=''
    const finish=()=>{
      off()
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
    }
    const stop=(reason:string)=>{
      interruption=reason
      finish()
      void api.aiStreamCancel(requestId).catch(()=>{})
      resolve(null)
    }
    const cancel=()=>stop('请求已取消。')
    const timer=setTimeout(()=>stop('等待超过 90 秒。'),90000)
    const off=api.onAiStream(chunk=>{
      if(chunk.requestId!==requestId)return
      if(chunk.type==='delta'){
        value+=chunk.text
        if(value.length>4096)stop('回复超过 4096 字符。')
      }else if(chunk.type==='done'&&chunk.stopReason==='stop'){
        finish()
        resolve(value)
      }else if(chunk.type==='error'){
        const detail=chunk.error||''
        stop(/拒绝|401|403/.test(detail)?'模型访问被拒绝。':/超时/.test(detail)?'模型服务超时。':
          /受限|429/.test(detail)?'模型请求受限。':'未收到完整回复。')
      }else if(chunk.type!=='reasoning'&&chunk.type!=='ping'){
        stop(chunk.type==='done'&&chunk.stopReason==='max_tokens'?'回复达到输出上限。':'未收到完整回复。')
      }
    })
    signal.addEventListener('abort',cancel,{once:true})
    void api.aiStream({requestId,settings,system,messages:[{role:'user',text:user}],tools:[]}).catch(()=>stop('模型连接中断。'))
  })
  signal.throwIfAborted()
  if(action!=='核对依据'){
    if(raw===null)throw Error('生成中断')
    return resolveLanguage(raw,original,action)
  }
  const result=resolveFinding(raw,selected,original,interruption)
  if(limited)result.reason='仅核对长材料中的关键片段。'+result.reason
  return result
}

function nearbyText(text:string,before:boolean){
  if(text.length<=64)return text
  const chars=Array.from(text)
  return before?'（前文节选）'+chars.slice(-40).join(''):chars.slice(0,40).join('')+'（后文节选）'
}

function mark(editor:Editor,j:Job){
  const a=editor.view.domAtPos(j.start),b=editor.view.domAtPos(j.end)
  const range=document.createRange()
  range.setStart(a.node,a.offset)
  range.setEnd(b.node,b.offset)
  CSS.highlights.set('zx-evidence',new Highlight(range))
}

export function useWordSuggestion({editor,enabled,ready,only,busy,tracking,policy,names,load,commit}:Options){
  const [job,show]=useState<Job>()
  const [notice,tell]=useState('')
  const active=useRef<Job>()
  const applying=useRef(false)
  const card=useRef<HTMLElement>(null)
  function clear(message=''){
    active.current?.abort.abort()
    active.current=undefined
    CSS.highlights.delete('zx-evidence')
    show(undefined)
    tell(message)
  }
  function close(){
    clear()
    editor.view.focus()
  }
  function current(j:Job){
    return active.current===j&&!editor.isDestroyed&&!editor.view.composing&&
      capture(editor,j.start,j.end)?.style===j.style
  }
  useEffect(()=>{
    if(active.current)clear('文档或核对设置已变化，请重新选择。')
  },[policy,only,busy,tracking])
  useEffect(()=>{
    if(!enabled)return
    const invalidate=()=>clear()
    const moved=({transaction:tr}:{transaction:Transaction})=>{
      const j=active.current
      if(!j||!tr.docChanged)return
      let touched=false
      for(const map of tr.mapping.maps){
        map.forEach((from,to)=>{if(from<j.end&&to>j.start)touched=true})
        j.start=map.map(j.start,1)
        j.end=map.map(j.end,-1)
      }
      if(touched||capture(editor,j.start,j.end)?.style!==j.style)clear('原句已变化，请重新选中核对。')
      else mark(editor,j)
    }
    editor.on('transaction',moved)
    window.addEventListener('zx-office-skills-changed',invalidate)
    return ()=>{
      editor.off('transaction',moved)
      window.removeEventListener('zx-office-skills-changed',invalidate)
      active.current?.abort.abort()
      active.current=undefined
      CSS.highlights.delete('zx-evidence')
    }
  },[editor,enabled])

  const readRules=()=>Promise.all((only?[]:names).map(name=>askOffice<string>({name})))
  async function verifyInputs(j:Job){
    if(j.materials.length){
      const live=await load()
      if(live.length!==j.materials.length||live.some((m,i)=>m.digest!==j.materials[i].digest))throw Error()
    }
    if(JSON.stringify(await readRules())!==JSON.stringify(j.rules))throw Error()
  }
  async function start(action:Action,again?:Job){
    if(busy||applying.current||editor.view.composing)return
    if(!ready)return tell('正在连接本文会话或载入材料，可先编辑正文，就绪后再试。')
    if(action==='核对依据'&&only)return clear('核对需要读取材料，请先切换到「参考上下文」。')
    if(again&&!current(again))return clear('原句已变化，请重新选中核对。')
    const {from,to}=editor.state.selection
    const target=capture(editor,again?.start??from,again?.end??to)
    clear()
    if(!target)return tell('请选择同段内不超过 500 字、无修订或批注的普通文字。')
    const j:Job={...target,action,abort:new AbortController(),materials:[],rules:[]}
    active.current=j
    mark(editor,j)
    show(j)
    try{
      if(action==='核对依据'){
        j.materials=await load()
        if(active.current!==j)return
        if(!j.materials.length)return clear('请通过输入框添加上会报告或会议记录。')
      }
      j.rules=await readRules()
      if(active.current!==j)return
      const result=await suggest(j)
      if(active.current!==j)return
      if(result.quotes.length)await verifyInputs(j)
      if(active.current===j){
        j.result=result
        j.retry=!result.replacement&&/中断|未核实|未收到|未能|有变化/.test(result.reason)
        show({...j})
      }
    }catch(err){
      if(active.current!==j)return
      j.retry=true
      j.result={reason:err instanceof Error&&err.message.startsWith('关键片段')?err.message:action+'失败，请检查材料、技能和模型后重试。',quotes:[]}
      show({...j})
    }
  }

  async function apply(){
    const j=active.current
    const value=j?.result?.replacement
    if(!j||!value||!j.uniform||applying.current)return
    applying.current=true
    try{
      await verifyInputs(j)
      if(active.current!==j)return
      if(!current(j)||!editor.isEditable||!window.zxEvidenceReady?.()||busy)throw Error()
      clear()
      if(!commit(j.start,j.end,value,crypto.randomUUID()))tell('写入被阻止，请核对文档状态。')
      editor.view.focus()
    }catch{if(active.current===j||!active.current)clear('正文、权限或材料已变化，请重新选择。')}
    finally{applying.current=false}
  }

  useEffect(()=>{
    if(!enabled)return
    const request=(e:Event)=>{
      const action=(e as CustomEvent<Action>).detail
      if(actions.includes(action))void start(action)
    }
    const key=(e:KeyboardEvent)=>{
      if(e.isComposing||editor.view.composing)return
      if(e.key==='Escape'&&(active.current||notice)){
        e.preventDefault()
        e.stopPropagation()
        close()
        return
      }
      if(e.key==='F6'&&card.current){
        e.preventDefault()
        card.current.focus()
        return
      }
      if(!e.altKey||!e.ctrlKey||e.repeat||!editor.view.hasFocus())return
      const action=actions[shortcuts.findIndex(key=>e.code==='Key'+key)]
      if(action){
        e.preventDefault()
        e.stopImmediatePropagation()
        void start(action)
      }
    }
    window.addEventListener('zx-word-suggest',request)
    window.addEventListener('keydown',key,true)
    return ()=>{
      window.removeEventListener('zx-word-suggest',request)
      window.removeEventListener('keydown',key,true)
    }
  })
  const view=enabled&&(job||notice)&&createPortal(
    <aside className="zx-evidence" aria-label={job?.action??'写作提示'} tabIndex={-1} ref={card}
      onMouseDown={e=>e.preventDefault()}>
      {notice==='正在读取材料'?<GenerationWait detail={notice}/>:job&&!job.result&&!notice?<GenerationWait detail={'正在'+job.action}/>:
        <strong role="status">{notice||job?.result?.reason}</strong>}
      {job&&<p>原句　<span style={job.preview}>{job.original}</span></p>}
      {job?.result?.quotes.map(q=>{
        const m=job.materials.find(i=>i.pieces.includes(q))!
        const index=m.pieces.indexOf(q)
        return <details key={q.id}><summary>{m.name}{job.materials.some(n=>n!==m&&n.name===m.name)?' · '+m.digest.slice(0,6):''} · {q.location}</summary>
          {m.pieces.slice(Math.max(0,index-1),index+2).map(p=><p key={p.id}>{p===q?<mark>{p.text}</mark>:nearbyText(p.text,p===m.pieces[index-1])}</p>)}
        </details>
      })}
      {job?.result?.replacement&&<>
        <p><b>建议　</b><span style={job.preview}>{job.result.replacement}</span></p>
        {!job.uniform?<p>选区包含多种格式，仅供对照。</p>:<p>采用后将保留修订，供审阅。</p>}
      </>}
      <footer>
        {job?.retry&&<button onClick={()=>void start(job.action,active.current)}>重试</button>}
        <button onClick={close}>{job?(job.result?'忽略':'停止'):'关闭'}</button>
        {job?.uniform&&job.result?.replacement&&<button className="zx-adopt" onClick={apply}>采用</button>}
      </footer>
    </aside>,document.body)
  return {view,clear,tell}
}
