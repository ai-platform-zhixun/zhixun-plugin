export type WordFileAction='open'|'save-as'|'image'
export type Picture={name:string;mime:'image/png'|'image/jpeg'|'image/gif';base64:string}
export const maxImageBytes=8*1024*1024

export function wordAction(data:unknown,key:string|undefined,active:boolean):WordFileAction|undefined{
  if(!active||!key||!data||typeof data!=='object'||Object.keys(data).length!==3)return
  const {type,id,op}=data as Record<string,unknown>
  if(type==='zx-word:file'&&id===key&&(op==='open'||op==='save-as'||op==='image'))return op
}

// Undefined selects the original native implementation. Cancellation in a
// hosted editor must never fall through to a desktop file system request.
export function zxWordFile(op:WordFileAction):Promise<Picture|null>|undefined{
  const host=document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')?.content
  if(!host||window.parent===window||location.protocol!=='https:')return
  const id=new URL(location.href).searchParams.get('id')
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel()
    const close=(value:Picture|null)=>{port1.close();window.removeEventListener('pagehide',leave);resolve(value)}
    const leave=()=>close(null)
    port1.onmessage=e=>close(op==='image'?e.data:null)
    port1.onmessageerror=leave
    window.addEventListener('pagehide',leave,{once:true})
    window.parent.postMessage({type:'zx-word:file',id,op},host,[port2])
  })
}

export function imageMime(name:string,bytes:Uint8Array):Picture['mime']{
  if(!/^[^\\/\x00-\x1f]{1,155}\.(png|jpe?g|gif)$/i.test(name)||bytes.length<10||bytes.length>maxImageBytes)
    throw Error('请选择 8 MB 以内的 PNG、JPEG 或 GIF 图片。')
  const starts=(...head:number[])=>head.every((v,i)=>bytes[i]===v)
  if(/\.png$/i.test(name)&&starts(137,80,78,71,13,10,26,10))return 'image/png'
  if(/\.jpe?g$/i.test(name)&&starts(255,216,255))return 'image/jpeg'
  if(/\.gif$/i.test(name)&&(starts(71,73,70,56,55,97)||starts(71,73,70,56,57,97)))return 'image/gif'
  throw Error('图片内容与扩展名不符。')
}
