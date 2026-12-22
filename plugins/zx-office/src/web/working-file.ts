import {createHash,randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import {link,lstat,mkdtemp,open,readFile,rename,rm,unlink,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {target,type Kind} from './access.ts'

type Row={key:string;name:string;kind:Kind}
type Store=(bytes:Buffer,name:string,authorized:()=>boolean)=>Promise<Row>
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const missing=(error:unknown)=>(error as NodeJS.ErrnoException)?.code==='ENOENT'

// A working copy can be replaced while the editor stays open. Never follow a
// link introduced at the document path or hand its contents to a renderer.
export async function documentBytes(file:string,limit=128*1024*1024){
  const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try{
    const stat=await handle.stat()
    if(!stat.isFile()||stat.nlink!==1||stat.size>limit)throw Error('文档不可用。')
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

export async function workingFile(files:string,id:string,authorized:()=>boolean,store:Store){
  const directory=join(files,id)
  const row:Row=JSON.parse(await readFile(join(directory,'meta.json'),'utf8'))
  if(row.key!==id||!target('/'+row.kind+'/',id)||!authorized())throw Error('文档不可用。')
  const source=join(directory,id),initial=await documentBytes(source)
  const temp=await mkdtemp(join(directory,'.editing-')),path=join(temp,id)
  try{await writeFile(path,initial,{mode:0o600,flag:'wx'})}
  catch(error){await rm(temp,{recursive:true,force:true});throw error}
  let baseline=digest(initial),copy:Row|undefined,closed=false
  let pending=Promise.resolve()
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
  async function publishOnce(){
    check()
    const bytes=await documentBytes(path)
    check()
    if(!await replace(destination(),bytes)){
      check()
      const saved=await store(bytes,name+'-另存-'+Date.now()+id.slice(-5),allowed)
      copy={key:saved.key,name:saved.name,kind:saved.kind}
    }
    baseline=digest(bytes)
    cached=undefined
  }
  function publish(){
    const result=pending.then(publishOnce)
    pending=result.catch(()=>{})
    return result
  }
  return {path,inspect,publish,async close(){
    closed=true
    await pending
    await rm(temp,{recursive:true,force:true})
  }}
}
