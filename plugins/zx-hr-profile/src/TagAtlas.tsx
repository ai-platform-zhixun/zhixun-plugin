import { Fragment, useId, useState, type CSSProperties } from 'react'
import { taxonomy, categories, configOf, tagStatus, type Group, type Tag } from './tag-model'

const dimensions=['业务分组','标签类型','适用对象','发布状态'] as const
const colors=['#4167df','#0b9987','#cc771c','#8158d6','#cf5594','#58768c']
export const otherGroups='rest'
export const audience=(tag:Tag)=>configOf(tag).subject==='person'?'person':'org'
export function groupBuckets(tags:Tag[],groups:Group[]){
  const counts=new Map<string,number>()
  for(const tag of tags)counts.set(tag.group,(counts.get(tag.group)||0)+1)
  return [...groups,{id:'',name:'未分组'}].filter(g=>counts.has(g.id))
    .sort((a,b)=>counts.get(b.id)!-counts.get(a.id)!)
}

type Node={key:string; name:string; center:number; count:number; color:string}
type Column={nodes:Node[]; keys:string[]}
type Props={
  tags:Tag[]; groups:Group[]; sorted:Group[]; selected:string[]; pick:(axis:number,key:string)=>void
  collapsed:boolean; toggle:()=>void; templates:number; showTemplates:()=>void; viewing:boolean; all:Tag[]; scope:string; switchScope:(value:string)=>void
}

function column(choices:Group[],keys:string[],palette:string[]):Column {
  const counts=new Map<string,number>()
  for(const key of keys)counts.set(key,(counts.get(key)||0)+1)
  // Keep row centers stable when counts change. Band thickness encodes counts.
  const gap=100/Math.max(choices.length,1)
  const nodes=choices.map(({id:key,name},i)=>({
    key,name,count:counts.get(key)||0,center:gap*(i+.5),color:palette[i%palette.length],
  }))
  return {nodes,keys}
}

function Ribbons({a,b,highlight,unit}:{a:Column;b:Column;highlight:boolean[]|null;unit:number}){
  const id=useId().replace(/:/g,'')
  const left=a.nodes.map(n=>n.center-unit*n.count/2)
  const right=b.nodes.map(n=>n.center-unit*n.count/2)
  const links=new Map<string,{size:number;lit:number}>()
  for(let i=0;i<a.keys.length;i++){
    const k=a.keys[i]+'/'+b.keys[i]
    const edge=links.get(k)||{size:0,lit:0}
    edge.size++
    if(!highlight||highlight[i])edge.lit++
    links.set(k,edge)
  }
  return <svg className="flow-bands" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {a.nodes.map((u,i)=>b.nodes.map((v,j)=>{
      const e=links.get(u.key+'/'+v.key)
      if(!e)return null
      const y=left[i],z=right[j],h=unit*e.size, key=id+'-'+i+'-'+j
      left[i]+=h
      right[j]+=h
      const shape=(n:number)=>`M0 ${y} C46 ${y} 54 ${z} 100 ${z} V${z+n} C54 ${z+n} 46 ${y+n} 0 ${y+n} Z`
      return <g key={key} fill={'url(#'+key+')'}>
        <defs><linearGradient id={key}><stop stopColor={u.color}/><stop offset="1" stopColor={v.color}/></linearGradient></defs>
        <path d={shape(h)} opacity={highlight ? .12 : .51}/>
        {highlight&&e.lit>0&&<path d={shape(unit*e.lit)} opacity=".82"/>}
      </g>
    }))}
  </svg>
}

export function TagAtlas({tags,groups,sorted,selected,pick,collapsed,toggle,templates,showTemplates,viewing,all,scope,switchScope}:Props){
  const [hover,preview]=useState<[number,string]>()
  const overflow=sorted.length>5
  const buckets=overflow?[...sorted.slice(0,4),{id:otherGroups,name:'其余分组'}]:sorted
  const keys=new Set(buckets.map(g=>g.id))
  const options=(labels:string[])=>labels.map(name=>({id:name,name}))
  const columns=[
    column(buckets,tags.map(t=>keys.has(t.group)?t.group:otherGroups),colors),
    column(options(taxonomy.map(t=>t.title)),tags.map(t=>categories[configOf(t).kind]),colors),
    column([{id:'person',name:'员工标签'},{id:'org',name:'组织标签'}],tags.map(audience),['#387bdc','#1ead99']),
    column(options(['已发布','草稿','已停用']),tags.map(tagStatus),['#10a183','#587be0','#8c99aa']),
  ]
  const active=hover||selected.flatMap((key,i):[number,string][]=>key==='*'?[]:[[i,key]])[0]
  const mask=active?columns[active[0]].keys.map(key=>key===active[1]):null
  const unit=Math.min(...columns.flatMap(c=>c.nodes.filter(n=>n.count).map(n=>.76*100/(c.nodes.length*n.count))))
  return <section className="tag-atlas" aria-label="标签分布">
    <div className="flow-head"><h2>标签管理</h2>
      <span>标签总数 <strong>{tags.length}</strong></span>
      <span>业务分组 <strong>{groups.length}</strong></span>
      <span>未分组 <strong>{tags.filter(t=>!t.group).length}</strong></span>
      {templates>0&&<button className="flow-template" aria-pressed={viewing} onClick={showTemplates}>本地摘要模板 {templates}</button>}
      <button aria-expanded={!collapsed} onClick={()=>{preview(undefined);toggle()}}>{collapsed?'展开分布':'收起分布'}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d={collapsed?'M3 6l5 5 5-5':'M3 10l5-5 5 5'}/></svg>
      </button>
    </div>
    <div className="atlas-tabs" role="tablist" aria-label="标签对象">
      {['','person','org'].map((value,i)=>{
        const name=['全部标签','员工标签','组织标签'][i]
        return <button key={value} role="tab" aria-label={name} aria-selected={!viewing&&scope===value}
          onClick={()=>switchScope(value)}>{name}<b>{value?all.filter(t=>audience(t)===value).length:all.length}</b></button>
      })}
    </div>
    {collapsed&&<div className="type-counts">
      {taxonomy.map(({title,icon},i)=>{
        const count=columns[1].nodes[i].count
        return <button key={title} aria-pressed={selected[1]===title} aria-label={title+' '+count}
          onClick={()=>pick(1,title)} style={{'--tone':colors[i]} as CSSProperties}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg>
          <span>{title}</span><strong>{count}</strong>
          <i><b style={{width:(100*count/Math.max(1,tags.length))+'%'}}/></i>
        </button>
      })}
    </div>}
    {!collapsed&&<div className="flow-map" onMouseLeave={()=>preview(undefined)}>
      {columns.map((column,i)=><Fragment key={i}>
        {i>0&&<Ribbons a={columns[i-1]} b={column} highlight={mask} unit={unit}/>}
        <div className="flow-column">
          <h3>{dimensions[i]}</h3>
          {column.nodes.map(n=><button key={n.key} aria-pressed={selected[i]===n.key} disabled={!n.count&&i!==1}
            aria-label={dimensions[i]+' '+n.name+' '+n.count} title={n.name+' · '+n.count+' 个标签'}
            style={{'--tone':n.color,'--center':n.center+'%','--bar':n.count*unit+'%'} as CSSProperties}
            onMouseEnter={()=>preview([i,n.key])} onMouseLeave={()=>preview(undefined)}
            onFocus={()=>preview([i,n.key])} onBlur={()=>preview(undefined)}
            onClick={()=>{preview(undefined);pick(i,n.key)}}>
            <span>{n.name}</span><b>{n.count}</b>
          </button>)}
        </div>
      </Fragment>)}
    </div>}
  </section>
}