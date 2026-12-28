import { useEffect, useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'

type Topic = readonly [label:string, icon:string]

export function useInsightTopic(){
  const review=useRef<HTMLElement>(null)
  const [view,setView]=useState(0)
  const selectedAt=useRef<number|null>(null)
  function choose(id:number,evidence?:'structure'|'staffing'|'capability'){
    const chapter=review.current?.querySelector<HTMLElement>('[data-topic="'+id+'"]')
    const target=evidence?chapter?.querySelector<HTMLElement>('[data-evidence="'+evidence+'"]')??chapter:chapter
    const host=target?.closest('.v2-main')
    if(!target||!host)return
    setView(id)
    host.scrollTop+=target.getBoundingClientRect().top-host.getBoundingClientRect().top-12
    // Two short sections may share the same maximum scroll position. Honor the explicit choice there.
    selectedAt.current=host.scrollTop
    target.focus({preventScroll:true})
  }
  useEffect(()=>{
    const main=review.current?.closest('.v2-main')
    const entries=review.current?.querySelectorAll<HTMLElement>('[data-topic]')
    if(!main||!entries?.length)return
    const track=()=>{
      if(selectedAt.current!=null&&Math.abs(main.scrollTop-selectedAt.current)<1)return
      selectedAt.current=null
      const top=main.getBoundingClientRect().top+28
      let current=0
      for(const section of entries)if(section.getBoundingClientRect().top<=top)current=Number(section.dataset.topic)
      if(main.scrollTop>0&&main.scrollHeight-main.scrollTop-main.clientHeight<3)current=entries.length-1
      setView(current)
    }
    main.addEventListener('scroll',track,{passive:true})
    return ()=>main.removeEventListener('scroll',track)
  },[])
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
