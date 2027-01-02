import {GenerationWait} from './generation-wait.tsx'
import {useEffect,useRef,useState} from 'react'
import type {OfficeView} from './client'

type Book={key:string;name:string;folder:string;recovery:boolean}
function BookList({items,close,pick,slides}:{slides:boolean;items:Book[];close():void;pick(key:string):void}){
  const label=slides?'演示文稿':'工作簿'
  const modal=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=modal.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog className="zx-books" ref={modal} aria-label={'最近'+label} onCancel={close}>
    <div className="zx-books-title">
      <strong>最近{label}</strong><div className="zx-gap"/>
      <button aria-label={'关闭最近'+label} onClick={close}>✕</button>
    </div>
    <div className="zx-docs">
      {items.length===0&&<p className="zx-empty">打开或保存过的 {slides?'PPT 演示文稿':'Excel 工作簿'}会显示在这里。</p>}
      {items.map(item=><div key={item.key}>
        <button className="zx-file" title={item.folder} onClick={()=>pick(item.key)}>
          <i className="zx-grid-icon" aria-hidden="true">{slides?'P':'X'}</i>
          <span><b>{item.name}</b><small>{item.recovery?'可恢复的未命名工作簿':item.folder}</small></span>
        </button>
      </div>)}
    </div>
  </dialog>
}

type External={copy?:{name:string};changed?:boolean;stamp:string;key?:string;missing?:boolean;path:string}
export function FilePanel({view,monitor,home,issue,files}:{files?:{run(op:string):Promise<boolean>;preview():void;opening:boolean;area:boolean};view:OfficeView;monitor:OfficeView;home():void;issue?:string}){
  const slides=view.kind==='slides'
  const docs=view.kind==='docs'
  const product=docs?'Word':slides?'PPT':'Excel'
  const commands=useRef<HTMLDivElement>(null)
  const label=docs?'文档':slides?'演示文稿':'工作簿'
  const host=useRef<HTMLDivElement>(null)
  const [,render]=useState(0)
  const [operation,setOperation]=useState('')
  const busy=!!operation
  const [notice,setNotice]=useState('')
  useEffect(()=>{if(issue)setNotice(issue)},[issue])
  const [books,setBooks]=useState<Book[]>()
  const [recoverable,setRecoverable]=useState(false)
  const started=useRef('')
  const {dirty,writing,ready,hasFile,scope,sheet,name}=view.state
  const disabled=!ready||!!view.problem||busy||writing
  const [external,changed]=useState<External>()
  const [retained,keep]=useState('')
  const path=view.state.path
  const savingRemote=!!files&&busy
  useEffect(()=>{
    if(savingRemote)return
    changed(undefined)
    keep('')
    if(!ready||!path)return
    let stopped=false,timer=0
    async function inspect(){
      try{
        const state=view.browser&&view.file?await view.browser.inspect(view.file):await monitor.request<External|null>('disk',{path})
        if(!stopped){
          changed(state?{...state,path:path!}:undefined)
          if(!state)keep('')
        }
      }catch{ /* The native save guard still checks the file if the bridge is busy. */ }
      finally{if(!stopped)timer=window.setTimeout(inspect,3000)}
    }
    void inspect()
    return ()=>{stopped=true;clearTimeout(timer)}
  },[path,ready,monitor,view,savingRemote])
  async function loadDisk(change:External){
    if(disabled||!change.key||view.state.path!==change.path)return
    setOperation('正在载入文件')
    setNotice('')
    try{
      if(files){
        if(await files.run('reload')){changed(undefined);keep('');setNotice('已载入服务器上的新版本。')}
        return
      }
      if(view.state.dirty){
        const saved=await view.request<boolean>(docs?'save':'save-as',{as:true})
        if(!saved){setNotice('未另存副本，已保留当前编辑。');return}
      }
      const ok=await view.request<boolean|string>(view.kind==='sheets'?'recent':'catalog-open',{key:change.key,reload:true})
      if(ok===true){changed(undefined);keep('');setNotice('已载入磁盘版本。')}
      else if(!ok)setNotice('无法读取磁盘版本，请检查文件。')
    }catch(e){setNotice(e instanceof Error?e.message:'载入失败，请重试。')}
    finally{setOperation('')}
  }
  async function run(op:string,key?:string){
    commands.current?.hidePopover?.()
    commands.current?.removeAttribute('data-open')
    setNotice('')
    setOperation(op.startsWith('save')?'正在保存文件':'正在处理文件')
    try{
      if(files){
        const ok=await files.run(op)
        if(op==='save-copy'&&ok)setNotice('已另存为「'+view.state.name+'」。')
        if(op==='save')setNotice(ok?'已保存':'未保存，请核对编辑器提示。')
        return
      }
      if(op==='list'){
        setBooks(await view.request<Book[]>('list'))
        return
      }
      setBooks(undefined)
      if(docs&&op==='new'&&!await view.prepareNew())return
      const ok=docs&&op==='save-as'?await view.request<boolean>('save',{as:true}):await view.request<boolean|'cancelled'>(op,{key})
      if(ok==='cancelled')return
      if(docs){
        if(op.startsWith('save'))setNotice(ok?'已保存':'未保存，请查看编辑器提示。')
        return
      }
      if(!ok)setNotice(slides?(op.startsWith('save')?'未保存演示文稿。':'未切换演示文稿。'):op.startsWith('save')?'未保存，请查看表格底部的提示。':'未切换工作簿，请查看表格底部的提示。')
      else{
        if(op.startsWith('save'))setNotice('已保存')
        const items=await view.request<Book[]>('list')
        setRecoverable(items.some(item=>item.recovery))
      }
    }catch(error){setNotice(error instanceof Error?error.message:label+'操作失败。')}
    finally{setOperation('')}
  }
  useEffect(()=>{
    view.onHome=()=>{if(!busy)home()}
    return ()=>{view.onHome=undefined}
  },[view,busy,home])
  useEffect(()=>{
    view.active=host.current!
    view.onChange=()=>render(n=>n+1)
    const observer=new ResizeObserver(view.place)
    observer.observe(view.active)
    window.addEventListener('resize',view.place)
    document.addEventListener('transitionend',view.place)
    if(!view.url&&!view.problem)void view.start()
    view.place()
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',view.place)
      document.removeEventListener('transitionend',view.place)
      view.active=undefined
      view.onChange=undefined
      view.frame.hidden=true
    }
  },[view])
  useEffect(()=>{
    if(!ready||view.problem||started.current===view.url)return
    started.current=view.url
    if(files||slides||docs)return
    // Home owns creation and opening. The command reply can precede the
    // editor's next state event, so a missing hasFile must never create a book.
    void view.request<Book[]>('list').then(rows=>setRecoverable(rows.some(row=>row.recovery)),()=>{})
  },[ready,view.url,view.problem])
  useEffect(()=>{if(dirty)setNotice(value=>value==='已保存'?'':value)},[dirty])
  return <section className={'zx-office zx-'+(docs?'docs-editor':view.kind)} aria-label="文档工作台">
    {books&&<BookList slides={slides} items={books} close={()=>setBooks(undefined)} pick={key=>run('recent',key)}/>}
    <div className="zx-host" ref={host}>{!ready&&!view.problem&&<GenerationWait inline={false} detail={'正在打开 '+product}/>}</div>
    {external&&external.path===path&&<div role="alert" className="zx-disk-change">
      {external.copy&&<span>当前编辑已另存为「{external.copy.name}」。</span>}
      {external.copy&&!external.changed?null:retained===external.stamp?'当前编辑已保留，请另存副本。':external.missing?'原文件已移动或暂时不可读。':'文件已在其他应用中修改。'}
      <span className="zx-gap"/>
      {(!external.copy||external.changed)&&retained!==external.stamp&&<button onClick={()=>keep(external.stamp)}>保留当前编辑</button>}
      {(!external.copy||external.changed)&&<button disabled={disabled} onClick={()=>run('save-as')}>另存副本</button>}
      {external.key&&<button disabled={disabled} onClick={()=>loadDisk(external)}>{dirty?'另存后载入新版本':'载入新版本'}</button>}
    </div>}
    {view.problem?<div role="alert" style={{flexWrap:'wrap'}}>{view.problem}
      {files&&view.file&&!dirty&&!writing&&<button disabled={busy} onClick={files.preview}>只读预览</button>}
      <button onClick={()=>{setNotice('');void view.start()}}>重新连接</button></div>:
      notice&&notice!=='已保存'&&<div role="status">{notice}<button aria-label="关闭提示" onClick={()=>setNotice('')}>×</button></div>}
    <footer className="zx-status">
      {(files||view.problem)&&<button disabled={busy||files?.opening} onClick={home}>返回首页</button>}
      {ready&&!view.problem&&(busy||files?.opening)&&<GenerationWait detail={operation||'正在打开文件'}/>}
      <div className="zx-current zx-book-title">
        <button aria-label="文件操作" className="zx-filename" title={name} disabled={disabled}
          onClick={e=>{
            const rect=e.currentTarget.getBoundingClientRect()
            const pop=commands.current!
            pop.style.left=rect.left+'px'
            pop.style.bottom=(innerHeight-rect.top+4)+'px'
            if(pop.togglePopover)pop.togglePopover()
            else pop.toggleAttribute('data-open')
          }}>
          <i className={'zx-type '+view.kind} aria-hidden="true">{docs?'W':slides?'P':'X'}</i>
          <strong>{name||label}</strong><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 8 4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
        </button>
        {!dirty&&notice==='已保存'&&<span role="status" title={files?.area?'已保存到智询文件区':undefined}>已保存</span>}
        {dirty&&<span>未保存</span>}{writing&&<span data-zx-writing>{view.state.progress||(docs?'写作中':'智询处理中')}</span>}
        {scope&&<span className="zx-range" title={slides?'当前页 / 总页数':(writing?'本次发送的选区':'当前选区')+' · '+sheet+'!'+scope}>
          <bdi>{sheet}</bdi><span>{scope}</span>
        </span>}
      </div>
      <div className="zx-commands" ref={commands} popover="auto">
        <button disabled={disabled} onClick={()=>run('new')}>新建</button>
        <button disabled={disabled} onClick={()=>run('open')}>打开</button>
        {!files&&!docs&&<button disabled={disabled} onClick={()=>run('list')} aria-label={'最近'+label}>最近{label}</button>}
      </div>
      {recoverable&&<button className="zx-draft" onClick={()=>run('list')}>可恢复</button>}
      <div className="zx-gap"/>
      <fieldset disabled={disabled||(!docs&&!hasFile)}>
        <button title={files?.area?'保存到智询文件区，不修改本机原件':undefined} onClick={()=>run('save')}>保存</button>
        {files&&<button onClick={()=>run('save-copy')}>另存为</button>}
        <button title={files?.area?'有修改时先保存到智询文件区，再下载副本':undefined} onClick={()=>run('save-as')}>{files?'下载副本':'另存为'}</button>
      </fieldset>
    </footer>
  </section>
}
