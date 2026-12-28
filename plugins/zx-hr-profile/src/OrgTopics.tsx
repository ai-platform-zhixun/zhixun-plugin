import { useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'

type Topic = readonly [label:string, icon:string]

export function useInsightTopic(){
  const review=useRef<HTMLElement>(null)
  const [view,setView]=useState(0)
  function choose(id:number){
    setView(id)
    const el=review.current
    const host=el?.closest('.v2-main')
    if(!el||!host)return
    const offset=el.getBoundingClientRect().top-host.getBoundingClientRect().top
    // Keep the summary in sight when the first rows are already visible.
    if(offset<0||offset>host.clientHeight-270)host.scrollTop+=offset-12
  }
  return {review,view,choose}
}

export function TopicNav({items,view,choose,children}:{
  items:readonly Topic[]; view:number; choose:(id:number)=>void; children?:ReactNode
}){
  return <aside className="oi-rail">
    <nav className="oi-nav" aria-label="洞察主题">
      {items.map(([label,icon],i)=><button key={label} type="button"
        aria-pressed={view===i} onClick={()=>choose(i)}><I k={icon} s={22}/>{label}</button>)}
    </nav>
    {children}
  </aside>
}

export function shareText(value:number,total:number){
  if(!Number.isFinite(total)||!(total>0&&value>=0&&value<=total))return '—'
  const part=value/total*100
  if(part>0&&part<.1)return '<0.1%'
  if(part<100&&part>99.9)return '>99.9%'
  return Number(part.toFixed(1))+'%'
}

export function ShareRing({value,total,label}:{value:number;total:number;label:string}){
  const text=shareText(value,total)
  if(text==='—')return null
  const share=100*value/total
  return <div className="oi-donut" role="img" aria-label={label+' '+text+'，'+value+' / '+total}>
    <svg viewBox="0 0 100 100" fill="none" strokeWidth="9" aria-hidden="true">
      <circle cx="50" cy="50" r="44" stroke="var(--oi-track)"/>
      <circle cx="50" cy="50" r="44" stroke="currentColor" pathLength="100"
        strokeDasharray={share+' 100'} transform="rotate(-90 50 50)"/>
    </svg>
    <strong>{text}</strong>
  </div>
}
