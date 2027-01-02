import {GenerationWait} from './generation-wait.tsx'
import {Icon,Doc} from './home-icons'
import {fileIdentity,duplicateNames,rowDetail} from './web/area-list'
import brandIcon from './assets/brand.png'
export {Icon} from './home-icons'
import { useEffect, useRef, useState } from 'react'
import {WordHome} from './word-home'
import type {WordTemplate} from './word-templates'
import {WorkbookHome} from './file-home'
import {PresentationHome} from './presentation-home'
import {Stationery} from './home-art'
import {kinds,pages,titles,type Page} from './home-tasks.ts'

export const labels={docs:'Word 文档',sheets:'Excel 工作簿',slides:'PPT 演示文稿'} as const
export type Kind=keyof typeof labels
export type Recent={key:string;kind:Kind;name:string;folder:string;recovery:boolean;current?:boolean;visitedAt?:number;areaId?:string;version?:number}
export function pathId(file:Recent|string|undefined){
  const path=typeof file==='string'?file:file?file.folder.replace(/[\\/]+$/,'')+'\\'+file.name:''
  return path.replaceAll('/','\\').toLowerCase()
}
type Session={kind:Kind;name:string;dirty:boolean;writing?:boolean;path?:string;progress?:string}
export type HomeProps={
  area?:boolean
  quarterly?:(signal:AbortSignal)=>Promise<string[]|null>
  recent:Recent[]; openingKey?:string; ready:boolean; starting:boolean; busy:boolean; error:string; sessions:Session[]
  enter:(action:'new'|'open'|'resume'|'recent',kind?:Kind,file?:Recent,prompt?:string,template?:WordTemplate)=>void
  page:Page;nav:(page:Page)=>void
  reload():void; back():void
}
const starKey='zx-office.stars.v1'
function identity(f:Recent){return (f.folder+'/'+f.name).toLowerCase()}
function loadStars():string[]{
  try{const a=JSON.parse(localStorage.getItem(starKey)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[]}catch{return []}
}
function OfficeShortcuts({nav,busy}:Pick<HomeProps,'nav'|'busy'>){
  return <section aria-label="选择办公工作台" className="zx-cards">
    {kinds.map((kind,i)=><button key={kind} disabled={busy} className={'zx-card-'+kind} onClick={()=>nav(kind)}>
      <span>{titles[kind]}<Icon id="next" size={16}/></span><small>{['起草与审阅文档','处理与分析数据','制作汇报演示'][i]}</small><Stationery k={i}/>
    </button>)}
  </section>
}
export function Home(p:HomeProps){
  const page=p.page
  useEffect(()=>{setSection('recent');setFilter('')},[page])
  const matches=(kind:Kind)=>page==='home'||page===kind
  const rows=p.recent.filter(row=>matches(row.kind))
  const [filter,setFilter]=useState('')
  const [section,setSection]=useState('recent')
  useEffect(()=>{
    if(p.area&&section!=='recent'&&section!=='stars'&&!p.recent.some(f=>f.folder===section))setSection('recent')
  },[section,p.area,p.recent])
  const [stars,setStars]=useState(loadStars)
  const [fail,setFail]=useState('')
  const picker=useRef<HTMLDivElement>(null)
  const flagged=(f:Recent)=>stars.includes(fileIdentity(f))
  const query=filter.trim().toLowerCase()
  const files=rows.filter(f=>(section==='recent'||(section==='stars'?flagged(f):f.folder===section))&&identity(f).includes(query))
  const duplicates=duplicateNames(rows)
  const folders=Array.from(new Set(rows.map(f=>f.folder)))
  function toggle(f:Recent){
    const key=fileIdentity(f)
    const next=flagged(f)?stars.filter(x=>x!==key):[key,...stars]
    try{localStorage.setItem(starKey,JSON.stringify(next));setStars(next);setFail('')}
    catch{setFail('无法保存收藏，请检查本地存储。')}
  }
  const blocked=p.busy||p.starting||!p.ready
  const sessions=p.sessions.filter(item=>matches(item.kind)&&!p.recent.some(f=>f.current&&f.kind===item.kind))
  const professional=page!=='home'
  const navigation=<><div className="zx-brand-row">
    <button title="返回智询" aria-label="返回智询" onClick={p.back} disabled={p.busy}><Icon id="back" size={18}/></button>
    <strong>{professional?<><Doc kind={page}/>{{docs:'Word',sheets:'Excel',slides:'PPT'}[page]} 工作台</>:<><img className="zx-brand" src={brandIcon} alt="" draggable={false}/>智询</>}</strong></div>
    <nav aria-label="文档工作台">{pages.map(v=><button key={v} disabled={p.busy} aria-current={v===page?'page':undefined} onClick={()=>p.nav(v)}>{titles[v]}</button>)}</nav>
    <span className="zx-gap">{(p.starting||p.busy)&&<GenerationWait detail={p.starting?'正在加载编辑器':'正在打开文件'}/>}</span>
  </>
  if(professional){
    const EditorHome=page==='docs'?WordHome:page==='sheets'?WorkbookHome:PresentationHome
    return <EditorHome {...p} page={page} recent={rows} navigation={navigation} flagged={flagged} toggle={toggle}
      error={fail||p.error} reload={()=>{setFail('');p.reload()}}/>
  }
  return <div className="zx-start">
    <div className="zx-actions">
      {navigation}
        <button className="zx-create" disabled={blocked} aria-label="新建" aria-haspopup="menu"
          onClick={e=>{
            const box=e.currentTarget.getBoundingClientRect()
            const pop=picker.current!
            pop.style.left=Math.max(8,Math.min(box.left,innerWidth-204))+'px'
            pop.style.top=(box.bottom+6)+'px'
            const shown=pop.togglePopover?pop.togglePopover():pop.toggleAttribute('data-open')
            if(shown)pop.querySelector('button')?.focus()
          }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
          新建
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
        </button>
        <div ref={picker} className="zx-commands zx-create-menu" popover="auto" role="menu" aria-label="新建文件"
          onKeyDown={e=>{
            const items=Array.from(e.currentTarget.querySelectorAll('button'))
            const current=items.indexOf(document.activeElement as HTMLButtonElement)
            if(e.key==='ArrowDown'||e.key==='ArrowUp'){
              e.preventDefault()
              items[(current+(e.key==='ArrowDown'?1:items.length-1))%items.length]?.focus()
            }
          }}>
          {(Object.keys(labels) as Kind[]).map(kind=><button key={kind} role="menuitem" disabled={blocked} onClick={()=>{picker.current?.hidePopover?.();picker.current?.removeAttribute('data-open');p.enter('new',kind)}}>
            <Doc kind={kind}/>{labels[kind]}
          </button>)}
        </div>
        <button className="zx-open" disabled={blocked} aria-label={p.area?'上传到智询文件区':'打开本地文件'} title={p.area?'上传本机 DOCX、XLSX 或 PPTX 到智询文件区，保留本机原件':'打开本地 Word、Excel 或 PPT 文件'} onClick={()=>p.enter('open')}><Icon id="folder" size={17}/>{p.area?'上传文件':'打开'}</button>
      </div>
    <div className="zx-scroll"><main>
      {(fail||p.error)&&<div className="zx-warning" role="alert">{fail||p.error}
        <button onClick={()=>{setFail('');p.reload()}}>刷新</button></div>}
      <OfficeShortcuts nav={p.nav} busy={p.busy}/>
      {!!sessions.length&&<section className="zx-sessions" aria-label="继续编辑">
        <h2>继续编辑</h2>
        {sessions.map(item=><button className="zx-resume" key={item.kind} data-kind={item.kind} disabled={p.busy||p.starting} onClick={()=>p.enter('resume',item.kind)}>
          <Doc kind={item.kind}/><b>{item.name}</b><small>{item.writing?item.progress||'智询处理中':item.dirty?'未保存':labels[item.kind]}</small>
        </button>)}
      </section>}
      <div className="zx-list-head">
        <aside aria-label="文档导航">
          <button aria-pressed={section==='recent'} onClick={()=>setSection('recent')}>{p.area?'智询文件区':'最近打开'}</button>
          <button aria-pressed={section==='stars'} onClick={()=>setSection('stars')}>收藏</button>
          {p.area&&<button disabled={blocked} onClick={()=>{setFail('');p.reload()}}>刷新文件区</button>}
          {(!p.area?!!folders.length:folders.length>1)&&<select value={folders.includes(section)?section:''} onChange={e=>setSection(e.target.value||'recent')} aria-label="按文件夹筛选">
            <option value="">文件夹</option>{folders.map(path=><option key={path} value={path}>{path}</option>)}</select>}
        </aside>
        <label><Icon id="search" size={16}/><input type="search" placeholder={p.area?'搜索文件名':'搜索文件名和路径'} aria-label="搜索文档" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
      </div>
      <div className="zx-docs" aria-busy={blocked}>
        {files.map(f=><div key={f.key}>
          <button className={'zx-file'+(f.current?' zx-resume':'')} data-kind={f.kind} disabled={blocked}
            onClick={()=>p.enter('recent',f.kind,f)} title={f.folder+'\\'+f.name}>
            <Doc kind={f.kind}/><span><b>{f.name}</b><small>{rowDetail(f,duplicates)}</small></span>
            {p.openingKey===f.key?<small>正在打开</small>:f.recovery?<small>可恢复</small>:f.current&&<small>{p.sessions.find(item=>item.kind===f.kind)?.dirty?'未保存':'正在编辑'}</small>}
          </button>
          {!f.recovery&&<button className="zx-star" aria-label={(flagged(f)?'取消收藏 ':'收藏 ')+f.name} aria-pressed={flagged(f)} onClick={()=>toggle(f)}><Icon id="star"/></button>}
        </div>)}
        {!files.length&&<div className="zx-empty"><Icon id="page" size={38}/>
          {query?'没有匹配的文档':!p.ready?'正在读取最近文件':section==='stars'?'点击文件旁的星标即可收藏':p.area?'文件区暂无文档，请新建或上传 DOCX、XLSX、PPTX 文件。':'暂无最近文件'}</div>}
      </div>
    </main></div>
  </div>
}
