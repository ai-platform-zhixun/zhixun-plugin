import {useEffect,useRef,useState} from 'react'
import {Brand,Mark,MeaningBadge,TopicArt} from './DemoArt'
import {portraitFields} from './portrait-fields'
import {dimensionOf,dimensions,originTerms,themes,type Dimension} from './portrait-tags'
import {meanings} from './demo-catalog'
import {flow,sameTag,type Plan,type Job} from './demo-rules'

type Props={
  plans:Plan[]
  recent?:Job
  create:(dimension?:Dimension,target?:string)=>void
  inspect:(p:Plan)=>void
  assist:()=>void
  result:(j:Job)=>void
}

export function TagGallery({plans,recent,create,inspect,assist,result}:Props){
  const [audience,scope]=useState('')
  const [text,search]=useState('')
  const [guide,read]=useState(false)
  const [dim,show]=useState<Dimension|''>('')
  const [tone,filter]=useState('')
  const selected=useRef<HTMLButtonElement>(null)
  useEffect(()=>{selected.current?.scrollIntoView({block:'nearest'})},[recent?.id])
  const rows=plans.map(plan=>({plan,stage:flow(plan)[plan.focus],kind:plan.signals[plan.focus].kind}))
    .filter(({plan,stage,kind})=>(!tone||kind===tone)&&(!text.trim()||
      [stage.name,dimensionOf(plan),...originTerms(plan)].join(' ').toLowerCase().includes(text.trim().toLowerCase())))
  const visible=rows.filter(({stage})=>!audience||stage.target===audience)
  const definitions=dimensions.map((d,i)=>({d,items:portraitFields[d].filter(([title,rule])=>
    (!audience||audience===(i<4?'组织':'员工'))&&[title,rule,d].join(' ').includes(text.trim()))}))
  const hasCards=visible.some(r=>!dim||dimensionOf(r.plan)===dim)
  const hasRules=definitions.some(v=>(!dim||dim===v.d)&&v.items.length>0)
  return <section className="ga-page" aria-label="标签总览">
    <div className="dm-head ga-title">
      <h2>标签总览</h2><span>{plans.length} 个标签</span>
      <div className="da-creation"><button className="tg-secondary ga-toggle" aria-pressed={guide} onClick={()=>{read(!guide);search('');filter('')}}>{guide?'返回标签卡片':'画像取值口径'}</button>
        <button className="tg-secondary da-ai" onClick={assist}><Brand size={21}/>智询建标签</button>
        <button className="tg-primary" onClick={()=>create(dim||undefined,audience)}><Mark name="plus"/>新建标签</button>
      </div>
    </div>
    {recent&&<div className="ga-complete" role="status"><Mark name="check"/><b>{recent.plan.names[recent.plan.focus]}</b>
      <span>已发布并完成运行</span><button className="dm-link" onClick={()=>result(recent)}>查看运行结果<Mark name="right" size={14}/></button></div>}
    <div className="dm-card ga-gallery">
      <div className="ga-pinned"><div className="ga-tools">
        <div className="ga-tabs">{['','员工','组织'].map(t=><button key={t} aria-label={t?t+'标签':'全部标签'}
          aria-pressed={audience===t} onClick={()=>{scope(t);show('')}}>{t?t+'标签':'全部标签'}
          {!guide&&<span>{rows.filter(r=>!t||r.stage.target===t).length}</span>}</button>)}</div>
        <label><Mark name="search"/><input value={text} onChange={e=>search(e.target.value)} type="search" placeholder={guide?'搜索取值口径':'标签、画像原文或对象'} aria-label={guide?'搜索取值口径':'搜索标签名称'}/></label>
        {!guide&&<select value={tone} aria-label="业务含义" onChange={e=>filter(e.target.value)}><option value="">全部含义</option>{meanings.map(m=><option key={m}>{m}</option>)}</select>}
      </div>
      <div className="ga-dims" role="group" aria-label="画像维度">
        <button aria-pressed={!dim} onClick={()=>show('')}>全部维度</button>
        {dimensions.map((d,i)=>{
          if(audience&&audience!==(i<4?'组织':'员工'))return null
          const count=guide?definitions[i].items.length:visible.filter(r=>dimensionOf(r.plan)===d).length
          return <button key={d} aria-label={d} aria-pressed={d===dim} onClick={()=>show(d===dim?'':d)}>
            {d}<span>{count}</span></button>
        })}
      </div></div>
      {guide?<div className="ga-handbook">
        <h3>画像取值口径 <span>{definitions.filter(v=>!dim||dim===v.d).reduce((n,v)=>n+v.items.length,0)} 项</span></h3>
        {definitions.map(({d,items})=>items.length>0&&(!dim||dim===d)&&<section key={d}>
          <h4>{d}</h4><dl>{items.map(([title,rule])=><div key={title}><dt>{title}</dt><dd>{rule}</dd></div>)}</dl>
        </section>)}
      </div>:dimensions.map(name=>{
        if(dim&&dim!==name)return null
        const group=visible.filter(r=>dimensionOf(r.plan)===name)
        if(!group.length)return null
        return <section className="ga-section" key={name} aria-label={name}>
          <div className="ga-group"><TopicArt topic={themes[name]}/><h3>{name}</h3><span>{group.length}</span></div>
          <div className="ga-grid">
            {group.map(({plan:p,stage,kind})=>{
              const highlight=recent&&sameTag(recent.plan,p)
              const enabled=p.enabled[p.focus]
              return <button key={p.id+'-'+p.focus} className="ga-tag" ref={highlight?selected:undefined}
                data-highlight={!!highlight} data-active={enabled} aria-label={stage.name} onClick={()=>inspect(p)}>
                <b title={stage.name}>{stage.name}</b>
                <span><Mark name={stage.target==='组织'?'org':'person'} size={14}/>{stage.target}
                  <i/>{stage.method==='AI 提取'&&<Brand size={16}/>}<span>{stage.method}</span></span>
                {enabled?<MeaningBadge kind={kind}/>:<em>已停用</em>}
              </button>
            })}
          </div>
          <button className="ga-add" aria-label={'在'+name+'新建标签'} title={'在'+name+'新建标签'}
            onClick={()=>create(name,audience)}><Mark name="plus"/></button>
        </section>
      })}
      {(guide?!hasRules:!hasCards)&&<div className="dm-empty">{guide?'没有符合条件的口径。':'没有符合条件的标签。'}{!guide&&hasRules&&<button className="dm-link" onClick={()=>read(true)}>查看匹配的画像口径</button>}<button className="dm-link" onClick={()=>{scope('');search('');filter('');show('')}}>重置筛选</button></div>}
    </div>
  </section>
}
