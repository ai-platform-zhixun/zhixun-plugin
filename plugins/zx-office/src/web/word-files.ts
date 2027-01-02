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

export function slidePicture(args:unknown[]){
  if(args.length!==1||!args[0]||typeof args[0]!=='object')return false
  const op=args[0] as Record<string,unknown>
  const {slideIndex,naturalPx,fitWidthPx,ext,base64}=op
  if(Object.keys(op).length!==5||typeof slideIndex!=='number'||!Number.isInteger(slideIndex)||slideIndex<0||
    typeof fitWidthPx!=='number'||!Number.isFinite(fitWidthPx)||fitWidthPx<1||fitWidthPx>16000||
    !naturalPx||typeof naturalPx!=='object'||typeof ext!=='string'||!['png','jpg','gif'].includes(ext)||
    typeof base64!=='string'||base64.length>Math.ceil(maxImageBytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return false
  const {width,height}=naturalPx as Record<string,number>
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>24000000)return false
  try{imageMime('picture.'+ext,Buffer.from(base64,'base64'));return true}catch{return false}
}

// The native slide registry indexes the entire URL, including the encoded MIME.
// Never send unrelated editor query parameters to the internal engine.
export function slideMediaQuery(path:string,query:URLSearchParams){
  if(!path.startsWith('/__slidemedia://archive/'))return ''
  const types=query.getAll('mime')
  if(types.length!==1||!/^image\/[a-z0-9.+-]{1,64}$/i.test(types[0]))return ''
  return '?mime='+encodeURIComponent(types[0])
}
