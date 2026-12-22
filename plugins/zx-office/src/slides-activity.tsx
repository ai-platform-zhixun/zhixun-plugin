import {useEffect,useLayoutEffect,useRef,useState,type ComponentType} from 'react'
import {elapsed,type SlideEvent,type SlideProgress} from './slides-progress.ts'

/** Tick only the current message, never the transcript or the input. */
export function useSlideActivity(progress?:SlideProgress){
  const [,tick]=useState(0)
  useEffect(()=>{
    if(!progress)return
    // Coalesce deltas received together. The clock still advances on silence.
    let frame=0
    const update=()=>{
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;tick(value=>value+1)})
    }
    const unsubscribe=progress.subscribe(update)
    const timer=setInterval(update,1000)
    update()
    return ()=>{unsubscribe();clearInterval(timer);cancelAnimationFrame(frame)}
  },[progress])
  if(!progress)return
  const now=Date.now()
  const phase=progress.phase==='制作幻灯片'&&progress.written?progress.written:progress.phase
  return {phase,duration:elapsed(now-progress.started),rows:progress.rows(now)}
}

export function ActionIcon({kind}:{kind:SlideEvent['kind']}){
  const path=kind==='edit'?'M3 17 16 4a2.83 2.83 0 0 1 4 4L7 21l-5 1zM14 6l4 4':
    kind==='done'?'m5 12 4 4L19 6':'M5 3h14q3 0 3 3v12q0 3-3 3H5q-3 0-3-3V6q0-3 3-3ZM7 8l3 3-3 3m6 1h4'
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>
}

type MarkdownView=ComponentType<{text:string}>
function SlideRow({row,Markdown}:{row:SlideEvent;Markdown:MarkdownView}){
  const [open,setOpen]=useState(false)
  const running=row.state==='running'
  const expandable=row.kind==='model'&&(running||!!row.text)
  const prefix=running?'':row.state==='error'?'失败 · ':row.state==='stopped'?'已停止 · ':
    row.kind==='model'?(row.text?'已返回':'已完成'):row.kind==='edit'&&!row.label.startsWith('已')?'已完成 · ':''
  const line=<>
    <ActionIcon kind={row.kind}/>
    <span className="zx-slide-label" title={prefix+row.label}>{prefix}<span>{row.label}</span></span>
    {row.duration&&<time>{running?'':'用时 '}{row.duration}</time>}
  </>
  if(!expandable)return <div className="zx-slide-line" data-state={row.state}>{line}</div>
  return <details className={running?'zx-slide-detail':'zx-slide-record'} data-state={row.state}
    onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="zx-slide-line">{line}</summary>
    {open&&<div className={'zx-slide-copy'+(running?' zx-slide-draft':'')} dir="auto">
      {row.text&&<Markdown text={row.text}/>}
      {running&&(row.waiting||!row.text)&&<span role="status">{row.waiting||'等待模型返回正文'}</span>}
    </div>}
  </details>
}

export function SlideDetails({rows,Markdown}:{rows:readonly SlideEvent[];Markdown:MarkdownView}){
  const box=useRef<HTMLDivElement>(null)
  const follow=useRef(true)
  useLayoutEffect(()=>{
    const el=box.current
    if(el&&follow.current&&!el.querySelector('.zx-slide-record[open]'))el.scrollTop=el.scrollHeight
  },[rows])
  return <div className="zx-slide-log" ref={box} onScroll={({currentTarget:el})=>{
    follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<=4
  }}>
    {rows.map(row=><SlideRow key={row.order} row={row} Markdown={Markdown}/>)}
  </div>
}

/** Before a deck exists, use the assistant's own typing row. */
export function SlideActivity({progress,Typing}:{progress:SlideProgress;Typing:ComponentType<{label:string}>}){
  const live=useSlideActivity(progress)!
  return <div className="zx-slide-activity">
    <span className="ai-typing-row"><ActionIcon kind="model"/><Typing label={live.phase}/>
      <time>{live.duration}</time>
    </span>
  </div>
}
