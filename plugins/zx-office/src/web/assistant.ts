import {lookup,type FileChats} from './chats.ts'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {startModelBridge,type ModelHost} from '../model.ts'
import {WordSessions,type WordHost,type OfficeModelCatalog} from '../word-sessions.ts'
import {target,type Kind} from './access.ts'

export type AssistantHost=ModelHost & WordHost & {
  get(name:'modelController'):{catalog():Promise<OfficeModelCatalog>}
}
export type Assistant=Awaited<ReturnType<typeof startAssistant>>
const operations=new Set(['start','progress','check','cancel','finish','saved','page','list'])
const text=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=256

// The outer connection binds the editor. A frame may not select a different
// editor's route or supply a Word job belonging to a different document.
export function streamAllowed(kind:Kind,channel:string,args:unknown[],run?:string){
  if(args.length!==1)return false
  if(channel==='ai:stream-cancel')return text(args[0])
  const input=args[0] as Record<string,unknown>
  if(!input||typeof input!=='object'||typeof input.system!=='string'||
    input.zxEditor!==undefined&&input.zxEditor!==kind||
    input.zxRun!==undefined&&(kind!=='docs'||!run||input.zxRun!==run)||
    input.zxSlides===true&&kind!=='slides')return false
  if(channel==='ai:chat')return typeof input.user==='string'&&input.user.length<=100000
  return channel==='ai:stream'&&text(input.requestId)&&Array.isArray(input.messages)&&
    input.messages.length>0&&input.messages.length<=4096&&
    (input.tools===undefined||Array.isArray(input.tools)&&input.tools.length<=256)
}

export async function startAssistant(host:AssistantHost,root:string){
  const models=host.get('modelController')
  if(!models?.catalog||!host.get('llm')||!host.get('sessionController')||!host.get('workspaceRegistry')||
     !host.get('agentDefaultModel')||!host.get('sessions'))throw Error('智询宿主尚未启用模型和会话服务。')
  const folder=join(root,'workspace')
  await mkdir(folder,{recursive:true,mode:0o700})
  const words=new WordSessions(host,join(root,'word-links.sqlite'),()=>models.catalog())
  const bridge=await startModelBridge(host,words).catch(error=>{words.close();throw error})
  const lifetime=new AbortController()
  let job:{file:string;run:string;session:string;workspace:string;doc:string}|undefined
  const workspace=async()=>host.get('workspaceRegistry').create(folder,'文档工作区')
  return {
    bridge,
    async history(chats:FileChats,rows:Parameters<typeof lookup>[1],input:Record<string,unknown>,signal:AbortSignal){
      const active=AbortSignal.any([signal,lifetime.signal])
      const {id}=await workspace()
      const sessions=await host.get('sessionController').list({},active)
      const links=words.ownedDocuments(id)
      const owned=sessions.items.flatMap(item=>{
        const scope=links.get(item.sessionId)
        return scope?.workspace===id?[{doc:scope.doc,session:item.sessionId,
          title:item.projections?.values.title||'未命名会话',updated:item.updatedAt??0}]:[]
      })
      return lookup(chats,rows,owned,input,active)
    },
    run(file:string){return job?.file===file?job.run:undefined},
    async request(kind:Kind,file:string,input:Record<string,unknown>,signal:AbortSignal){
      const active=AbortSignal.any([signal,lifetime.signal])
      active.throwIfAborted()
      const {op}=input
      if(!target('/'+kind+'/',file)||typeof op!=='string')throw Error('文件不可用。')
      if(op==='officeModels'&&!input.session&&!input.workspace&&!input.doc){
        return words.request({op,kind,selection:input.selection},active)
      }
      if(kind!=='docs'||op!=='workspace'&&op!=='officeModels'&&!operations.has(op))throw Error('当前编辑器不允许此操作。')
      const {id}=await workspace()
      active.throwIfAborted()
      if(op==='workspace')return {workspace:id}
      const doc=file.slice(0,-5)
      if(input.doc!==doc||input.workspace!==id||input.path!==undefined&&input.path!=='/office/'+file||
         input.previousWorkspace!==undefined&&input.previousWorkspace!==id)throw Error('当前文档或会话已切换。')
      if(op==='list'){
        const rows=await words.forDocument(doc,active)
        return {rows:rows.filter(row=>row.workspace===id)}
      }
      if(op==='start'&&job)throw Error('请等待当前写作结束。')
      const value=await words.request({...input,kind,workspace:id,doc},active)
      if(op==='start'){
        const {run,session}=value as {run:string;session:string}
        job={file,run,session,workspace:id,doc}
        if(active.aborted){
          await words.request({...job,op:'cancel'},lifetime.signal).catch(()=>{})
          job=undefined
          active.throwIfAborted()
        }
      }
      if((op==='cancel'||op==='finish')&&job?.run===input.run)job=undefined
      return value
    },
    disconnect(file:string){
      if(!job||job.file!==file)return
      const stopped=job
      job=undefined
      void words.request({...stopped,op:'cancel'},lifetime.signal).catch(()=>{})
    },
    close(){
      if(lifetime.signal.aborted)return
      lifetime.abort()
      job=undefined
      bridge.close()
      words.close()
    }
  }
}

const localEdits=new Set([
  'setText','setNotes','setFont','setParagraphFormat','setTransform','setTableCell',
  'deleteElement','deleteSlide','duplicateSlide','ungroupElement','setPictureOpacity','setPictureSrcRect'
])

// The native transaction executor owns shape validation and atomic undo.
// Web grants no image acquisition, external resources or cross-file operations.
function localValue(value:unknown,depth=0):boolean{
  if(depth>16)return false
  if(!value||typeof value!=='object')return true
  if(Array.isArray(value))return value.every(item=>localValue(item,depth+1))
  return Object.entries(value).every(([key,child])=>
    !/path|file|url|href|uri|dataSource|__proto__|constructor|prototype/i.test(key)&&localValue(child,depth+1))
}
export function slideActionAllowed(channel:string,args:unknown[]){
  if(channel==='slides:history-batch-begin'||channel==='slides:history-batch-end')return args.length===0
  if(channel==='slides:ai-snapshot-restore')return args.length===1&&Number.isSafeInteger(args[0])&&Number(args[0])>0
  if(channel!=='slides:apply-txn'||args.length!==1)return false
  const request=args[0] as {ops?:{op:string}[]}
  if(!request||!Array.isArray(request.ops)||!request.ops.length||request.ops.length>50||
     !Object.keys(request).every(key=>['ops','dryRun','isolation'].includes(key)))return false
  return request.ops.every(op=>op&&localEdits.has(op.op)&&localValue(op))
}
