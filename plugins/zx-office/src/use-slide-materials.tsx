import {areaMaterials} from './web/suite.ts'
import {useEffect,useRef,useState} from 'react'
import {SlideMaterials} from './slide-materials.ts'

type Card={path:string;name:string;sizeBytes:number;ext:string}

export function useSlideMaterials(
  merge:(batch:{accepted:Card[];rejected:string[]})=>void,
  sent:{current:Card[]},
  notice:(text:string|null)=>void
){
  const browser=location.protocol==='https:'&&!!document.querySelector('meta[name="zx-parent"]')
  const target=document.querySelector<HTMLMetaElement>('meta[name="zx-slide-materials"]')?.content
  const active=browser&&!!target
  const [session]=useState(()=>new SlideMaterials(target?decodeURIComponent(target):''))
  const picker=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    if(!active)return
    const release=()=>session.clear()
    window.addEventListener('pagehide',release)
    return ()=>{
      window.removeEventListener('pagehide',release)
      release()
    }
  },[active,session])

  const disabled=()=>notice('请先连接智询模型再添加材料。')
  const add=async(files:File[])=>{
    if(!active)return disabled()
    if(!files.length)return
    notice(null)
    try{
      const accepted=await session.add(files)
      if(accepted.length)merge({accepted,rejected:[]})
    }catch(error){
      notice(error instanceof Error?error.message:'材料读取失败，请重新选择。')
    }
  }
  return {
    browser,
    active,
    session,
    add,
    pick:()=>active?void areaMaterials(()=>picker.current?.click(),add,notice):disabled(),
    read:async(path:string,offset:number,size:number)=>session.read(path,offset,size,sent.current.map(card=>card.path)),
    input:active?<input ref={picker} hidden type="file" aria-label="选择演示材料" accept=".txt,.docx,.pptx,.md,.markdown,.tsv,.csv,.json" multiple
      onChange={event=>{
        const files=Array.from(event.currentTarget.files??[])
        event.currentTarget.value=''
        void add(files)
      }}/>:null,
  }
}
