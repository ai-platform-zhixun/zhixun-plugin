import {scrollPixels} from './workbench-zoom'
import { useRef } from 'react'

export function coveredTop(target:HTMLElement){
  const pin=target.closest('.ep-board')?.querySelector<HTMLElement>('.ec-pin')
  if(!pin||getComputedStyle(pin).position!=='sticky')return 0
  const rect=pin.getBoundingClientRect()
  return rect.right>target.getBoundingClientRect().left?scrollPixels(pin,rect.height):0
}

export function useInsightTopic(){
  const review=useRef<HTMLElement>(null)
  function choose(id:number,evidence?:'structure'|'staffing'|'capability'){
    const chapter=review.current?.querySelector<HTMLElement>('[data-topic="'+id+'"]')
    const target=evidence?chapter?.querySelector<HTMLElement>('[data-evidence="'+evidence+'"]')??chapter:chapter
    const host=target?.closest('.v2-main')
    if(!target||!host)return
    host.scrollTop+=scrollPixels(host,target.getBoundingClientRect().top-host.getBoundingClientRect().top)-coveredTop(target)-12
    target.focus({preventScroll:true})
  }
  return {review,choose}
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
