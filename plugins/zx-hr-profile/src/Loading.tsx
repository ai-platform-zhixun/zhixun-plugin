import { useEffect, useState, type ReactNode } from 'react'
import { I } from './Charts'
import brand from './brand.png'

export function Loading({ inline = false, announce = true }: { inline?: boolean; announce?: boolean }) {
  return (
    <span className="hr-loading" data-inline={inline} role={announce ? 'status' : undefined}>
      <img src={brand} alt="" width={inline ? 22 : 54} height={inline ? 22 : 54} />
      <span>智能生成中……</span>
    </span>
  )
}

// Mount at the destination. Closing a dialog or changing scope releases its timer.
export function Generation({children,delay=720}:{children:ReactNode;delay?:number}){
  const [ready,finish]=useState(false)
  useEffect(()=>{
    if(!delay)return
    const handle=window.setTimeout(()=>finish(true),delay)
    return ()=>window.clearTimeout(handle)
  },[delay])
  return ready||!delay?<>{children}</>:<div className="hr-generating" aria-busy="true"><Loading inline/></div>
}

export function LoadingPage({ back, origin = '首页' }: { back: () => void; origin?: string }) {
  return (
    <section className="hr-container hr-loading-page">
      <button className="hr-loading-back" onClick={back}>
        <I k="back" s={16} />
        返回{origin}
      </button>
      <Loading />
    </section>
  )
}
