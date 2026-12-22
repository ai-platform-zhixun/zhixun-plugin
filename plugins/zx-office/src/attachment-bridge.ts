import {officeRequest} from './word-client'
import {limits} from './word-material-limits.ts'

type Content={kind:'pdf';data:Uint8Array;missingFonts?:string[]}|{kind:'text';text:string}|{kind:'image';url:string}|{kind:'unavailable';message:string}
export type PanelPreview={open(panel:string,name:string,read:(signal:AbortSignal)=>Promise<Content>):()=>void}

async function resolveContent(name:string,input:unknown,signal:AbortSignal):Promise<Content>{
  signal.throwIfAborted()
  if(input&&typeof input==='object'){
    if('text' in input&&typeof input.text==='string'&&input.text.length<=limits.chars)return {kind:'text',text:input.text}
    if('image' in input&&typeof input.image==='string'&&input.image.length<=7_000_000&&
      /^data:image\/(?:png|jpeg|gif|webp);base64,/.test(input.image))return {kind:'image',url:input.image}
    if('data' in input&&input.data instanceof ArrayBuffer&&input.data.byteLength&&input.data.byteLength<=limits.bytes){
      const extension=name.split('.').pop()!.toLowerCase()
      const data=new Uint8Array(input.data)
      if(extension==='txt')return {kind:'text',text:new TextDecoder('utf-8',{fatal:true}).decode(data)}
      if(extension==='pdf')return {kind:'pdf',data}
      if(/^(docx?|pptx?|xlsx?)$/.test(extension)){
        let raw=''
        for(let i=0;i<data.length;i+=32768)raw+=String.fromCharCode(...data.subarray(i,i+32768))
        const result=await officeRequest<{pdf:string;missingFonts:string[]}>({op:'renderAttachment',extension,content:btoa(raw)},signal)
        return {kind:'pdf',data:Uint8Array.from(atob(result.pdf),c=>c.charCodeAt(0)),missingFonts:result.missingFonts}
      }
    }
  }
  return {kind:'unavailable',message:'附件无法预览，请检查原件后重新添加。'}
}

// A channel represents one explicit click. Closing the host preview also cancels its conversion.
export function openAttachment(service:PanelPreview,name:string,port:MessagePort){
  const input=Promise.withResolvers<unknown>()
  let task:Promise<Content>|undefined
  let close:()=>void
  const timer=setTimeout(()=>input.resolve(undefined),15000)
  const release=()=>{clearTimeout(timer);input.resolve(undefined);port.close()}
  try{
    close=service.open('zx-office',name,signal=>{
      signal.addEventListener('abort',release,{once:true})
      return task??=input.promise.then(value=>resolveContent(name,value,signal))
    })
  }catch(error){release();throw error}
  port.onmessage=({data})=>{
    clearTimeout(timer)
    if(data===null){release();close()}
    else input.resolve(data)
  }
  return ()=>{release();close()}
}
