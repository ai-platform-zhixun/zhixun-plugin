/** Resolve only native, profile-owned history. Never use a file path supplied by a search request. */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { basename, join, normalize } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { grantHistory } from './catalog.ts'
import type { WordHost, WordSessions } from './word-sessions.ts'

type Kind='sheets'|'slides'
type Chat={projectId:string;chatId:string}
type ChatFile=Chat & {kind:Kind;path:string;key:string;log:string}
type Hit={key:string;sessionId?:string;title:string;context:string;updated:number}
type Index={fileMap?:Record<string,string>;chatIdByPath?:Record<string,string>}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const safeId=(s:unknown):s is string=>typeof s==='string'&&/^[\w-]{1,160}$/.test(s)
const local=(file:string)=>/^[a-z]:[\\/]/i.test(file)&&!file.slice(2).includes(':')&&!file.includes('\0')
const lost='会话或原文件已变化，请从文档工作台重新打开。'

function wordFiles(profile:string,doc?:string){
  const files=new Map<string,{path:string;identity:string;hash:string}>()
  const file=join(profile,'zx-versions.sqlite')
  if(!existsSync(file))return files
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const joinFiles='SELECT d.id,d.identity,d.hash,i.path FROM documents d JOIN identities i ON d.identity=i.identity AND d.hash=i.hash'
    // A single click needs only the latest matching identity for that document.
    const rows=doc===undefined
      ? db.prepare(joinFiles+' ORDER BY i.rowid').iterate()
      : db.prepare(joinFiles+' WHERE d.id=? ORDER BY i.rowid').iterate(doc)
    for(const {id,path,identity,hash} of rows){
      if(typeof id==='string'&&typeof path==='string'&&local(path)&&/\.docx$/i.test(path)&&
        typeof identity==='string'&&typeof hash==='string')files.set(id,{path,identity,hash})
    }
    return files
  }finally{db.close()}
}

async function chats(profile:string,active:unknown){
  const root=join(profile,'projects')
  const files=new Map<string,ChatFile>()
  const add=(kind:Kind,path:string,projectId:string,chatId:string)=>{
    if(!safeId(projectId)||!safeId(chatId))return
    const key='file-'+hash(JSON.stringify([kind,projectId,chatId,path]))
    files.set(key,{kind,path,projectId,chatId,key,log:join(root,projectId,'chats',chatId+'.jsonl')})
  }
  let index:Index={}
  try{index=JSON.parse(await readFile(join(root,'index.json'),'utf8'))}
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error}
  for(const path of Object.keys({...index.fileMap,...index.chatIdByPath})){
    if(!local(path)||!/\.(xlsx|pptx)$/i.test(path))continue
    const kind=/\.xlsx$/i.test(path)?'sheets':'slides'
    add(kind,path,index.fileMap?.[path]??'default',index.chatIdByPath?.[path]??hash(path.normalize('NFC')).slice(0,16))
  }
  for(const kind of ['sheets','slides'] as const){
    const id=(active as Partial<Record<Kind,string>>|undefined)?.[kind]
    if(safeId(id)&&id.startsWith('unsaved-'))add(kind,'','default',id)
  }
  return files
}

/** Only visible message text participates. Ignore tool payloads, selection metadata and attachment paths. */
async function match(file:ChatFile,query:string,signal:AbortSignal):Promise<Hit|undefined>{
  const label=file.kind==='sheets'?'Excel':'PPT'
  const context=label+' · '+(file.path?basename(file.path):'未保存')
  let title='',found=context.toLowerCase().includes(query)
  const input=createReadStream(file.log,{encoding:'utf8',signal})
  const lines=createInterface({input,crlfDelay:Infinity})
  try{
    for await(const line of lines){
      let item
      try{item=JSON.parse(line)}catch{continue}
      if(!['user','assistant'].includes(item?.role)||typeof item.text!=='string')continue
      if(!title&&item.role==='user')title=item.text.trim().replace(/\s+/g,' ').slice(0,80)
      if(!found&&item.text.toLowerCase().includes(query))found=true
      if(found&&title)return {title,context,key:file.key,updated:(await lstat(file.log)).mtimeMs}
    }
  }catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error
  }finally{lines.close();input.destroy()}
}

async function checkFile(path:string,signal:AbortSignal,word?:{identity:string;hash:string}){
  const info=await lstat(path,{bigint:true}).catch(()=>undefined)
  if(!info?.isFile()||normalize(await realpath(path)).toLowerCase()!==normalize(path).toLowerCase())throw Error(lost)
  if(word){
    if(info.nlink!==1n||[info.dev,info.ino,info.birthtimeNs].join('-')!==word.identity)throw Error(lost)
    const digest=createHash('sha256')
    for await(const chunk of createReadStream(path,{signal}))digest.update(chunk)
    if(digest.digest('hex')!==word.hash)throw Error(lost)
  }
}

export async function conversationHistory(profile:string,host:WordHost,words:WordSessions,input:Record<string,unknown>,signal:AbortSignal){
  const dedicated=await host.get('workspaceRegistry').resolveByPath(join(profile,'..','workspace'))
  const owned=words.ownedDocuments(dedicated?.id)
  if(input.op==='historyIds')return [...owned.keys()]
  const {query,key,active}=input
  if(input.op==='historyOpen'){
    if(typeof key!=='string')throw Error(lost)
    const scope=owned.get(key)
    if(scope){
      const word=wordFiles(profile,scope.doc).get(scope.doc)
      if(!word)return {kind:'docs',...scope,path:''}
      await checkFile(word.path,signal,word)
      words.assertMember(scope.workspace,scope.session)
      return {kind:'docs',...scope,path:word.path,key:grantHistory(profile,'docs',word.path)}
    }
    const file=(await chats(profile,active)).get(key)
    if(!file||!await match(file,'',signal))throw Error(lost)
    const {path,kind,projectId,chatId}=file
    if(path)await checkFile(path,signal)
    return {kind,path,projectId,chatId,key:path?grantHistory(profile,kind,path):undefined}
  }
  if(typeof query!=='string'||!query.trim()||query.length>4096)throw Error('请输入会话关键词。')
  const search=query.trim().toLowerCase()
  const limit=typeof input.limit==='number'&&Number.isSafeInteger(input.limit)?Math.max(1,Math.min(501,input.limit)):101
  const hits:Hit[]=[]
  if(owned.size){
    const paths=wordFiles(profile)
    const {items}=await host.get('sessionController').list({},signal)
    for(const item of items){
      const scope=owned.get(item.sessionId)
      if(!scope)continue
      const path=paths.get(scope.doc)?.path
      const title=item.projections?.values.title||'未命名会话'
      const context='Word · '+(path?basename(path):'未保存')+' · 文档工作区'
      if((title+' '+context).toLowerCase().includes(search))
        hits.push({key:scope.session,sessionId:scope.session,title,context,updated:item.updatedAt??0})
    }
  }
  for(const file of (await chats(profile,active)).values()){
    signal.throwIfAborted()
    const hit=await match(file,search,signal)
    if(hit)hits.push(hit)
  }
  return hits.sort((a,b)=>b.updated-a.updated).slice(0,limit)
}
