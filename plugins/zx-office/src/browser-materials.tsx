import {GenerationWait} from './generation-wait.tsx'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Card} from './attachment-preview.ts'
import type {Material} from './word-evidence.ts'

type Item={name:string;digest:string;file?:File}
type Preview={path:string;name:string;material?:Material;failure?:boolean}
type Access={
  active:boolean
  items:Item[]
  read:(source:Item)=>Promise<Material>
  add:(files:File[])=>Promise<void>
  blocked:boolean
  tell:(message:string)=>void
}

function Body({preview,close}:{preview:Preview;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const {material,name,failure}=preview
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={dialog} aria-label="附件正文" className="zx-material-reader" onCancel={close}>
    <header><strong title={name}>{name}</strong><span>只读正文</span>
      <button type="button" onClick={close}>关闭</button></header>
    <article tabIndex={0}>
      {failure?<p role="alert">材料已不可用或内容已变化，请重新添加。</p>:
        material?material.pieces.map(piece=><div key={piece.id}>
          <small>{piece.location}</small><p>{piece.text}</p>
        </div>):<GenerationWait detail="正在读取正文"/>}
    </article>
  </dialog>
}

// Each preview needs a File still held by this editor. A history card is not
// a file grant. Closing or switching invalidates any outstanding read.
export function useBrowserMaterials({active,items,read,add,blocked,tell}:Access){
  const picker=useRef<HTMLInputElement>(null)
  const [preview,setPreview]=useState<Preview>()
  const current=useRef<Preview|undefined>(undefined)
  function dismiss(path?:string){
    if(!current.current||path&&path!==current.current.path)return
    current.current=undefined
    setPreview(undefined)
  }
  function previewButton(card:Card){
    if(!active)return null
    async function open(){
      if(blocked){tell('仅读选区时不读取附件。');return}
      const next={path:card.path,name:card.name}
      current.current=next
      setPreview(next)
      try{
        const source=items.find(item=>'word:'+item.digest===card.path)
        if(!source?.file)throw Error('需要重新选择材料。')
        const material=await read(source)
        if(current.current===next)setPreview({...next,material})
      }catch{
        if(current.current===next)setPreview({...next,failure:true})
      }
    }
    return <button type="button" className="zx-attachment-open" aria-label={'预览 '+card.name}
      onMouseDown={event=>event.preventDefault()} onClick={()=>void open()}/>
  }
  const view=active&&createPortal(<>
    <input type="file" hidden multiple accept=".txt,.docx" ref={picker} aria-label="选择写作材料"
      onChange={event=>{
        const files=Array.from(event.currentTarget.files??[])
        event.currentTarget.value=''
        void add(files)
      }}/>
    {preview&&<Body preview={preview} close={()=>dismiss()}/>}
  </>,document.body)
  return {view,previewButton,dismiss,pick:()=>picker.current?.click()}
}
