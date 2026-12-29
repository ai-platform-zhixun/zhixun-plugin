import {createContext,useContext,useState,type CSSProperties,type ReactNode} from 'react'
import {readZoom,rememberZoom,stepZoom,zoomSteps} from './workbench-zoom'

const ZoomState=createContext<{value:number;select:(percent:number)=>void}|null>(null)

export function WorkbenchViewport({children,dark}:{children:ReactNode;dark:boolean}){
  const [value,set]=useState(()=>readZoom())
  function select(percent:number){
    if(!zoomSteps.includes(percent))return
    set(percent)
    rememberZoom(percent)
  }
  const style={zoom:value/100,'--hr-zoom':value/100} as CSSProperties
  return <ZoomState.Provider value={{value,select}}>
    <div className="zx-hr" data-dark={dark} style={style}>{children}</div>
  </ZoomState.Provider>
}

export function WorkbenchZoom(){
  const state=useContext(ZoomState)
  if(!state)return null
  const {value,select}=state
  const button=(direction:-1|1)=>{
    const next=stepZoom(value,direction)
    const label=direction===-1?'缩小人力工作台':'放大人力工作台'
    return <button type="button" disabled={value===next} title={label} aria-label={label} onClick={()=>select(next)}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d={direction===1?'M2 8h12M8 2v12':'M2 8h12'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none"/>
      </svg>
    </button>
  }
  return <div className="hr-zoom" role="group" aria-label="人力工作台缩放">
    {button(-1)}
    <label>
      <select aria-label="人力工作台缩放比例" title="选择缩放比例，100% 恢复原始大小"
        value={value} onChange={e=>select(Number(e.currentTarget.value))}>
        {zoomSteps.map(n=><option key={n} value={n}>{n}%</option>)}
      </select>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    </label>
    {button(1)}
  </div>
}
