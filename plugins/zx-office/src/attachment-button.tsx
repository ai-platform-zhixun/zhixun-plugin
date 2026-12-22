import {useEffect,useRef} from 'react'
import type {Card} from './attachment-preview.ts'

// An individual click owns its reply channel. Late reads cannot update a newer preview.
export function useAttachmentPreview(read:(card:Card,image?:string)=>Promise<{data:ArrayBuffer}|{text:string}|{image:string}>,
  blocked?:()=>void){
  const preview=useRef<{path:string;port:MessagePort}>()
  function dismiss(path?:string){
    const current=preview.current
    if(!current||(path&&path!==current.path))return
    current.port.postMessage(null)
    current.port.close()
    preview.current=undefined
  }
  useEffect(()=>()=>dismiss(),[])
  function previewButton(card:Card,image?:string){
    const host=new URL(location.href).searchParams.get('zxHost')
    if(!host||window===parent)return null
    function open(){
      if(blocked){blocked();return}
      dismiss()
      const {port1,port2}=new MessageChannel()
      preview.current={path:card.path,port:port1}
      parent.postMessage({type:'zx-office:preview',name:card.name},host!,[port2])
      void read(card,image)
        .then(content=>port1.postMessage(content,'data' in content?[content.data]:[]))
        .catch(()=>port1.postMessage({error:true}))
    }
    return <button type="button" className="zx-attachment-open" aria-label={'预览 '+card.name}
      onMouseDown={event=>event.preventDefault()} onClick={open}/>
  }
  return {previewButton,dismiss}
}
