import {officeRequest} from './word-client'
import {useEffect,useRef,useState} from 'react'
import {Icon} from './home-icons'
import {FileHome,useFileSearch,type FileHomeProps} from './file-home'
import {categories,matchesWordTemplate,personalTemplate,wordTemplates,type WordTemplate} from './word-templates'

const storageKey='zx-office.word-templates.v1'
type Library={stars:string[];mine:WordTemplate[]}

function readLibrary():Library{
  try{
    const raw=localStorage.getItem(storageKey)
    if(!raw)return {stars:[],mine:[]}
    const {stars,mine}=JSON.parse(raw)
    if(Array.isArray(stars)&&Array.isArray(mine)&&mine.every(t=>typeof t?.title==='string'&&typeof t.text==='string'&&typeof t.id==='string'&&t.id.startsWith('personal-')))return {stars,mine}
  }catch{}
  throw Error('无法读取个人模板，请检查本地存储。')
}

declare const __ZX_MINUTES_PAGES__:[string,string]
declare const __ZX_REVIEW_PAGES__:string[]
function masterPreview(id:string){
  if(id==='committee-minutes')return {
    pages:__ZX_MINUTES_PAGES__,label:'纪要母版预览',description:'参照 GB/T 9704—2012。红头按单位样张使用加粗宋体。',
    labels:['红头、期号、编发信息和会议内容','主持、参会人员、记录、分送和印制信息']
  }
  if(id==='open-source-review')return {
    pages:__ZX_REVIEW_PAGES__,label:'开源技术准入评估报告预览',
    labels:['封皮','文件修订记录','目录','背景与引入必要性','技术方案对比与安全性检查','法律合规与管理职责','版本维护与退出机制','风险评估及审议事项','附录']
  }
}
function ReviewPreview({pages,labels,label}:{pages:string[];labels:string[];label:string}){
  const [index,turn]=useState(0)
  return <section className="wh-report" aria-label={label}>
    <div className="wh-sheet"><img src={pages[index]} alt={labels[index]}/></div>
    <div className="wh-pager">
      <button aria-label="上一页" disabled={!index} onClick={()=>turn(index-1)}><Icon id="next" size={18}/></button>
      <span aria-live="polite">{labels[index]}　{index+1} / {pages.length}</span>
      <button aria-label="下一页" disabled={index===pages.length-1} onClick={()=>turn(index+1)}><Icon id="next" size={18}/></button>
    </div>
  </section>
}

type LocalMaster=WordTemplate&{pages?:string[]}
function WordPaper({item}:{item:LocalMaster}){
  if(item.id==='hr-quarterly'&&item.pages)return <img className="wh-paper wh-minutes" src={item.pages[0]} alt=""/>
  const master=masterPreview(item.id)
  if(master)return <img className="wh-paper wh-minutes" src={master.pages[0]} alt=""/>
  return <span className="wh-paper wh-plain" aria-hidden="true">
      {item.text.split('\n').slice(0,18).map((line,i)=>line.startsWith('# ')?<b key={i}>{line.slice(2)}</b>:
        line.startsWith('## ')?<em key={i}>{line.slice(3)}</em>:<span key={i}>{line}</span>)}
  </span>
}

export function WordHome(p:FileHomeProps){
  const [quarterly,install]=useState<LocalMaster>()
  useEffect(()=>{
    if(!p.quarterly&&location.origin!=='dsh-app://app')return
    const controller=new AbortController()
    void (p.quarterly?p.quarterly(controller.signal):officeRequest<string[]|null>({op:'quarterlyTemplate'},controller.signal)).then(pages=>{
      if(Array.isArray(pages)&&pages.length===4&&pages.every(p=>typeof p==='string'&&p.startsWith('data:image/png;base64,')))
        install({id:'hr-quarterly',title:'证券公司人力资源季度报告',category:'人力资源',tone:'plain',text:'',pages})
    }).catch(()=>{ /* Other templates remain available independently. */ })
    return ()=>controller.abort()
  },[])
  const templates=quarterly?[quarterly,...wordTemplates]:wordTemplates
  const groups=quarterly?['全部','人力资源',...categories.slice(1)]:categories
  const state=useFileSearch()
  const {tab,query,search}=state
  const [category,filter]=useState('全部')
  const [library,store]=useState<Library|null>(()=>{try{return readLibrary()}catch{return null}})
  const [error,warn]=useState('')
  const [selected,preview]=useState<WordTemplate>()
  const [editing,edit]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const [confirmRemove,confirm]=useState(false)
  const blocked=p.busy||p.starting||!p.ready
  useEffect(()=>{
    if(selected||editing)dialog.current?.showModal()
    else dialog.current?.close()
  },[selected,editing])
  function close(){
    preview(undefined);edit(false);confirm(false);warn('')
  }
  function save(value:Library){
    try{
      if(!library)throw Error()
      localStorage.setItem(storageKey,JSON.stringify(value))
      store(value);warn('')
      return true
    }catch{warn('无法保存，请检查本地存储空间。');return false}
  }
  const {stars=[],mine=[]}=library||{}
  const results=(tab===3?mine:tab===2?[...templates,...mine].filter(t=>stars.includes(t.id)):
    templates.filter(t=>category==='全部'||category===t.category)).filter(t=>matchesWordTemplate(t,query))
  const master=selected?.id==='hr-quarterly'&&quarterly?.pages?
    {pages:quarterly.pages,label:'人力资源季报预览',labels:['报告正文','人员变动及结构','登记、招聘与培训','人工成本、跟进与签字'],description:''}:selected&&masterPreview(selected.id)
  const paged=selected?.id==='hr-quarterly'||selected?.id==='open-source-review'
  const use=(item:WordTemplate)=>{
    close()
    p.enter('new','docs',undefined,undefined,item)
  }
  const issue=error||p.error||(!library?'无法读取个人模板，请检查本地存储。':'')
  return <FileHome p={p} state={state} issue={issue} hasResults={!!results.length}
      reload={()=>{warn('');p.reload();try{store(readLibrary())}catch{store(null)}}}
      quick={templates.map(item=><button key={item.id} title={item.title} aria-label={item.title} disabled={blocked} onClick={()=>use(item)}>
          <WordPaper item={item}/>{item.id==='hr-quarterly'?'人力资源季报':item.id==='committee-minutes'?'技委会纪要':item.id==='open-source-review'?'开源引入':item.title}
        </button>)}
    >
      {tab===0&&groups.length>2&&<div className="wh-categories">{groups.map(name=><button key={name} aria-pressed={category===name} onClick={()=>filter(name)}>{name}</button>)}</div>}
      {tab===3&&<button className="wh-add" disabled={!library} onClick={()=>edit(true)}><Icon id="plus"/>新建个人模板</button>}
      {tab!==1&&!!results.length&&<div className="wh-gallery">{results.map(item=>{
        const starred=stars.includes(item.id)
        return <div key={item.id}>
          <button className="wh-preview" title={item.title} onClick={()=>preview(item)}>
            <span className="wh-mat"><WordPaper item={item}/></span><span>{item.title}</span>
          </button>
          <button className="zx-star" aria-pressed={starred} disabled={!library} aria-label={(starred?'取消收藏模板 ':'收藏模板 ')+item.title}
            onClick={()=>save({mine,stars:starred?stars.filter(id=>id!==item.id):[item.id,...stars]})}><Icon id="star"/></button>
        </div>
      })}</div>}
    <dialog className={paged?'wh-dialog wh-report-dialog':'wh-dialog'} ref={dialog} onCancel={close} aria-label={editing?'新建个人模板':'模板预览'}>
      {editing?<form onSubmit={event=>{
        event.preventDefault()
        const data=new FormData(event.currentTarget)
        try{
          const item=personalTemplate(String(data.get('title')),String(data.get('body')))
          if(save({stars,mine:[item,...mine]})){search('');close()}
        }catch(err){warn(err instanceof Error?err.message:'请检查模板内容。')}
      }}>
        <h2>新建个人模板</h2>
        <label>模板名称<input required name="title" maxLength={48}/></label>
        <label>正文与填写项<textarea required name="body" maxLength={12000} placeholder={'# 【部门】工作周报\n## 一、本周进展\n【已完成事项】'}/></label>
        <small>保存在本机。用 # 和空格标记标题，用 ## 和空格标记小标题。</small>
        {error&&<p role="alert">{error}</p>}
        <footer><button type="button" onClick={close}>取消</button><button type="submit">保存模板</button></footer>
      </form>:selected&&<>
        <h2>{selected.title}</h2>
        {master&&paged?<ReviewPreview {...master}/>:master?<>
          <p>共 {master.pages.length} 页，{master.description}</p>
          <div className="wh-minutes-preview" tabIndex={0} aria-label={master.label}>
            {master.pages.map((src,i)=><img className="wh-paper wh-minutes" key={i} src={src}
              alt={'第 '+(i+1)+' 页，'+master.labels[i]}/>)}
          </div>
        </>:<div className={'wh-body wh-'+selected.tone}>{selected.text.split('\n').map((line,i)=>line.startsWith('# ')?<b key={i}>{line.slice(2)}</b>:line.startsWith('## ')?<strong key={i}>{line.slice(3)}</strong>:<div key={i}>{line||'　'}</div>)}</div>}
        {error&&<p role="alert">{error}</p>}
        <footer>{mine.includes(selected)&&<button className="wh-delete" onClick={()=>{
          if(!confirmRemove){confirm(true);return}
          if(save({stars:stars.filter(id=>id!==selected.id),mine:mine.filter(t=>t!==selected)}))close()
        }}>{confirmRemove?'确认删除':'删除模板'}</button>}
        <button onClick={close}>取消</button><button disabled={blocked} onClick={()=>use(selected)}>使用模板</button></footer>
      </>}
    </dialog>
  </FileHome>
}
