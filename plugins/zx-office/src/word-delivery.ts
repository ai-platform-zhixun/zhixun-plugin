/** Resolve a declared office file through the host. Never accept a path from the page. */
import {grantCopy} from './catalog.ts'
import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { copyFile, mkdir, readFile, stat, writeFile, rm, link } from 'node:fs/promises'
import { constants } from 'node:fs'

export type DeliveryHost = {
  get(name:'sessionQuery'):{readEvent(input:object,signal:AbortSignal):Promise<{
    target:{type:string;data:{files?:{path:string}[]}};session:{cwd?:string}
  }>}
  get(name:'workspaceFiles'):{stat(scope:object,path:string,signal:AbortSignal):Promise<{absolutePath:string}>}
  get(name:'sandboxPolicy'):{workspaceRoot:string}
}
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
const exists=async(file:string)=>stat(file).then(s=>s.isFile(),(err:NodeJS.ErrnoException)=>{
  if(err.code==='ENOENT')return false
  throw err
})
async function publish(file:string,bytes:Buffer){
  const temp=file+'.'+randomUUID()
  try{
    await writeFile(temp,bytes,{flag:'wx'})
    await link(temp,file).catch((err:NodeJS.ErrnoException)=>{if(err.code!=='EEXIST')throw err})
  }finally{await rm(temp,{force:true})}
}

/** Each event has its own immutable snapshot and a separately editable copy. */
export async function delivery(host:DeliveryHost,profile:string,input:Record<string,unknown>,signal:AbortSignal){
  const {session,seq,index,op}=input
  if(typeof session!=='string'||typeof seq!=='number'||!Number.isSafeInteger(seq)||seq<0||
    typeof index!=='number'||!Number.isSafeInteger(index)||index<0)throw Error('无效的成果标识。')
  const read=await host.get('sessionQuery').readEvent({sessionId:session,seq,before:0,after:0},signal)
  const path=read.target.type==='deliverables/presented'&&read.target.data.files?.[index]?.path
  if(typeof path!=='string'||!/\.(docx|md|markdown|xlsx|pptx)$/i.test(path))return null
  const extension=path.slice(path.lastIndexOf('.')).toLowerCase()
  if(op==='source'&&extension!=='.docx')return null
  if(op==='inspect')return {name:basename(path)}
  const {absolutePath}=await host.get('workspaceFiles').stat({
    sessionId:session,workspaceRoot:read.session.cwd??host.get('sandboxPolicy').workspaceRoot
  },path,signal)
  const folder=join(profile,'deliveries',digest(JSON.stringify([session,seq,index])))
  const markdown=extension==='.md'||extension==='.markdown'
  const snapshot=join(folder,'delivery'+extension)
  const base=basename(absolutePath).replace(/\.[^.]+$/,'')
  const working=join(folder,base+'（工作副本）'+extension)
  if(!await exists(snapshot)){
    if((await stat(absolutePath)).size>(markdown?400000:64*1024*1024))throw Error('文件过大，请使用文件预览。')
    const bytes=await readFile(absolutePath,{signal})
    if(!markdown&&(bytes.length<4||bytes.readUInt32LE(0)!==0x04034b50))throw Error('无法识别办公文件。')
    await mkdir(folder,{recursive:true})
    await publish(snapshot,bytes)
  }
  if(op==='capture')return true
  signal.throwIfAborted()
  if(markdown){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await readFile(snapshot,{signal}))
    if(!text.trim()||text.length>100000||text.includes('\0'))throw Error('请使用非空、十万字以内的 UTF-8 文本。')
    return {text}
  }
  const accessCopy=(file:string)=>extension==='.docx'?{path:file}:grantCopy(profile,extension==='.xlsx'?'sheets':'slides',file)
  if(op==='source'){
    if(input.path===working)return {path:working}
    const copy=input.path
    if(typeof copy!=='string'||dirname(copy)!==folder||!/（交付版副本 [0-9a-f]{8}）\.docx$/.test(copy))return null
    return digest(await readFile(copy))===digest(await readFile(snapshot))?{path:copy}:null
  }
  if(op==='original'){
    const copy=join(folder,base+'（交付版副本 '+randomUUID().slice(0,8)+'）'+extension)
    await copyFile(snapshot,copy,constants.COPYFILE_EXCL)
    return accessCopy(copy)
  }
  if(!await exists(working))await publish(working,await readFile(snapshot))
  return {...accessCopy(working),changed:digest(await readFile(working))!==digest(await readFile(snapshot))}
}
