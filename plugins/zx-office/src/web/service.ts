import {deliveryIndex} from './delivery.ts'
import {materialChoices,outputRoute} from './word-output.ts'
import {quarterlyMaster} from '../quarterly-report.ts'
import {ProjectStore} from '@genoffice/project-store'
import {FileChats,lookup} from './chats.ts'
import {createServer} from 'node:https'
import type {IncomingMessage,ServerResponse} from 'node:http'
import {randomBytes,randomUUID} from 'node:crypto'
import {join,isAbsolute} from 'node:path'
import {mkdir,readFile,readdir,writeFile,stat,rename,rm} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {once} from 'node:events'
import {WebSocketServer,WebSocket} from 'ws'
import {previewBytes} from '../read-only.ts'
import {unzipSync} from 'fflate'
import {startWebOffice} from '../web-runtime.ts'
import {formats,grants,target,type Kind} from './access.ts'
import type {OfficeConfig,SkillRegistry} from '../office-skills.ts'
import {startAssistant,type AssistantHost} from './assistant.ts'
import {skillRequest} from '../office-route.ts'
import {connect} from './wire.ts'
import {javaArea,type AreaEntry,type FileRequest} from './java-area.ts'
import {imageMime,maxImageBytes,slideMediaQuery} from './word-files.ts'
import {materialAllowed,materialIdentity} from './word-materials.ts'
import {workingFile,documentBytes,recoverPublication,recoverEdits} from './working-file.ts'

function setting(key:string) {
  const value=process.env['ZX_OFFICE_'+key]
  if(!value)throw Error('缺少 ZX_OFFICE_'+key)
  return value
}
function origin(key:string){
  const value=setting(key),url=new URL(value)
  if(url.protocol!=='https:'||value!==url.origin||!/^[a-z0-9.-]+$/.test(url.hostname))throw Error('请输入精确 HTTPS 来源')
  return value
}
const parent=origin('PARENT'),editor=origin('EDITOR'),root=setting('DATA'),key=setting('KEY')
if(new URL(parent).hostname===new URL(editor).hostname||key.length<32||!isAbsolute(root))throw Error('主站和编辑器需要独立域名、私有绝对路径及强密钥')
const verify=grants(key,parent,editor)
const limit=16*1024*1024
const files=join(root,'files')
async function body(req:IncomingMessage,max:number) {
  const chunks:Buffer[]=[]
  let length=0
  for await (const chunk of req) {
    length+=chunk.length
    if(length>max)throw Error('请求过大')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
async function storeLocal(bytes:Buffer,name:string,authorized:()=>boolean,delivery?:string,recovery?:{key:string;temp:string},
  area?:ReturnType<typeof javaArea>,existing?:AreaEntry){
  if(!authorized())throw Error('工作台授权已失效')
  const kind=(Object.keys(formats) as Kind[]).find(k=>name.toLowerCase().endsWith('.'+formats[k]))
  if(!kind||!name||name.length>160||/[\\/\x00-\x1f]/.test(name)||bytes.length>(recovery?128*1024*1024:limit))throw Error('文件无效')
  const part={docs:'word/document.xml',sheets:'xl/workbook.xml',slides:'ppt/presentation.xml'}[kind]
  let size=0,count=0
  const entries=unzipSync(bytes,{filter:entry=>{
    size+=entry.originalSize
    if(++count>5000||size>128*1024*1024||/(?:^|\/)\.\.(?:\/|$)|vbaProject\.bin/i.test(entry.name))throw Error('文档超限')
    return entry.name===part||entry.name==='[Content_Types].xml'
  }})
  if(!entries[part]?.length||!entries['[Content_Types].xml']?.length)throw Error('格式不匹配')
  const item=area?existing??await area.create(bytes,name,authorized):undefined
  const stable=(item?.id??randomUUID())+'.'+formats[kind]
  if(existing&&area&&existsSync(join(files,stable,'meta.json'))){
    const current=await documentBytes(join(files,stable,stable)).catch(()=>null)
    if(current?.equals(bytes)&&authorized()){
      const meta=JSON.parse(await readFile(join(files,stable,'meta.json'),'utf8'))
      if(meta.key===stable&&meta.kind===kind){area.bind(stable,existing);return meta}
    }
  }
  const id=recovery?.key??(existsSync(join(files,stable))?randomUUID()+'.'+formats[kind]:stable)
  const destination=join(files,id)
  const dir=recovery?join(recovery.temp,'.ready-'+randomUUID()):destination
  if(recovery){
    if(!target('/'+kind+'/',id))throw Error('恢复类型错误。')
    if(existsSync(destination)){
      // The last process could have died between publication and cleanup.
      const prior=JSON.parse((await documentBytes(join(destination,'meta.json'),65536)).toString())
      if(prior.key!==id||!(await documentBytes(join(destination,'original'))).equals(bytes))throw Error('恢复副本冲突。')
      return prior
    }
  }
  const row={key:id,name,kind,delivery,folder:recovery?'私有恢复稿':'工作副本',recovery:!!recovery,visitedAt:Date.now()}
  await mkdir(dir,{mode:0o700})
  try{
    await writeFile(join(dir,'original'),bytes,{mode:0o400})
    await writeFile(join(dir,id),bytes,{mode:0o600})
    await writeFile(join(dir,'meta.tmp'),JSON.stringify(row),{mode:0o600})
    if(!authorized())throw Error('工作台授权已失效')
    await rename(join(dir,'meta.tmp'),join(dir,'meta.json'))
    if(recovery)await rename(dir,destination)
    if(item)area!.bind(id,item)
    return row
  }catch(err){await rm(dir,{recursive:true,force:true});throw err}
}
// Private housekeeping only. Closing a connection never grants a browser
// access to the recovered bytes. Reading them requires fresh authorization.
const restore=(bytes:Buffer,name:string,key:string,temp:string)=>storeLocal(bytes,name,()=>true,undefined,{key,temp})
const recoveryWarning=()=>console.warn('文档恢复未完成，已保留私有编辑目录，请检查存储与文件格式。')
async function recent(){
  const list=[]
  for(const id of await readdir(files)){
    if(!existsSync(join(files,id,'meta.json')))continue
    const row=JSON.parse(await readFile(join(files,id,'meta.json'),'utf8'))
    if(row.key===id&&target('/'+row.kind+'/',id)){
      const meta=await stat(join(files,id,id)).catch(()=>null)
      if(!meta?.isFile())continue
      row.visitedAt=meta.mtimeMs
      list.push(row)
    }
  }
  return list.sort((a,b)=>b.visitedAt-a.visitedAt)
}

// Only a trusted host can inject a per-visit assistant. No browser option.
export {startAssistant}
type OfficeHost=AssistantHost & {
  get(name:'skills'):SkillRegistry|undefined
  officeAssistant?:Awaited<ReturnType<typeof startAssistant>>
}
export async function startOffice(context?:OfficeHost,config:OfficeConfig={},requestFile?:FileRequest){
  if(process.env.ZX_OFFICE_MODE==='enterprise'&&!requestFile)throw Error('企业文件区未接入')
  const area=requestFile?javaArea(requestFile):undefined
  const catalog=area?async()=>[...await area.catalog(),...(await recent()).filter(item=>item.recovery)]:recent
  const store=(bytes:Buffer,name:string,allowed:()=>boolean,delivery?:string)=>
    storeLocal(bytes,name,allowed,delivery,undefined,area)
  const delivered=deliveryIndex(recent,async(row,bytes)=>!(await documentBytes(join(files,row.key,row.key))).equals(bytes))
  await mkdir(root,{recursive:true,mode:0o700})
  await mkdir(files,{recursive:true,mode:0o700})
  for(const entry of await readdir(files,{withFileTypes:true})){
    const id=entry.name
    if(entry.isDirectory()&&Object.keys(formats).some(kind=>target('/'+kind+'/',id))){
      await recoverPublication(join(files,id),id)
      await recoverEdits(join(files,id),id,restore).catch(recoveryWarning)
    }
  }
  const tls={key:await readFile(setting('TLS_KEY')),cert:await readFile(setting('TLS_CERT'))}
  const controller=new AbortController()
  const chats=context?new FileChats(root,new ProjectStore(root)):undefined
  const assistant=context?.officeAssistant??(context?await startAssistant(context,root):undefined)
  const evidence=materialAllowed(!!assistant,process.env.ZX_WORD_EVIDENCE)
  const engine=await startWebOffice(join(root,'profile'),parent,assistant?.bridge??{port:0},controller.signal,
    {engineRoot:join(__dirname,'engine')}).catch(error=>{assistant?.close();throw error})
  const internal=new URL(engine.url)
  const cookie='genoffice_web_token_'+engine.port+'='+internal.searchParams.get('token')
  let session='',expires=0,accessId=''
  let expiry:ReturnType<typeof setTimeout>|undefined
  const sessionName=process.env.ZX_OFFICE_MODE==='enterprise'?'__Host-zxoffice-'+new URL(editor).port:'__Host-zxoffice'
  const valid=(req:IncomingMessage)=>Date.now()<expires&&req.headers.cookie?.split(/;\s*/).includes(sessionName+'='+session)===true
  const active=new Map<Kind,{socket:WebSocket;id:string;signal:AbortSignal;edit:ReturnType<typeof workingFile>}>()
  const cleanup=new Set<Promise<void>>()
  const wss=new WebSocketServer({noServer:true,maxPayload:64*1024*1024})
  function invalidate(){
    clearTimeout(expiry)
    if(accessId)verify.endVisit(accessId)
    session=''
    accessId=''
    expires=0
    for(const socket of wss.clients)socket.terminate()
  }
  const host=new URL(editor).host
  async function handle(req:IncomingMessage,res:ServerResponse){
    const {pathname,searchParams:q}=new URL(req.url!,editor)
    const origin=req.headers.origin
    const fail=(status:number)=>res.writeHead(status).end()
    if(req.headers.host!==host||origin&&origin!==parent&&origin!==editor)return fail(403)
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(origin===parent){
      res.setHeader('Access-Control-Allow-Origin',parent)
      res.setHeader('Access-Control-Allow-Credentials','true')
      if(req.method==='OPTIONS'){
        res.setHeader('Access-Control-Allow-Methods','GET, POST')
        res.setHeader('Access-Control-Allow-Headers','content-type')
        return res.writeHead(204).end()
      }
    }
    if(pathname==='/revoke'&&req.method==='POST'&&!origin){
      const released=verify.revoke((await body(req,256)).toString())
      if(!released)return fail(403)
      if(released===accessId)invalidate()
      return res.writeHead(204).end()
    }
    if(req.method==='POST'&&origin!==(outputRoute(pathname)?editor:parent))return fail(403)
    let binding=session
    const authorized=()=>binding!==''&&session===binding&&Date.now()<expires
    const json=(data:unknown)=>!authorized()?fail(401):res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    if(pathname==='/exchange'&&req.method==='POST'){
      const grant=verify.exchange((await body(req,256)).toString())
      if(!grant)return fail(403)
      if(!valid(req)||accessId!==grant.accessId){
        if(wss.clients.size)return fail(409)
        session=randomBytes(32).toString('hex')
      }
      binding=session
      lastActivity=Date.now()
      accessId=grant.accessId
      expires=Math.min(grant.expiresAt,Date.now()+8*3600000)
      clearTimeout(expiry)
      const remaining=expires-Date.now()
      expiry=setTimeout(invalidate,remaining)
      res.setHeader('Set-Cookie',sessionName+'='+session+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.ceil(remaining/1000))
      res.setHeader('Access-Control-Expose-Headers','X-ZX-Assistant, X-ZX-Word-Evidence, X-ZX-File-Area')
      if(area)res.setHeader('X-ZX-File-Area','enabled')
      res.setHeader('X-ZX-Word-Evidence',evidence?'enabled':'disabled')
      res.setHeader('X-ZX-Assistant',assistant?'enabled':'disabled')
      await Promise.all(cleanup)
      return json(await catalog())
    }
    if(!valid(req))return fail(401)
    if(req.method==='POST'&&outputRoute(pathname)){
      const doc=q.get('doc')
      const kind=target('/slides/',doc)?'slides':target('/sheets/',doc)?'sheets':'docs'
      const current=active.get(kind)
      const allowed=()=>authorized()&&!!current&&current.id===doc&&active.get(kind)===current&&
        !current.signal.aborted&&current.socket.readyState===WebSocket.OPEN&&!res.destroyed
      if(!current||!allowed())return fail(403)
      if(pathname==='/word/material'){
        if(!area||!evidence)return fail(403)
        const rows=materialChoices(await area.catalog(),current.id,kind)
        if(!allowed())return fail(403)
        if(!q.has('id'))return json(rows)
        const choice=rows.find(v=>v.id===q.get('id')&&v.version===Number(q.get('version')))
        if(!choice)return fail(409)
        const {item,bytes}=await area.fetchSource(choice.id,choice.version,allowed)
        if(!allowed()||choice.name!==item.name)return fail(403)
        res.setHeader('Content-Type','application/octet-stream')
        return res.end(bytes)
      }
      const snapshot=await body(req,32*1024*1024)
      if(!snapshot.length||!allowed())return fail(400)
      const response=await fetch(internal.origin+'/zx-output',{method:'POST',redirect:'error',
        headers:{'x-zx-print':internal.searchParams.get('token')!},body:new Uint8Array(snapshot),
        signal:AbortSignal.any([current.signal,AbortSignal.timeout(65000)])})
      if(!response.ok||response.headers.get('content-type')!=='application/pdf'){
        await response.body?.cancel()
        return fail(422)
      }
      const data=Buffer.from(await response.arrayBuffer())
      if(!allowed())return fail(403)
      res.setHeader('Content-Type','application/pdf')
      return res.end(data)
    }
    if(req.method==='GET'&&pathname==='/quarterly'){
      const home=process.env.ZX_WORD_QUARTERLY_HOME
      return json(home&&isAbsolute(home)?(await quarterlyMaster(home))?.pages??null:null)
    }
    if(area&&req.method==='POST'&&pathname==='/area/recover'){
      const id=target('/'+q.get('kind')+'/',q.get('id'))
      if(!id)return fail(400)
      const dir=join(files,id)
      const row=JSON.parse(await readFile(join(dir,'meta.json'),'utf8'))
      if(row.key!==id||!row.recovery||!authorized())return fail(403)
      const bytes=await documentBytes(join(dir,id))
      const item=await area.create(bytes,row.name,authorized,false,id.slice(0,-5))
      const saved=await storeLocal(bytes,item.name,authorized,undefined,undefined,area,item)
      // Retain the private bytes until a verified Java copy has been opened.
      await writeFile(join(dir,'restored.tmp'),JSON.stringify({...row,recovery:false}),{mode:0o600})
      await rename(join(dir,'restored.tmp'),join(dir,'meta.json'))
      return json(saved)
    }
    if(area&&req.method==='POST'&&pathname==='/area/open'){
      try{
        const {item,bytes}=await area.fetchSource(q.get('id')??'',Number(q.get('version')),authorized)
        return json(await storeLocal(bytes,item.name,authorized,undefined,undefined,area,item))
      }catch{return fail(409)}
    }
    if(area&&req.method==='POST'&&pathname==='/area/image'){
      const doc=q.get('doc')
      const kind=target('/slides/',doc)?'slides':target('/sheets/',doc)?'sheets':'docs'
      const current=active.get(kind)
      const allowed=()=>authorized()&&!!current&&current.id===doc&&active.get(kind)===current&&
        !current.signal.aborted&&current.socket.readyState===WebSocket.OPEN&&!res.destroyed
      if(!allowed())return fail(403)
      if(q.get('op')==='list')return json(await area.images())
      const source=q.get('op')==='import'?await area.create(await body(req,maxImageBytes),q.get('name')??'',allowed,true):
        q.get('op')==='read'?{id:q.get('id')??'',version:Number(q.get('version'))}:null
      if(!source)return fail(400)
      const {item,bytes}=await area.fetchSource(source.id,source.version,allowed,true)
      if(!allowed())return fail(403)
      res.setHeader('Content-Type',imageMime(item.name,bytes))
      return res.end(bytes)
    }
    if(req.method==='POST'&&pathname==='/history'){
      if(!assistant||!chats)return fail(403)
      const cancel=new AbortController()
      res.once('close',()=>cancel.abort())
      try{
        const input=JSON.parse((await body(req,2048)).toString())
        if(!authorized())return fail(401)
        const signal=AbortSignal.any([cancel.signal,controller.signal,AbortSignal.timeout(10000)])
        const [rows,owned]=await Promise.all([recent(),assistant.owned(signal)])
        if(!authorized())return fail(403)
        const matches=await lookup(chats,rows,owned,input,signal)
        if(!authorized()||signal.aborted)return fail(403)
        return json(matches)
      }catch{return fail(403)}
    }
    if(req.method==='POST'&&pathname==='/assistant'){
      const kind=q.get('kind') as Kind
      const id=target('/'+kind+'/',q.get('id'))
      const current=active.get(kind)
      if(!assistant||!id||current?.id!==id||current.socket.readyState!==WebSocket.OPEN)return fail(403)
      const input=JSON.parse((await body(req,1024*1024)).toString())
      if(!valid(req)||active.get(kind)!==current)return fail(403)
      const cancel=new AbortController()
      res.once('close',()=>cancel.abort())
      const signal=AbortSignal.any([cancel.signal,current.signal,controller.signal,AbortSignal.timeout(35000)])
      try{
        const value=await assistant.request(kind,id,input,signal)
        if(!valid(req)||signal.aborted)return fail(403)
        return json({value})
      }catch{
        return res.writeHead(409,{'Content-Type':'application/json'}).end(JSON.stringify({error:'模型或会话不可用，请核对当前文件和宿主授权。'}))
      }
    }
    if(req.method==='POST'&&pathname==='/skills'){
      const kind=q.get('kind') as Kind
      const id=target('/'+kind+'/',q.get('id'))
      const current=active.get(kind)
      if(!id||current?.id!==id||current.socket.readyState!==WebSocket.OPEN)return fail(403)
      const input=JSON.parse((await body(req,65536)).toString())
      if(!authorized()||active.get(kind)!==current||input?.kind!==kind||
        !['officeSkills','officeDiscover','officeRoute'].includes(input.op)||
        input.op==='officeRoute'&&!context)return fail(403)
      const cancel=new AbortController()
      res.once('close',()=>cancel.abort())
      const signal=AbortSignal.any([controller.signal,current.signal,cancel.signal])
      try{
        const value=await skillRequest(context,config,context?.get('skills'),input,signal)
        if(!authorized()||signal.aborted||active.get(kind)!==current)return fail(403)
        return json({value})
      }catch{return fail(403)}
    }
    if(req.method==='POST'&&pathname==='/discard'){
      const kind=q.get('kind') as Kind,id=target('/'+kind+'/',q.get('id'))
      const current=active.get(kind)
      if(!id||current?.id!==id||current.socket.readyState!==WebSocket.OPEN)return fail(403)
      const edit=await current.edit
      if(!authorized()||active.get(kind)!==current||current.signal.aborted)return fail(403)
      await edit.discard()
      return json(null)
    }
    if(req.method==='POST'&&pathname==='/save-as'){
      const kind=q.get('kind') as Kind,id=target('/'+kind+'/',q.get('id'))
      const current=active.get(kind)
      if(!id||current?.id!==id||current.socket.readyState!==WebSocket.OPEN)return fail(403)
      const input=JSON.parse((await body(req,2048)).toString())
      const edit=await current.edit
      if(input?.op==='begin'){
        if(typeof input.name!=='string')return fail(400)
        if((await catalog()).some(row=>row.name.toLowerCase()===input.name.toLowerCase()))return fail(409)
      }
      if(!authorized()||active.get(kind)!==current||current.signal.aborted)return fail(403)
      const value=await edit.saveAs(input)
      if(!authorized()||active.get(kind)!==current)return fail(403)
      return json(value)
    }
    if(req.method==='POST'&&pathname==='/delivery'){
      const bytes=await body(req,limit)
      const alive=()=>authorized()&&!res.destroyed
      if(!alive())return fail(401)
      return json(await delivered(q.get('source')??'',bytes,q.get('name')??'',q.get('version')??'',
        (name,ref)=>store(bytes,name,alive,ref)))
    }
    if(req.method==='POST'&&pathname==='/files'){
      const blank=q.get('blank')
      if(blank==='hr-quarterly'){
        const home=process.env.ZX_WORD_QUARTERLY_HOME
        const master=home&&isAbsolute(home)?await quarterlyMaster(home):null
        if(!master)return fail(403)
        return json(await store(master.source,'证券公司人力资源季度报告（空白副本）.docx',authorized))
      }
      if(blank==='committee-minutes'||blank==='open-source-review')return json(await store(await readFile(join(__dirname,'engine/docs',blank+'.docx')),blank+'.docx',authorized))
      if(blank && Object.hasOwn(formats,blank)){
        const ext=formats[blank as Kind]
        return json(await store(await readFile(join(__dirname,'blank.'+ext)),'未命名-'+Date.now()+'.'+ext,authorized))
      }
      return json(await store(await body(req,limit),q.get('name')||'',authorized))
    }
    if(req.method!=='GET')return fail(405)
    if(pathname==='/files')return json(await catalog())
    if(pathname==='/preview'){
      const kind=q.get('kind') as Kind
      const id=target('/'+kind+'/',q.get('id'))
      if(origin!==parent||!id||area&&!area.bound(id))return fail(403)
      // Preview only the published copy. The editor socket may already be gone.
      try{
        const bytes=await documentBytes(join(files,id,id),64*1024*1024)
        if(!authorized())return fail(401)
        return json(await previewBytes(bytes,kind,(await import('yauzl')).default))
      }catch{return fail(422)}
    }
    if(pathname==='/disk'||pathname==='/editing'){
      const kind=q.get('kind') as Kind
      const id=target('/'+kind+'/',q.get('id'))
      const current=active.get(kind)
      if(origin!==parent||!id||current?.id!==id||current.socket.readyState!==WebSocket.OPEN)return fail(403)
      const edit=await current.edit
      const state=await edit.inspect()
      if(!authorized()||active.get(kind)!==current)return fail(403)
      if(pathname==='/disk')return json(state)
      const bytes=await documentBytes(edit.path)
      if(!authorized()||active.get(kind)!==current)return fail(403)
      return res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}).end(bytes)
    }
    if(pathname==='/download'){
      const id=target('/'+q.get('kind')+'/',q.get('id'))
      if(!id||area&&!area.bound(id))return fail(400)
      const bytes=await documentBytes(join(files,id,q.has('original')?'original':id))
      if(!valid(req))return fail(401)
      return res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}).end(bytes)
    }
    const media=/^\/__(?:media|slidemedia):\/\/[a-zA-Z0-9_/.@+-]+$/.test(pathname)
    if(!media&&!/^\/(docs|slides|sheets|__web)\/[a-zA-Z0-9_/.@+-]*$/.test(pathname)||pathname.includes('..'))return fail(404)
    const response=await fetch(internal.origin+pathname+slideMediaQuery(pathname,q),{headers:{cookie},redirect:'manual'})
    if(!response.ok)return fail(404)
    const mime=response.headers.get('content-type')||'application/octet-stream'
    res.setHeader('Content-Type',mime)
    res.setHeader('Content-Security-Policy',"frame-ancestors "+parent+"; default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' "+editor.replace('https:','wss:')+" blob: data:; object-src 'none'; form-action 'none'; base-uri 'none'")
    if(mime.includes('text/html')){
      const id=target(pathname,q.get('id'))
      if(!id||q.get('zxHost')!==parent)return fail(400)
      let tags='<meta name="zx-parent" content="'+parent+'">'
      if(pathname==='/docs/'){
        const meta=JSON.parse(await readFile(join(files,id,'meta.json'),'utf8'))
        if(meta.key!==id||meta.kind!=='docs'||typeof meta.name!=='string')return fail(403)
        tags+='<meta name="zx-output-name" content="'+encodeURIComponent(meta.name)+'">'
      }
      if(pathname==='/sheets/'){
        const meta=JSON.parse(await readFile(join(files,id,'meta.json'),'utf8'))
        if(meta.key!==id||meta.kind!=='sheets'||typeof meta.name!=='string'||!/^.+\.xlsx$/i.test(meta.name))return fail(403)
        const mode=assistant&&q.get('zxSessions')==='1'?'enabled':'disabled'
        tags+='<meta name="zx-sheet-target" data-assistant="'+mode+'" content="'+encodeURIComponent(meta.name)+'">'
      }
      if(area&&evidence&&q.get('zxSessions')==='1')tags+='<meta name="zx-area-materials" content="1">'
      if(assistant&&pathname==='/slides/'&&q.get('zxSessions')==='1'){
        const meta=JSON.parse(await readFile(join(files,id,'meta.json'),'utf8'))
        if(meta.key!==id||meta.kind!=='slides'||typeof meta.name!=='string'||!/^.+\.pptx$/i.test(meta.name))return fail(403)
        tags+='<meta name="zx-slide-materials" content="'+encodeURIComponent(meta.name)+'">'
      }
      if(q.has('zxEvidence')){
        if(!evidence||pathname!=='/docs/'||q.getAll('zxEvidence').length!==1||q.get('zxSessions')!=='1')return fail(403)
        const meta=JSON.parse(await readFile(join(files,id,'meta.json'),'utf8'))
        if(meta.key!==id||meta.kind!=='docs')return fail(403)
        const name=materialIdentity(meta.kind,evidence,q.get('zxEvidence'),meta.name)
        if(area)tags+='<meta name="zx-word-area" content="1">'
        tags+='<meta name="zx-word-target" content="'+name+'">'
      }
      const html=await response.text()
      if(!authorized())return fail(401)
      return res.end(html.replace(/<head>/i,()=>'<head>'+tags))
    }
    const bytes=Buffer.from(await response.arrayBuffer())
    if(!valid(req))return fail(401)
    res.end(bytes)
  }
  let lastActivity=Date.now()
  const server=createServer(tls,(req,res)=>{
    if(valid(req))lastActivity=Date.now()
    void handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(400);res.end()})
  })
  const idle=process.env.ZX_OFFICE_MODE==='enterprise'&&process.send?setInterval(()=>{
    if(wss.clients.size||cleanup.size)lastActivity=Date.now()
    else if(Date.now()-lastActivity>=15*60*1000&&process.connected)process.send?.('idle')
  },30000):undefined
  // A renderer crash cannot release its visit. Only a freshly authorized
  // replacement may ask us to retire, and never while an editor is attached.
  let retiring=false
  function retire(message:unknown){
    if(message!=='retire-if-detached'||active.size||wss.clients.size||!process.connected)return
    retiring=true
    process.send?.('idle')
  }
  if(idle)process.on('message',retire)
  server.on('upgrade',(req,socket,head)=>{
    if(retiring)return socket.destroy()
    const url=new URL(req.url!,editor)
    const id=target(url.pathname,url.searchParams.get('id'))
    const kind=url.pathname.split('/')[1] as Kind
    if(!id||req.headers.host!==host||req.headers.origin!==editor||!valid(req)||active.has(kind)||area&&!area.bound(id))return socket.destroy()
    const path=join(files,id,id)
    if(!existsSync(path))return socket.destroy()
    wss.handleUpgrade(req,socket,head,browser=>{
      browser.pause()
      browser.on('error',()=>browser.terminate())
      const lifetime=new AbortController()
      const authorized=()=>!lifetime.signal.aborted&&valid(req)&&browser.readyState===WebSocket.OPEN
      const edit=workingFile(files,id,authorized,store,restore,area?.commit)
      active.set(kind,{socket:browser,id,signal:lifetime.signal,edit})
      browser.once('close',()=>{
        lifetime.abort()
        active.delete(kind)
        assistant?.disconnect(id)
        const closing=edit.then(file=>file.close()).catch(recoveryWarning)
        cleanup.add(closing)
        void closing.finally(()=>cleanup.delete(closing))
      })
      void edit.then(file=>{
        if(!authorized())return browser.terminate()
        const upstream=new WebSocket('ws://'+internal.host+url.pathname+'?path='+encodeURIComponent(file.path),
          {origin:internal.origin,headers:{cookie},handshakeTimeout:10000})
        connect(browser,upstream,kind,file.path,id,authorized,file.publish,assistant,chats)
      }).catch(()=>browser.terminate())
    })
  })
  async function stop(){
    if(controller.signal.aborted)return
    clearInterval(idle)
    if(idle)process.off('message',retire)
    controller.abort()
    invalidate()
    const closed=new Promise<void>(resolve=>server.close(()=>resolve()))
    server.closeAllConnections()
    assistant?.close()
    await Promise.all([closed,engine.close()])
    await Promise.all(cleanup)
  }
  try{
    server.listen(Number(process.env.ZX_OFFICE_PORT||9443),'127.0.0.1')
    await once(server,'listening')
    console.log('zx-office ready')
    return stop
  }catch(err){await stop();throw err}
}
if(require.main===module){
  process.umask(0o077)
  startOffice().then(stop=>{
    process.once('SIGINT',stop)
    process.once('SIGTERM',stop)
  }).catch(error=>{console.error(error.message);process.exitCode=1})
}
