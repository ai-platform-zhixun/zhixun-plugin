import {useEffect,useRef,useState} from 'react'
import {Brand,Mark,MeaningBadge,TopicArt} from './DemoArt'
import {meanings,scenario,topics,type Topic} from './demo-catalog'
import {flow,sameTag,type Plan,type Job} from './demo-rules'

type Props={
  plans:Plan[]
  recent?:Job
  create:(topic?:Topic,target?:string)=>void
  inspect:(p:Plan)=>void
  assist:()=>void
  result:(j:Job)=>void
}

export function TagGallery({plans,recent,create,inspect,assist,result}:Props){
  const [audience,scope]=useState('')
  const [text,search]=useState('')
  const [tone,filter]=useState('')
  const selected=useRef<HTMLButtonElement>(null)
  useEffect(()=>{selected.current?.scrollIntoView({block:'nearest'})},[recent?.id])
  const rows=plans.map(plan=>({plan,stage:flow(plan)[plan.focus],kind:plan.signals[plan.focus].kind}))
    .filter(({stage,kind})=>(!tone||kind===tone)&&stage.name.toLowerCase().includes(text.trim().toLowerCase()))
  const visible=rows.filter(({stage})=>!audience||stage.target===audience)
  return <section className="ga-page" aria-label="标签总览">
    <div className="dm-head ga-title">
      <h2>标签总览</h2><span>{plans.length} 个标签</span>
      <div className="da-creation"><button className="tg-secondary da-ai" onClick={assist}><Brand size={21}/>智询建标签</button>
        <button className="tg-primary" onClick={()=>create(undefined,audience)}><Mark name="plus"/>新建标签</button>
      </div>
    </div>
    {recent&&<div className="ga-complete" role="status"><Mark name="check"/><b>{recent.plan.names[recent.plan.focus]}</b>
      <span>已发布并完成运行</span><button className="dm-link" onClick={()=>result(recent)}>查看运行结果<Mark name="right" size={14}/></button></div>}
    <div className="dm-card ga-gallery">
      <div className="ga-tools">
        <div className="ga-tabs">{['','员工','组织'].map(t=><button key={t} aria-label={t?t+'标签':'全部标签'}
          aria-pressed={audience===t} onClick={()=>scope(t)}>{t?t+'标签':'全部标签'}
          <span>{rows.filter(r=>!t||r.stage.target===t).length}</span></button>)}</div>
        <label><Mark name="search"/><input value={text} onChange={e=>search(e.target.value)} type="search" placeholder="搜索标签名称" aria-label="搜索标签名称"/></label>
        <select value={tone} aria-label="业务含义" onChange={e=>filter(e.target.value)}><option value="">全部含义</option>{meanings.map(m=><option key={m}>{m}</option>)}</select>
      </div>
      {topics.map(topic=>{
        const group=visible.filter(r=>r.plan.topic===topic)
        const name=scenario(topic).topic
        if(!group.length)return null
        return <section className="ga-section" key={topic} aria-label={name}>
          <div className="ga-group"><TopicArt topic={topic}/><h3>{name}</h3><span>{group.length}</span></div>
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
            onClick={()=>create(topic,audience)}><Mark name="plus"/></button>
        </section>
      })}
      {!visible.length&&<div className="dm-empty">没有符合条件的标签。<button className="dm-link" onClick={()=>{scope('');search('');filter('')}}>重置筛选</button></div>}
    </div>
  </section>
}
