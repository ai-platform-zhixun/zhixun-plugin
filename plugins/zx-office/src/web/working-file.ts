import {saveName} from './save-as.ts'
import {createHash,randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import {link,lstat,mkdir,readdir,open,readFile,rename,rm,unlink,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {target,type Kind} from './access.ts'

type Row={key:string;name:string;kind:Kind}
type Store=(bytes:Buffer,name:string,authorized:()=>boolean)=>Promise<Row>
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const missing=(error:unknown)=>(error as NodeJS.ErrnoException)?.code==='ENOENT'

// A working copy can be replaced while the editor stays open. Never follow a
// link introduced at the document path or hand its contents to a renderer.
export async function documentBytes(file:string,limit=128*1024*1024){
  // Windows lacks O_NOFOLLOW. Match the opened file to the non-link directory entry before reading.
  const before=process.platform==='win32'?await lstat(file,{bigint:true}):undefined
  if(before&&!before.isFile())throw Error('文档不可用。')
  const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=await handle.stat({bigint:true})
    if(before&&(stat.ino!==before.ino||stat.dev!==before.dev))throw Error('文档已被替换。')
    if(!stat.isFile()||stat.nlink!==1n||stat.size>limit)throw Error('文档不可用。')
    return await handle.readFile()
  }finally{await handle.close()}
}

// During publication the prior file is parked in its own directory. If the
// service stopped at that point, recover it without replacing any later file.
export async function recoverPublication(dir:string,id:string){
  const prior=join(dir,'.prior'),file=join(dir,id),next=join(dir,'.next')
  const metadata=async(path:string)=>lstat(path,{bigint:true}).catch(error=>{
    if(!missing(error))throw error
    return undefined
  })
  const staged=await metadata(next)
  if(staged){
    const current=await metadata(file)
    if(current&&staged.isFile()&&staged.ino===current.ino&&staged.dev===current.dev){
      await unlink(prior).catch(error=>{if(!missing(error))throw error})
      await unlink(next)
      return
    }
    // The replacement was not published. Keep the interrupted bytes private
    // and recover the last acknowledged version.
    await rename(next,join(dir,'.interrupted-'+randomUUID()))
  }
  try{await link(prior,file)}
  catch(error){
    if(missing(error))return
    if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error
    const [old,now]=await Promise.all([lstat(prior,{bigint:true}),lstat(file,{bigint:true})])
    if(old.ino!==now.ino||old.dev!==now.dev)return
  }
  await unlink(prior)
}

type Restore=(bytes:Buffer,name:string,key:string,temp:string)=>Promise<unknown>

async function finishEdit(dir:string,id:string,entry:string,restore:Restore){
  const temp=join(dir,entry),draft=join(temp,'.draft')
  const folder=await lstat(draft).catch(error=>{if(!missing(error))throw error})
  if(folder&&!folder.isDirectory())throw Error('恢复目录异常。')
  if(folder){
    const bytes=await documentBytes(join(draft,id)).catch(error=>{if(!missing(error))throw error})
    if(bytes){
      const row:Row=JSON.parse((await documentBytes(join(dir,'meta.json'),65536)).toString())
      if(row.key!==id||!target('/'+row.kind+'/',id))throw Error('恢复文件不匹配。')
      const uuid=entry.slice('.editing-'.length)
      const name=row.name.slice(0,-5).slice(0,120)+'-恢复-'+uuid.slice(0,8)+id.slice(-5)
      await restore(bytes,name,uuid+id.slice(-5),temp)
    }
  }
  await rm(temp,{recursive:true,force:true})
}

// Called only at startup before accepting new sockets. Legacy temp directories
// without our per-edit UUID are left alone.
export async function recoverEdits(dir:string,id:string,restore:Restore){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    if(entry.isDirectory()&&/^\.editing-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(entry.name))
      await finishEdit(dir,id,entry.name,restore)
  }
}

export async function workingFile(files:string,id:string,authorized:()=>boolean,store:Store,restore:Restore,
  commit?:(key:string,bytes:Buffer,allowed:()=>boolean)=>Promise<void>){
  const directory=join(files,id)
  const row:Row=JSON.parse(await readFile(join(directory,'meta.json'),'utf8'))
  if(row.key!==id||!target('/'+row.kind+'/',id)||!authorized())throw Error('文档不可用。')
  const source=join(directory,id),initial=await documentBytes(source)
  const entry='.editing-'+randomUUID(),temp=join(directory,entry),path=join(temp,id),draft=join(temp,'.draft')
  await mkdir(temp,{mode:0o700})
  try{
    await mkdir(draft,{mode:0o700})
    await writeFile(path,initial,{mode:0o600,flag:'wx'})
  }
  catch(error){await rm(temp,{recursive:true,force:true});throw error}
  let baseline=digest(initial),copy:Row|undefined,closed=false
  let pending=Promise.resolve()
  let fork:{request:string;name:string;published?:Row}|undefined
  const allowed=()=>!closed&&authorized()
  function check(){if(!allowed())throw Error('文档连接已关闭。')}
  const destination=()=>copy?join(files,copy.key,copy.key):source
  const name=row.name.slice(0,-5).slice(0,120)
  let cached:{path:string;stamp:string;hash:string;time:number}|undefined

  async function inspect(){
    await pending
    check()
    const file=destination()
    try{
      const meta=await lstat(file,{bigint:true})
      const stamp=[meta.ino,meta.mtimeNs,meta.ctimeNs,meta.size].join('/')
      if(!cached||cached.path!==file||cached.stamp!==stamp||Date.now()-cached.time>60000){
        cached={path:file,stamp,hash:digest(await documentBytes(file)),time:Date.now()}
      }
      if(!copy&&cached.hash===baseline)return null
      const missing=copy&&!await lstat(source).then(s=>s.isFile(),()=>false)
      return {key:missing?undefined:id,stamp,copy,missing:!!missing,changed:cached.hash!==baseline}
    }catch{return {stamp:'missing',missing:true,copy,changed:true}}
  }

  async function replace(file:string,bytes:Buffer){
    // Never rename over a concurrent replacement. Verify the displaced file
    // itself and exclusively link the new bytes into the vacant name.
    const dir=join(files,copy?.key??id)
    const prior=join(dir,'.prior'),next=join(dir,'.next')
    const current=await documentBytes(file).catch(()=>null)
    if(!current||digest(current)!==baseline||await lstat(prior).then(()=>true,()=>false))return false
    const handle=await open(next,'wx',0o600)
    try{
      try{await handle.writeFile(bytes);await handle.sync()}finally{await handle.close()}
      check()
      try{await rename(file,prior)}catch(error){if(missing(error))return false;throw error}
      let installed=false
      try{
        const parked=await documentBytes(prior).catch(()=>null)
        if(!parked||digest(parked)!==baseline)return false
        check()
        if(commit){await commit(copy?.key??id,bytes,allowed);check()}
        try{await link(next,file)}
        catch(error){if((error as NodeJS.ErrnoException).code==='EEXIST')return false;throw error}
        installed=true
        await unlink(prior)
        return true
      }finally{
        if(!installed){
          await rm(next,{force:true})
          await recoverPublication(dir,copy?.key??id)
        }
      }
    }finally{await rm(next,{force:true})}
  }
  async function resetDraft(reopen:boolean){
    const old=join(temp,'.cleared-'+randomUUID())
    await rename(draft,old)
    if(reopen)await mkdir(draft,{mode:0o700})
    await rm(old,{recursive:true,force:true})
  }
  function discard(){
    return serialize(async()=>{check();await resetDraft(false)})
  }
  async function publishOnce(){
    check()
    const bytes=await documentBytes(path)
    check()
    if(fork&&!fork.published){
      const saved=await store(bytes,fork.name,allowed)
      fork.published=saved
      copy={key:saved.key,name:saved.name,kind:saved.kind}
    }else if(!await replace(destination(),bytes)){
      check()
      const saved=await store(bytes,name+'-另存-'+Date.now()+id.slice(-5),allowed)
      copy={key:saved.key,name:saved.name,kind:saved.kind}
    }
    baseline=digest(bytes)
    cached=undefined
    await resetDraft(true)
  }
  function serialize<T>(run:()=>Promise<T>){
    const result=pending.then(run)
    pending=result.then(()=>{},()=>{})
    return result
  }
  function publish(){return serialize(publishOnce)}

  // A reservation belongs to this live editor only. Publish the first save
  // directly to a new id, never to the previously published working file.
  function saveAs({op,request,name}:Record<string,unknown>){
    return serialize(async()=>{
      check()
      if(typeof request!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(request))throw Error('无效请求。')
      if(op==='begin'){
        if(fork||typeof name!=='string'||saveName(row.kind,name)!==name||
          [row.name,copy?.name].some(value=>value?.toLowerCase()===name.toLowerCase()))throw Error('另存名称或状态不正确。')
        fork={name,request}
        return null
      }
      if(!fork||fork.request!==request)throw Error('另存请求已失效。')
      if(op==='cancel'){
        fork=undefined
        return null
      }
      if(op!=='finish')throw Error('无效请求。')
      // A clean editor may not emit a save IPC. Its open bytes are still
      // authoritative even if the old working file was replaced externally.
      if(!fork.published)await publishOnce()
      const saved=fork.published
      check()
      if(!saved||saved.key!==copy?.key)throw Error('另存目标已变化。')
      fork=undefined
      return saved
    })
  }
  return {path,inspect,publish,saveAs,discard,async close(){
    closed=true
    await pending
    await finishEdit(directory,id,entry,restore)
  }}
}
