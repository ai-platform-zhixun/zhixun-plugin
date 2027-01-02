import {useEffect,useState,type ReactNode} from 'react'
import {Icon,Doc} from './home-icons'
import {duplicateNames,rowDetail} from './web/area-list'
import type {HomeProps,Recent} from './home'
import {visitLabel} from './word-templates'

const tabs=[['模板中心','grid'],['最近文件','clock'],['我的收藏','star'],['我的模板','folder']] as const
export type FileHomeProps=Omit<HomeProps,'page'>&{
  page:'sheets'|'docs'|'slides';navigation:ReactNode;flagged:(file:Recent)=>boolean;toggle:(file:Recent)=>void
}
export function useFileSearch(initial=0){
  const [tab,select]=useState(initial)
  const [query,search]=useState('')
  const [folder,choose]=useState('')
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const id=setInterval(()=>tick(Date.now()),30000)
    return ()=>clearInterval(id)
  },[])
  return {tab,select,query,search,folder,choose,now}
}

function Resume({p,now}:{p:FileHomeProps;now:number}){
  const active=p.sessions.find(s=>s.kind===p.page)
  const file=active?p.recent.find(f=>f.current):p.recent.find(f=>!f.recovery)
  if(!file&&!active)return null
  const name=active?.name||file?.name
  const status=active?.writing?active.progress||(p.page==='docs'?'正在写作':'处理中'):active?.dirty?'未保存':visitLabel(file?.visitedAt,now)||(active?'正在编辑':'最近打开')
  return <button className="wh-resume" data-kind={p.page} disabled={p.busy||p.starting||(!p.ready&&!active)} title={file?file.folder+'\\'+name:name}
    onClick={()=>active?p.enter('resume',p.page):p.enter('recent',p.page,file)}>
    <Doc kind={p.page}/><span><span><Icon id="resume" size={16}/>继续编辑<small>{file&&p.openingKey===file.key?'正在打开':status}</small></span><b>{name}</b></span>
  </button>
}

export function FileHome({p,state,quick,children,hasResults,issue,reload}:{
  p:FileHomeProps;state:ReturnType<typeof useFileSearch>;quick:ReactNode;children?:ReactNode
  hasResults:boolean;issue:string;reload:()=>void
}){
  const {tab,select,query,search,folder,choose,now}=state
  const blocked=p.busy||p.starting||!p.ready
  const sheets=p.page==='sheets'
  const slides=p.page==='slides'
  const blank=sheets?'空白工作簿':slides?'空白演示文稿':'空白文档'
  const matches=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase())
  const files=p.recent.filter(f=>(tab!==2||(!f.recovery&&p.flagged(f)))&&(!folder||f.folder===folder)&&matches(f.folder+'\\'+f.name))
  const duplicates=duplicateNames(p.recent)
  const hasResume=p.sessions.some(s=>s.kind===p.page)||p.recent.some(f=>!f.recovery)
  const recovery=sheets&&p.recent.some(f=>f.recovery)
  const label=[slides?'搜索起草示例':'搜索模板',p.area?'搜索文件区':'搜索最近文件','搜索收藏','搜索我的模板'][tab]
  return <div className={'zx-start wh-home '+(sheets?'sh-home':slides?'ph-home':'')}>
    <div className="zx-actions">{p.navigation}
      <label className="wh-search"><Icon id="search" size={16}/><input type="search" aria-label={label} placeholder={label} value={query} onChange={e=>search(e.target.value)}/></label>
      <button className="zx-create" disabled={blocked} aria-label={p.area?'上传到智询文件区':'打开本地文件'} title={p.area?'上传到智询文件区，保留本机原件':undefined} onClick={()=>p.enter('open')}><Icon id="folder"/>{p.area?'上传文件':'打开文件'}</button>
    </div>
    <div className="zx-scroll"><main>
      {issue&&<div className="zx-warning" role="alert">{issue}<button onClick={reload}>刷新</button></div>}
      <h2>常用</h2>
      <div className={'wh-quick'+(hasResume?' wh-active':'')}>
        <button disabled={blocked} onClick={()=>p.enter('new',p.page)}><span className="wh-blank"><Icon id="plus" size={22}/></span>{blank}</button>
        <Resume p={p} now={now}/>
        {quick}
      </div>
      <div className="wh-tabs" role="group" aria-label="文档导航">
        {tabs.map(([name,icon],i)=>((sheets&&i===0)||(p.page!=='docs'&&i===3))?null:<button key={name} aria-pressed={tab===i} onClick={()=>{select(i);search('');choose('')}}><Icon id={icon} size={20}/>{i===0&&slides?'起草示例':i===1&&p.area?'智询文件区':name}{i===1&&recovery&&<small className="wh-recover" aria-hidden="true">可恢复</small>}</button>)}
        {p.area&&tab===1&&<button disabled={blocked} onClick={reload}>刷新文件区</button>}
      </div>
      {children}
      {(tab===1||tab===2)&&<>
        {!!p.recent.length&&<div className="wh-files"><h2>{tab===1?(p.area?'智询文件区':'最近打开'):'收藏的文件'}</h2>
          <select value={folder} onChange={e=>choose(e.target.value)} aria-label="按文件夹筛选">
            <option value="">全部文件夹</option>{Array.from(new Set(p.recent.map(f=>f.folder))).map(path=><option key={path}>{path}</option>)}
          </select></div>}
        <div className="zx-docs" aria-busy={blocked}>{files.map(f=><div key={f.key}>
          <button className="zx-file" data-kind={p.page} disabled={blocked} title={f.folder+'\\'+f.name} onClick={()=>p.enter('recent',p.page,f)}>
            <Doc kind={p.page}/><span><b>{f.name}</b><small>{rowDetail(f,duplicates)}</small></span>
            <small>{p.openingKey===f.key?'正在打开':f.recovery?'可恢复':f.current?p.sessions.find(s=>s.kind===p.page)?.dirty?'未保存':'正在编辑':visitLabel(f.visitedAt,now)}</small>
          </button>
          {!f.recovery&&<button className="zx-star" aria-pressed={p.flagged(f)} aria-label={(p.flagged(f)?'取消收藏 ':'收藏 ')+f.name} onClick={()=>p.toggle(f)}><Icon id="star"/></button>}
        </div>)}</div>
      </>}
      {!(tab!==1&&hasResults)&&!((tab===1||tab===2)&&files.length)&&<p className="wh-empty">
        {tab===1&&!p.ready?'正在读取最近文件':query?'没有匹配的结果':tab===1?(p.area?'文件区暂无此类文档，请新建或上传。':'暂无最近文件'):tab===2?p.page==='docs'?'点击模板或文件旁的星标即可收藏':'点击文件旁的星标即可收藏':'将常用的标题和正文保存为个人模板，在本机重复使用。'}
      </p>}
    </main></div>
  </div>
}

export function WorkbookHome(p:FileHomeProps){
  const state=useFileSearch(1)
  return <FileHome p={p} state={state} quick={null} hasResults={false} issue={p.error} reload={p.reload}/>
}
