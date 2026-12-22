import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {existsSync} from 'node:fs'
import {match} from '../history-match.ts'
import {target,type Kind} from './access.ts'

type FileRow={kind:Kind;key:string;name:string}
type Entry={role:'user'|'assistant';text:string;tools?:{name:string;summary:string;isError:boolean}[]}
type Store={
  ensureDefaultProject():unknown
  appendChatMessage(project:string,id:string,message:Entry):void
  loadChat(project:string,id:string,limit:number):unknown[]
}
type WordLink={doc:string;session:string;title:string;updated:number}
const opaque=(id:string,session='')=>createHash('sha256').update(JSON.stringify([id,session])).digest('hex')
const lost=()=>Error('文件或会话已变化，请重新搜索。')

// All project and chat identifiers come from the authenticated socket, never
// from a renderer-supplied path, sidecar handle or an old attachment card.
export class FileChats {
  private root:string
  private store:Store
  constructor(root:string,store:Store){
    this.root=root
    this.store=store
    store.ensureDefaultProject()
  }
  file(row:Pick<FileRow,'key'>){
    const chatId=opaque(row.key)
    return {projectId:'default',chatId,key:opaque(row.key,chatId),
      log:join(this.root,'projects','default','chats',chatId+'.jsonl')}
  }
  request(kind:Kind,id:string,channel:string,input:Record<string,unknown>){
    if(kind==='docs'||!target('/'+kind+'/',id)||!input||typeof input!=='object')throw lost()
    const {projectId,chatId}=this.file({key:id})
    if(channel==='project:resolveChat'){
      if(input.filePath!==null&&input.filePath!=='/office/'+id)throw lost()
      return {projectId,chatId}
    }
    if(input.projectId!==projectId||input.chatId!==chatId)throw lost()
    if(channel==='project:loadChat'){
      const limit=input.limit??200
      if(typeof limit!=='number'||!Number.isInteger(limit)||limit<1||limit>200)throw lost()
      return this.store.loadChat(projectId,chatId,limit)
    }
    const {role,text,tools}=input
    if(channel!=='project:appendChat'||role!=='user'&&role!=='assistant'||typeof text!=='string'||text.length>200000)throw lost()
    const message:Entry={role,text}
    if(Array.isArray(tools))message.tools=tools.slice(0,100).flatMap(item=>
      typeof item?.summary==='string'?[{summary:item.summary.slice(0,1000),
        name:typeof item.name==='string'?item.name.slice(0,120):'',isError:item.isError===true}]:[])
    this.store.appendChatMessage(projectId,chatId,message)
  }
}

export async function lookup(chats:FileChats,rows:FileRow[],words:WordLink[],input:Record<string,unknown>,signal:AbortSignal){
  signal.throwIfAborted()
  const {key,query}=input
  const opening=key!==undefined
  if(opening?typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||query!==undefined:
    typeof query!=='string'||!query.trim()||query.length>160)throw lost()
  const term=typeof query==='string'?query.trim().toLowerCase():''
  const limit=typeof input.limit==='number'&&Number.isSafeInteger(input.limit)?Math.max(1,Math.min(input.limit,50)):30
  const hits:{title:string;context:string;key:string;updated:number}[]=[]
  const docs=new Map(rows.filter(row=>row.kind==='docs').map(row=>[row.key,row]))
  for(const item of words){
    const file=docs.get(item.doc+'.docx')
    if(!file)continue
    const token=opaque(file.key,item.session)
    if(opening){
      if(key===token)return {file,session:item.session,doc:item.doc}
      continue
    }
    const context='Word · '+file.name+' · 文档工作区'
    if((item.title+' '+context).toLowerCase().includes(term))
      hits.push({title:item.title.slice(0,160),context,key:token,updated:item.updated})
  }
  for(const file of rows){
    if(file.kind==='docs')continue
    signal.throwIfAborted()
    const entry=chats.file(file)
    if(opening&&entry.key!==key||!existsSync(entry.log))continue
    const hit=await match({...entry,kind:file.kind,path:file.name},term,signal)
    if(!hit)continue
    if(opening)return {file,chatId:entry.chatId,projectId:entry.projectId}
    hits.push(hit)
  }
  if(opening)throw lost()
  return hits.sort((a,b)=>b.updated-a.updated).slice(0,limit)
}
