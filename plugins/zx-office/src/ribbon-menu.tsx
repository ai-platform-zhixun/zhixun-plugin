import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const modes = [
  ['full','标准工具栏'],
  ['compact','紧凑工具栏'],
  ['collapsed','折叠工具栏'],
] as const
type Density = typeof modes[number][0]
type Ribbon = { density:Density; toggle():void; toggleCompact():void }

// The editor's loopback port changes on restart. Seed its native preference
// from the desktop profile once, before the editor mounts its ribbon.
const params = new URLSearchParams(location.search)
const origin = params.get('zxHost')
const initial = params.get('zxDensity')
const storage = new Map([
  ['/docs/','aidocs.ribbonCollapsed'],
  ['/sheets/','ai-sheets-ribbon-collapsed'],
  ['/slides/','ai-slides-ribbon-collapsed'],
]).get(location.pathname)
if (storage && initial && modes.some(([value])=>value===initial)) {
  try { localStorage.setItem(storage,initial) } catch { /* Session-only storage. */ }
}

export function ZxBack(){
  return <span className="zx-back" onDoubleClick={e=>e.stopPropagation()}>
    <button type="button" title="返回文档首页" aria-label="返回文档首页"
      onClick={()=>{if(origin)window.parent.postMessage({type:'zx-office:home'},origin)}}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  </span>
}

export function ZxRibbonMenu({ribbon}:{ribbon:Ribbon}) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [position,show] = useState<{top:number;right:number} | null>(null)
  const active = modes.findIndex(([value])=>value===ribbon.density)
  useEffect(()=>{
    if (origin && window.parent!==window) {
      window.parent.postMessage({type:'zx-office:density',density:ribbon.density},origin)
    }
    show(null)
  },[ribbon.density])
  useEffect(()=>{
    if (!position) return
    const close = ()=>show(null)
    const outside = (e:Event)=>{
      const node = e.target as Node
      if (!button.current?.contains(node) && !menu.current?.contains(node)) close()
    }
    const keys = (event:KeyboardEvent)=>{
      const items = menu.current?.querySelectorAll('button')
      if (!items) return
      const index = Array.from(items).findIndex(item=>item===document.activeElement)
      switch(event.key){
        case 'Escape': close(); button.current?.focus(); break
        case 'Home': items[0].focus(); break
        case 'End': items[items.length-1].focus(); break
        case 'ArrowDown': items[(index+1)%items.length].focus(); break
        case 'ArrowUp': items[(index+items.length-1)%items.length].focus(); break
        case 'Tab': close(); button.current?.focus(); return
        default: return
      }
      event.preventDefault()
      event.stopPropagation()
    }
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus({preventScroll:true})
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',keys,true)
    window.addEventListener('blur',close)
    window.addEventListener('resize',close)
    return ()=>{
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('keydown',keys,true)
      window.removeEventListener('blur',close)
      window.removeEventListener('resize',close)
    }
  },[position])
  function choose(value:Density){
    show(null)
    button.current?.focus({preventScroll:true})
    if(value===ribbon.density)return
    if(value==='compact'||(value==='full'&&ribbon.density==='compact'))ribbon.toggleCompact()
    else ribbon.toggle()
  }
  return <span className="zx-ribbon-control" onDoubleClick={e=>e.stopPropagation()}>
    <button type="button" className="zx-ribbon-toggle" ref={button}
      aria-label="工具栏显示方式" aria-haspopup="menu" aria-expanded={!!position}
      title={'工具栏显示方式 · '+modes[active][1]} onClick={e=>{
        const rect=e.currentTarget.getBoundingClientRect()
        show(position?null:{top:rect.bottom+5,right:Math.max(6,innerWidth-rect.right)})
      }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m3.5 6 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
    {position&&createPortal(<div role="menu" className="zx-ribbon-menu" ref={menu}
        aria-label="工具栏显示方式" style={position}>
      {modes.map(([value,label],index)=><button key={value} type="button" role="menuitemradio"
        tabIndex={index===active?0:-1} aria-checked={index===active} aria-label={label} onClick={()=>choose(value)}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          {index===active&&<path d="m3 8 3.4 3.4L13 4.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>}
        </svg>
        {label}
        <kbd>{value==='compact'?'Ctrl+Alt+K':value==='collapsed'?'Ctrl+F1':''}</kbd>
      </button>)}
    </div>,document.body)}
  </span>
}
