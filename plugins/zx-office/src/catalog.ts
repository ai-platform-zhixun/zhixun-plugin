import {createHash, randomBytes} from 'node:crypto'
import {readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {join,win32,basename,dirname} from 'node:path'

const sources = [
  ['docs','recent.json','.docx',100],
  ['sheets','zx-sheets-recent.json','.xlsx',50],
  ['slides','slides-recent.json','.pptx',10],
] as const
type Kind=typeof sources[number][0]
const orderFile='zx-office-order.json'
const visitsFile='zx-word-visits.json'
const keyOf=(path:string,recovery=false)=>createHash('sha256').update(String(recovery)+path).digest('hex')
const canonical=(path:string)=>win32.normalize(path).toLowerCase()
function readList(file:string){
  try{
    const rows:unknown=JSON.parse(readFileSync(file,'utf8'))
    return Array.isArray(rows)?rows.filter((x):x is string=>typeof x==='string'):[]
  }catch{return []}
}
function kindOf(path:string){
  if(!/^[a-z]:[\\/]/i.test(path)||path.includes('\0'))return
  return sources.find(([, ,ext])=>win32.extname(path).toLowerCase()===ext)?.[0]
}
function entry(path:string,kind:Kind,recovery=false,key=keyOf(path,recovery)){
  return {key,kind,recovery,name:win32.basename(path),folder:win32.dirname(path)}
}

// The separate engines remain authoritative. Only the order of known files
// is shared. Never stat an external path or infer open time from modified time.
export function catalog(profile:string){
  const rank=new Map(readList(join(profile,orderFile)).map((key,i)=>[key,i]))
  const visits=new Map<string,number>()
  for(const row of readList(join(profile,visitsFile))){
    const [id,time]=row.split(':')
    if(/^\d{13}$/.test(time)&&Number(time)<=Date.now())visits.set(id,Number(time))
  }
  const seen=new Set<string>()
  const groups=sources.map(([kind,file,,max])=>readList(join(profile,file))
    .filter(path=>kindOf(path)===kind).slice(0,max).map(path=>entry(path,kind)))
  const files:{row:ReturnType<typeof entry>;id:string;rank:number}[]=[]
  for(let i=0;i<Math.max(...groups.map(rows=>rows.length));i++){
    for(const rows of groups){
      const row=rows[i]
      if(!row)continue
      const path=canonical(win32.join(row.folder,row.name))
      if(seen.has(path))continue
      seen.add(path)
      // The order and visit ledgers share the same canonical key. Hash it once, outside the sort.
      const id=keyOf(path)
      files.push({row,id,rank:rank.get(id)??Infinity})
    }
  }
  files.sort((a,b)=>a.rank-b.rank)
  const recoveries=readList(join(profile,'sheets-autosave','unsaved-new.json'))
    .filter(path=>kindOf(path)==='sheets').map(path=>entry(path,'sheets',true))
  return [...recoveries,...files.map(({row,id})=>{
    const visitedAt=visits.get(id)
    return visitedAt?{...row,visitedAt}:row
  })]
}
export function noteRecent(profile:string,path:string){
  const kind=kindOf(path)
  if(!kind)return
  const file=join(profile,orderFile)
  const id=keyOf(canonical(path))
  const temp=file+'.'+process.pid+'.tmp'
  try{
    if(kind==='docs'){
      const visits=join(profile,visitsFile)
      const others=readList(visits).filter(row=>!row.startsWith(id+':'))
      writeFileSync(temp,JSON.stringify([id+':'+Date.now(),...others].slice(0,100)))
      renameSync(temp,visits)
    }
    const order=readList(file)
    if(order[0]===id)return
    writeFileSync(temp,JSON.stringify([id,...order.filter(x=>x!==id)].slice(0,160)))
    renameSync(temp,file)
  }catch{
    try{unlinkSync(temp)}catch{}
    console.warn('Office recent order unavailable')
  }
}

// A new selection grants one short-lived open, scoped to its editor.
// An obsolete or forged key must never fall back to a user-supplied path.
let choice:{key:string;kind:Kind;path:string;expires:number}|undefined
export function chooseFile(path:string,profile?:string){
  const kind=kindOf(path)
  if(!kind)throw Error('请选择本地 DOCX、XLSX 或 PPTX 文件。')
  const key=randomBytes(32).toString('hex')
  choice={key,kind,path,expires:Date.now()+300000}
  if(profile){
    // Keep a short-lived read grant separate from the single-use edit grant.
    try{writeFileSync(join(profile,'zx-preview-grant.json'),JSON.stringify({
      expires:choice.expires,id:keyOf(key+canonical(path))
    }))}catch{ /* A read-only profile can still open the native editor. */ }
  }
  return entry(path,kind,false,key)
}
export function previewPath(profile:string,file:{key:string;kind:Kind;folder:string;name:string}){
  const {kind,key}=file
  const recent=catalog(profile).find(row=>!row.recovery&&row.kind===kind&&row.key===key)
  if(recent)return win32.join(recent.folder,recent.name)
  if(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&typeof file.name==='string'&&typeof file.folder==='string'){
    const path=win32.join(file.folder,file.name)
    if(kindOf(path)===kind&&kind){
      const grant=JSON.parse(readFileSync(join(profile,'zx-preview-grant.json'),'utf8'))
      if(grant.expires>Date.now()&&grant.id===keyOf(key+canonical(path)))return path
    }
  }
  throw Error('请重新选择文件。')
}
export function resolveFile(profile:string,kind:Kind,key:string){
  if(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)){
    const token=join(profile,'zx-resume-'+kind+'.json')
    let grant
    try{grant=JSON.parse(readFileSync(token,'utf8'))}catch{/* No pending history request. */}
    if(grant?.key===key){
      unlinkSync(token)
      if(grant.expires>Date.now()&&typeof grant.path==='string'&&kindOf(grant.path)===kind)return grant.path as string
      throw Error('打开会话的请求已过期，请重新搜索。')
    }
  }
  if(choice && choice.key===key && choice.kind===kind && choice.expires>Date.now()){
    const path=choice.path
    choice=undefined
    return path
  }
  if(kind!=='docs'&&typeof key==='string'&&/^[0-9a-f]{64}$/.test(key)){
    const token=join(profile,'deliveries','open-'+kind+'.json')
    let grant
    try{grant=JSON.parse(readFileSync(token,'utf8'))}catch{ /* No pending handoff. */ }
    if(grant?.key===key&&grant.expires>Date.now()&&typeof grant.file==='string'&&
       /^[0-9a-f]{64}$/.test(grant.folder)&&!/[\\/:]/.test(grant.file)&&
       grant.file.endsWith(kind==='sheets'?'.xlsx':'.pptx')){
      unlinkSync(token)
      return join(profile,'deliveries',grant.folder,grant.file)
    }
  }
  const row=catalog(profile).find(row=>!row.recovery&&row.kind===kind&&row.key===key)
  if(!row)throw Error('文件列表已更新，请返回首页重新选择。')
  return win32.join(row.folder,row.name)
}

function publishGrant(file:string,target:{path:string}|{folder:string;file:string}){
  const key=randomBytes(32).toString('hex')
  const temp=file+'.'+key
  try{
    writeFileSync(temp,JSON.stringify({key,...target,expires:Date.now()+60000}),{flag:'wx'})
    renameSync(temp,file)
  }finally{try{unlinkSync(temp)}catch{/* Published atomically. */}}
  return key
}

/** A history item can outlive the recent-files list. Only the host resolves its path. */
export function grantHistory(profile:string,kind:Kind,path:string){
  if(kindOf(path)!==kind)throw Error('文件类型已变化，请重新选择。')
  return publishGrant(join(profile,'zx-resume-'+kind+'.json'),{path})
}

/** The isolated renderer can redeem a single host-issued copy, never pass a path. */
export function grantCopy(profile:string,kind:'sheets'|'slides',file:string){
  const folder=basename(dirname(file))
  if(!/^[0-9a-f]{64}$/.test(folder)||dirname(dirname(file))!==join(profile,'deliveries')||
     !file.endsWith(kind==='sheets'?'.xlsx':'.pptx'))throw Error('成果副本位置无效。')
  const dest=join(profile,'deliveries','open-'+kind+'.json')
  const key=publishGrant(dest,{folder,file:basename(file)})
  return {key,kind}
}
