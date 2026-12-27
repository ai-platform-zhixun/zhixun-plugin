import { analysisGroups } from './analysis-groups'
import { useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'
import { useDimensionGeneration } from './DimensionInsight'
import { InsightNumbers } from './InsightText'
import { Loading } from './Loading'
import { fmt } from './reading-basis'
import type { Plot, Topic, TopicPage, Method } from './dimension-topics'

const methods: Record<Method,string> = { 比:'比较', 拆:'拆分', 联:'关联', 缺:'缺口' }
const palette=['var(--tp-blue)','var(--tp-teal)','#9776dc','#d69b57','#849cbb']
const text=(n:number,unit:string)=>unit==='%'?n.toFixed(1)+'%':fmt(n)+' '+unit
const delta=(n:number)=>Math.abs(n)<0.05?'持平':(n>0?'+':'')+n.toFixed(1)
function values(p:Plot): string[][] {
  if(p.rows.length)return p.rows
  return p.points.map(([name,n],i)=>{
    const row=[name,text(n,p.unit)]
    if(p.benchmark!==undefined)row.push('比集团 '+delta(n-p.benchmark)+(delta(n-p.benchmark)==='持平'?'':' 个百分点'))
    if(p.previous)row.splice(1,1,'10 月 '+text(p.previous[i],p.unit),'11 月 '+text(n,p.unit))
    return row
  })
}

function Trend({plot:p}:{plot:Plot}){
  const values=p.points.map(([,n])=>n)
  const low=Math.min(...values),span=Math.max(...values)-low
  const coords=values.map((v,i)=>[8+84*i/Math.max(1,values.length-1),span?68-46*(v-low)/span:45])
  const path=coords.map(([x,y])=>x+','+y).join(' ')
  return <span className="tp-trend" aria-label={p.points.map(([k,v])=>k+' '+text(v,p.unit)).join('，')}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={'8,82 '+path+' 92,82'} fill="currentColor" opacity=".08"/>
      <polyline points={path} vectorEffect="non-scaling-stroke" strokeWidth="2" stroke="currentColor" fill="none"/>
    </svg>
    {coords.map(([x,y],i)=>{
      const [date,v]=p.points[i]
      const mark=values.length<5||i===0||i===values.length-1||i===Math.floor(values.length/2)
      return <span key={date} style={{left:x+'%'}} title={date+' · '+text(v,p.unit)}>
        <i style={{top:y+'%'}}>{mark&&<b>{text(v,p.unit)}</b>}</i>{mark&&<small>{date}</small>}
      </span>
    })}
  </span>
}

function PlotBody({plot:p}:{plot:Plot}){
  if(p.rows.length)return <span className={'tp-matrix tp-'+p.kind}>
    {p.rows.map(([label,v,n],i)=><span key={i} title={[label,v,n].filter(Boolean).join(' · ')}>
      <span>{label}</span><b>{v}</b>
      {p.kind==='skills'?<span className="tp-level" aria-hidden="true">{[1,2,3].map(n=>
        <i key={n} data-on={n<=['暂无记录','跟随学习','协作完成','独立完成'].indexOf(v)}/>)}</span>:
        n&&<span>{n}</span>}
    </span>)}
  </span>
  if(p.kind==='line'&&p.points.length>1)return <Trend plot={p}/>
  if(p.kind==='parts'){
    const total=p.points.reduce((n,[,v])=>n+v,0)
    return <span className="tp-parts">
      <span className="tp-meter">{p.points.map(([label,v],i)=><i key={label}
        style={{width:(total?v/total*100:0)+'%',background:palette[i%palette.length]}}/>)}</span>
      <span className="tp-legend">{p.points.map(([label,v],i)=><span key={label}>
        <i style={{background:palette[i%palette.length]}}/>{label} <b>{text(v,p.unit)}</b>
      </span>)}</span>
    </span>
  }
  if(p.benchmark!==undefined){
    const ref=p.benchmark
    const span=Math.max(1,...p.points.map(([,n])=>Math.abs(n-ref)))
    return <span className="tp-bars tp-compare">
      {p.points.map(([k,v])=>{
        const offset=49*(v-ref)/span
        return <span key={k}>
          <span>{k}</span>
          <i><i style={{marginLeft:Math.min(50,50+offset)+'%',width:Math.abs(offset)+'%',
            background:v<ref?'#839fbc':'var(--tp-blue)'}}/></i>
          <b>{text(v,p.unit)}</b><small>{delta(v-ref)}</small>
        </span>
      })}
      <small>中线为集团均值，右列为相差的百分点</small>
    </span>
  }
  const max=Math.max(1,...p.points.map(([,n])=>n),...p.previous??[])
  if(p.previous)return <span className="tp-bars tp-months">
    {p.points.map(([k,n],i)=><span key={k}>
      <span>{k}</span><i><i style={{width:p.previous![i]/max*100+'%'}}/><i style={{width:n/max*100+'%'}}/></i>
      <b>{p.previous![i]} → {n} {p.unit}</b>
    </span>)}
  </span>
  return <span className="tp-bars">{p.points.map(([label,n])=><span key={label}>
    <span>{label}</span><i><i style={{width:n/max*100+'%'}}/></i><b>{text(n,p.unit)}</b>
  </span>)}</span>
}

function TopicRow({topic,source,full,position}:{topic:Topic;source:string;full:boolean;position:number}){
  const [table,show]=useState(false)
  const gen=useDimensionGeneration()
  const evidence=topic.evidence.length?topic.evidence:topic.plots.flatMap(values)
  return <div className="ly-section tp-section" data-section={topic.name} data-topic="">
    <section className="wk-region tp-region" data-area={topic.name}>
      <div className="wk-region-head tp-head">
        <h3><span>{String(position+1).padStart(2,'0')}</span>{topic.name}</h3>
        <button type="button" aria-pressed={table} onClick={()=>show(!table)}>
          <I k="table" s={14}/>{table?'返回图表':'明细'}</button>
      </div>
      <div className="tp-body">
        {table?<div className="tp-table">
          {topic.plots.map(p=><table key={p.title}><caption>{p.title}</caption><tbody>
            {values(p).map((row,i)=>
              <tr key={i}>{row.map((cell,j)=>j===0?<th key={j} scope="row">{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}
          </tbody></table>)}
        </div>:<div className="tp-plots">{topic.plots.map(p=>
          <button type="button" className="tp-plot" key={p.title} data-kind={p.kind} onClick={()=>show(true)} aria-label={p.title+' · 查看图表明细'}>
            <span className="tp-plot-title">{p.title}</span>
            <PlotBody plot={p}/>
          </button>)}</div>}
        <section className="ly-group-insight tp-insight" aria-label={topic.name+' 智询洞察'}>
          <div className="ly-group-header"><h4 className="ly-insight-label"><I k="spark" s={14}/>智询洞察</h4>
            <button type="button" disabled={gen.pending} aria-label={topic.name+' 重新生成智询洞察'} onClick={gen.regenerate}>重新生成</button>
          </div>
          {gen.pending?<Loading inline/>:<div className="ly-group-copy">
            <p className="tp-result"><InsightNumbers text={topic.insight}/></p>
            <dl className="tp-methods">{topic.checks.map(([k,v])=><div key={k} data-method={k}><dt>{methods[k]}</dt><dd>{v}</dd></div>)}</dl>
            <details open={full||undefined}>
              <summary>查看依据</summary>
              <ul><li>{source}</li>{evidence.map((row,i)=><li key={i}>{row.filter(Boolean).join(' · ')}</li>)}</ul>
            </details>
            {gen.refreshed&&<small role="status">洞察已更新</small>}
          </div>}
        </section>
      </div>
    </section>
  </div>
}

export type LinkedSection={name:string;body:ReactNode;count:number}

function jump(node:HTMLElement|null|undefined) {
  node?.focus({preventScroll:true})
  node?.scrollIntoView({block:'start',behavior:'instant'})
}

export function TopicBoard({page,native,full}:{page?:TopicPage;native:LinkedSection[];full:boolean}){
  const root=useRef<HTMLDivElement>(null)
  const directory=useRef<HTMLDetailsElement>(null)
  const groups=analysisGroups(page?.topics??[],native)
  const total=groups.reduce((sum,g)=>sum+g.count,0)
  const locate=(target:string)=>{
    if(directory.current)directory.current.open=false
    jump(root.current?.querySelector<HTMLElement>('[data-anchor="'+target+'"]'))
  }
  let position=0
  return <div className="tp-board" ref={root}>
    <nav className="tp-nav" aria-label="按分析方法定位" tabIndex={-1} data-panels={total} data-anchor="top">
      <details ref={directory} onKeyDown={e=>{
        if(e.key==='Escape'&&directory.current){
          directory.current.open=false
          directory.current.querySelector('summary')?.focus()
        }
      }} onBlur={e=>{
        if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
      }}>
        <summary>图表目录 <b>{total}</b><I k="arrow" s={13}/></summary>
        <div className="tp-contents">
          {groups.map(g=>g.panels.map((p,i)=><button type="button" key={g.key+i} onClick={()=>locate(g.key+i)}>
            <span>{g.label}</span>{p.name}<small>{p.count} 项</small></button>))}
        </div>
      </details>
      {groups.map(g=><button type="button" data-target={g.key} key={g.key} onClick={()=>locate(g.key)}>
        {g.label}{g.count>0&&<small>{g.count}</small>}</button>)}
    </nav>
    {groups.map(g=><section className="tp-band" data-anchor={g.key} key={g.key} tabIndex={-1}>
      <header className="tp-band-title">
        <h3>{g.label}</h3><span>{g.description}</span>
        <button type="button" className="tp-back" onClick={()=>locate('top')}>回到目录 ↑</button>
      </header>
      {g.findings.map(t=><TopicRow key={t.name} topic={t} position={position++} source={page!.source} full={full}/>)}
      {g.panels.map((entry,i)=><div className="tp-original" key={entry.name} data-anchor={g.key+i}
        data-panel-count={entry.count} tabIndex={-1}>{entry.body}</div>)}
    </section>)}
  </div>
}
