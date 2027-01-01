import {createHash} from 'node:crypto'
import {imageMime,maxImageBytes} from './word-files.ts'

export type AreaEntry={id:string;name:string;version:number;bytes:number;digest:string;modified:number}
// One instance per isolated employee workspace. Only the host owns transport
// and credentials. Neither URLs nor storage keys are accepted from the UI.
export type FileRequest=(path:string,init?:RequestInit,raw?:boolean)=>Promise<unknown>
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const types={docx:'docs',xlsx:'sheets',pptx:'slides'} as const
const isImage=(name:string)=>/\.(png|jpe?g|gif)$/i.test(name)
const validId=(id:string)=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)

export function javaArea(call:FileRequest){
  const bindings=new Map<string,AreaEntry>(),keys=new Map<string,string>()
  const list=async()=>await call('area') as AreaEntry[]
  function bind(key:string,item:AreaEntry){
    bindings.set(key,item)
    keys.set(item.id,key)
  }
  async function catalog(){
    return (await list()).flatMap(item=>{
      const ext=item.name.split('.').pop()!.toLowerCase()
      if(!validId(item.id)||!Object.hasOwn(types,ext))return []
      return [{key:keys.get(item.id)??item.id+'.'+ext,areaId:item.id,version:item.version,bytes:item.bytes,
        kind:types[ext as keyof typeof types],name:item.name,folder:'智询文件区',recovery:false,visitedAt:item.modified}]
    })
  }
  async function images(){
    return (await list()).filter(item=>validId(item.id)&&isImage(item.name)&&item.bytes<=maxImageBytes)
      .map(({id,name,version})=>({id,name,version}))
  }
  async function fetchSource(id:string,version:number,allowed:()=>boolean,image=false){
    if(!validId(id)||!Number.isSafeInteger(version)||version<1||!allowed())throw Error('文件编号无效')
    const item=(await list()).find(row=>row.id===id)
    if(!item||item.version!==version||isImage(item.name)!==image||!allowed()||
      item.bytes>(image?maxImageBytes:16*1024*1024))throw Error('文件版本变化，请刷新')
    const {objectPath}=await call('area/reference?id='+id+'&version='+version) as {objectPath:string}
    if(!allowed())throw Error('授权失效')
    const bytes=await call('download?object_path='+encodeURIComponent(objectPath),{},true)
    if(!Buffer.isBuffer(bytes)||bytes.length!==item.bytes||sha(bytes)!==item.digest||!allowed())throw Error('文件内容未通过核验')
    if(image)imageMime(item.name,bytes)
    return {item,bytes}
  }
  async function create(bytes:Buffer,name:string,allowed:()=>boolean,image=false,recoveryId?:string){
    if(!allowed())throw Error('文件区授权已失效')
    const form=new FormData()
    const type=image?imageMime(name,bytes):'application/vnd.openxmlformats-officedocument.'+
      (/\.xlsx$/i.test(name)?'spreadsheetml.sheet':/\.pptx$/i.test(name)?'presentationml.presentation':'wordprocessingml.document')
    form.set('file',new Blob([new Uint8Array(bytes)],{type}),name)
    const uploaded=await call(image?'upload-image':'upload-document',{method:'POST',body:form}) as {objectPath:string}
    if(!allowed())throw Error('文件区授权已失效')
    const item=await call('area/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:uploaded.objectPath,recoveryId})}) as AreaEntry
    if(!allowed()||!validId(item.id)||item.name!==name||item.digest!==sha(bytes))throw Error('文件入库核验失败')
    return item
  }
  async function commit(key:string,bytes:Buffer,allowed:()=>boolean){
    const base=bindings.get(key)
    if(!base||!allowed())throw Error('工作副本尚未绑定文件区')
    const digest=sha(bytes)
    if(digest===base.digest)return
    const requestId=sha(Buffer.from(base.id+':'+base.version+':'+digest))
    const query='?id='+base.id+'&version='+base.version+'&requestId='+requestId
    type Receipt={item:AreaEntry;accepted:boolean}
    let result:Receipt
    try{
      result=await call('area/commit'+query,{
        method:'POST',body:new Uint8Array(bytes),headers:{'Content-Type':'application/octet-stream'}
      }) as Receipt
    }catch{
      if(!allowed())throw Error('授权失效，请重新打开文件区核对版本')
      const receipt=await call('area/status'+query).catch(()=>null) as Receipt|null
      if(!receipt?.accepted)throw Error('未能确认保存结果，请保留修改并重试。')
      result=receipt
    }
    if(!allowed())throw Error('授权失效，请重新打开文件区核对版本')
    if(!result.accepted||result.item.digest!==digest||result.item.id!==base.id||
       result.item.version!==base.version+1)throw Error('保存冲突，请保留当前修改')
    bind(key,result.item)
  }
  return {bound:(key:string)=>bindings.has(key),bind,catalog,images,fetchSource,create,commit}
}
