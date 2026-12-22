import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import {win32} from 'node:path'
import {catalog} from './catalog.ts'

const id=(path:string)=>win32.normalize(path).toLowerCase()
type Version={hash:string;stamp?:string;last?:number;changed?:boolean}
const versions=new Map<string,Version>()

export function trackDisk(path:string,bytes:string|Uint8Array){
  if(!/\.(docx|xlsx|pptx)$/i.test(path))return
  const key=id(path)
  versions.delete(key)
  versions.set(key,{hash:typeof bytes==='string'?bytes:createHash('sha256').update(bytes).digest('hex')})
  if(versions.size>180)versions.delete(versions.keys().next().value!)
}
export async function fileDigest(path:string){
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(path))hash.update(chunk)
  return hash.digest('hex')
}
export async function protectDisk(path:string){
  const version=versions.get(id(path))
  if(version&&await fileDigest(path).catch(()=>null)!==version.hash)
    throw Error('磁盘文件已变化，当前编辑已保留。请另存副本或载入新版本。')
}

// Only files opened by an editor are eligible. Do not probe caller-supplied paths.
export async function inspectDisk(profile:string,path:string){
  if(typeof path!=='string')return null
  const key=id(path)
  const version=versions.get(key)
  if(!version)return null
  try{
    const meta=await stat(path,{bigint:true})
    const stamp=[meta.ino,meta.mtimeNs,meta.ctimeNs,meta.size].join('/')
    if(version.stamp!==stamp||!version.last||Date.now()-version.last>60000){
      const hash=await fileDigest(path)
      if(versions.get(key)!==version)return null
      version.changed=hash!==version.hash
      version.stamp=stamp
      version.last=Date.now()
    }
    if(!version.changed)return null
    const item=catalog(profile).find(row=>!row.recovery&&id(win32.join(row.folder,row.name))===key)
    return {key:item?.key,stamp}
  }catch{return versions.get(key)===version?{missing:true,stamp:'missing'}:null}
}
