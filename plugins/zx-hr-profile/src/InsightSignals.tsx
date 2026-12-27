import { Generation } from './Loading'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Reading } from './executive-reading'
import { signalsFor, type InsightSignal } from './insight-signals'

type Open = (label:string)=>void

export function SignalDetail({signal:s,close,open}:{signal:InsightSignal;close:()=>void;open?:Open}){
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={dialog} className="signal-dialog" aria-label={s.label+'标签依据'}
    onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <article>
      <div><strong>{s.label}</strong><span data-meaning={s.meaning}>{s.meaning}</span>
        <button type="button" aria-label="关闭标签依据" onClick={close}>×</button></div>
      <Generation key={s.key}><p>{s.subject} · {s.period}</p>
      <dl>{[['实际情况',s.fact],['判断条件',s.rule],['数据来源',s.source]].map(([k,v])=>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {open&&<button type="button" onClick={()=>{close();open(s.label)}}>查看相关明细 →</button>}
      </Generation>
    </article>
  </dialog>
}

// Measure the natural row, including the profile name. Wrapping never hides a warning.
export function Tags({tags,r,id,open}:{tags?:string[];r:Reading;id?:string;open?:Open}){
  const ref=useRef<HTMLDivElement>(null)
  const [active,select]=useState<InsightSignal>()
  const items=signalsFor(r,id,tags)
  const highlights=items.filter(s=>s.meaning==='事实'||s.meaning==='达标')
  const alerts=items.filter(s=>s.meaning==='关注'||s.meaning==='预警')
  const both=!!(highlights.length&&alerts.length)
  useLayoutEffect(()=>{
    const row=ref.current
    const head=row?.closest<HTMLElement>('.rd-profile header')
    if(!head||!row||!both)return
    const measure=()=>{
      const buttons=Array.from(row.querySelectorAll<HTMLButtonElement>('.sig-items button'))
      const width=buttons.reduce((n,b)=>n+b.offsetWidth,0)+Math.max(0,buttons.length-2)*6+21
      const title=head.querySelector('h3')?.offsetWidth??0
      row.toggleAttribute('data-stacked',width+title+12>head.clientWidth)
    }
    const watch=new ResizeObserver(measure)
    watch.observe(head)
    row.querySelectorAll('.sig-items button').forEach(b=>watch.observe(b))
    measure()
    return ()=>{watch.disconnect();row.removeAttribute('data-stacked')}
  },[both,r])
  if(!items.length)return null
  const group=(list:InsightSignal[],name:string)=>list.length>0&&
    <div className="sig-group" role="group" aria-label={name}>
      <span className="sig-name" aria-hidden="true">{name}</span>
      <div className="sig-items">{list.map(s=>
        <button key={s.key} type="button" data-meaning={s.meaning} title={s.meaning+' · 查看依据'}
          aria-label={s.label+'，'+s.meaning+'，查看依据'} aria-haspopup="dialog" onClick={()=>select(s)}>
          {s.meaning==='预警'&&<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
            <path fill="currentColor" fillRule="evenodd" d="M7 2a1.15 1.15 0 0 1 2 0l6 11a1 1 0 0 1-.9 1.5H1.9A1 1 0 0 1 1 13ZM7.2 5v5h1.6V5Zm0 6.2v1.5h1.6v-1.5Z"/>
          </svg>}
          {s.label}
        </button>)}</div>
    </div>
  return <><div className="rd-tags" ref={ref}>{group(highlights,'特点')}{group(alerts,'关注')}</div>
    {active&&<SignalDetail signal={active} close={()=>select(undefined)} open={open}/>}</>
}
