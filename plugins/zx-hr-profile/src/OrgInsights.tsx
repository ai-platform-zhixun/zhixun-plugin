import { useId, useState, type ReactNode } from 'react'
import { I } from './Charts'
import { Card } from './ui'
import { shareText } from './OrgTopics'
import { num, type Period } from './org-reading'

const ratio=(v:number|null)=>v==null?'—':num(v)+'%'
export function Trend({points,mini=false,reference}:{points:Period[];mini?:boolean;reference?:number|null}) {
  const id='run'+useId().replace(/:/g,'')
  const [hover,show]=useState<number|null>(null)
  const values=points.flatMap(([,n])=>n==null?[]:[n])
  if(!values.length)return <div className="oi-empty">暂无已核工时</div>
  const domain=reference==null?values:[...values,reference]
  const min=Math.min(...domain),max=Math.max(...domain)
  const mid=Math.round((max+min)/2)
  const gap=Math.max(2,Math.ceil(max-mid),Math.ceil(mid-min))
  const x=(i:number)=>points.length===1?169:10+i*318/(points.length-1)
  const y=(n:number)=>58+(mid-n)*46/gap
  const coords=points.map(([,n],i)=>n===null?null:[x(i),y(n)])
  const path=coords.map((point,i)=>{
    if(!point) return ''
    const last=coords[i-1]
    if(!last)return 'M'+point.join(' ')
    const dx=(point[0]-last[0])*.38
    return 'C'+(last[0]+dx)+' '+last[1]+' '+(point[0]-dx)+' '+point[1]+' '+point.join(' ')
  }).join(' ')
  const summary=points.map(([m,n])=>Number(m.slice(-2))+'月 '+ratio(n))
  return <div className="oi-trend" role="group" aria-label="近六个月投入比例" onMouseLeave={()=>show(null)}>
    <div className="oi-scale">{[mid+gap,mid,mid-gap].map(t=><span key={t}>{t}%</span>)}</div>
    <div className="oi-plot">
      <svg viewBox="0 0 338 116" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".20"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        {[12,58,104].map(p=><path key={p} d={'M0 '+p+'H338'} stroke="var(--grid)" strokeDasharray="4 4"/>)}
        {reference!=null&&<line className="di-average" x1="0" x2="338" y1={y(reference)} y2={y(reference)} stroke="var(--di-avg)" strokeDasharray="6 4" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>}
        {values.length===points.length&&<path fill={'url(#'+id+')'} d={path+' L'+x(points.length-1)+' 110 L10 110Z'}/>}
        <path d={path} stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" fill="none"/>
      </svg>
      {points.map(([m,n],i)=><button type="button" key={m} aria-label={summary[i]} style={{left:x(i)/338*100+'%'}}
        onFocus={()=>show(i)} onBlur={()=>show(null)} onMouseEnter={()=>show(i)} onClick={()=>show(i)} onKeyDown={e=>{if(e.key==='Escape')show(null)}}>
        {n!=null&&<i data-active={i===hover||i===points.length-1} style={{top:y(n)/116*100+'%'}}/>}
        <span>{Number(m.slice(-2))}月</span>
        {hover===i&&<b>{mini?summary[i]:ratio(n)}</b>}
      </button>)}
    </div>
  </div>
}

export function Composition({label,items,total}:{label:string;items:[string,number][];total:number}){
  if(!total||!items.length||items.some(([,n])=>n<0)||items.reduce((sum,[,n])=>sum+n,0)!==total)return <p>{label}待核</p>
  const shown=items.length<=4?items:items.slice(0,3)
  if(items.length>4)shown.push(['其他',items.slice(3).reduce((s,[,v])=>s+v,0)])
  const arcs=shown.map(([,v],i)=>{
    const offset=shown.slice(0,i).reduce((s,[,n])=>s+n,0)*100/total
    const length=100*v/total
    return <circle key={i} r="50" cx="60" cy="60" pathLength="100" stroke={'var(--ring'+i+')'}
      strokeDasharray={Math.max(length*.8,length-(shown.length>1?1.1:0))+' 100'} strokeDashoffset={-offset}/>
  })
  return <div><h3>{label}</h3><div className="oi-roles">
    <div className="oi-wheel"><svg viewBox="0 0 120 120" aria-hidden="true">
      <g transform="rotate(-90 60 60)" fill="none" strokeWidth={15}>{arcs}</g></svg>
      <div><strong>{shareText(shown[0]?.[1]||0,total)}</strong><span>{shown[0]?.[0]}</span></div>
    </div>
    <div>{shown.map(([name,n],i)=><div key={name}><i style={{background:'var(--ring'+i+')'}}/>
      <span>{name}</span><b>{num(n)} 人</b></div>)}</div>
  </div></div>
}

export function Summary({icon,label,caption,metric,comparison,baseline,visual,note,children,go,open,alert=false}:{
  icon:string;label:string;caption:string;metric:ReactNode;comparison:ReactNode;baseline?:ReactNode;visual:ReactNode;note?:string;children?:ReactNode;go:()=>void;open?:()=>void;alert?:boolean
}){
  return <Card className="oi-summary">
    <h2><button onClick={go}><i><I k={icon} s={22}/></i>{label}<I k="right" s={20}/></button></h2>
    <div className="oi-key">
      <div><span>{caption}</span><strong>{metric}</strong>{comparison}</div>
      <div>{visual}</div>
    </div>
    {baseline}
    {children}
    {note&&<button className="oi-note" data-alert={alert} onClick={open??go} title={note}><i/><span>{note}</span></button>}
  </Card>
}
