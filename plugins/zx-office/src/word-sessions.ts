/** Word owns the edit. The host Agent owns the only durable conversation. */
import {checkFiles,limits} from './word-material-limits.ts'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { StreamChunk } from '@zx-build/dsh/llm/llm/src/types.ts'
import type { ModelCatalog } from '@zx-build/dsh/api/session-controller/src/types.ts'
import type { ModelSelection } from '@zx-build/dsh/core/agent/src/types.ts'

import { personalPreferences, taskBrief, visibleText, type Line, type Message, type WordContext } from './word-context.ts'
export type OfficeModelCatalog=Pick<ModelCatalog,'groups'|'default'|'failures'>
type Session = { id:string; deriveMessages():readonly Message[] }
type Agent = {
  status:string; session:Session
  model:{current():ModelSelection|undefined;select(value:ModelSelection):void}
  whenIdle():Promise<void>
  followup(message:Message):void
  cancel(reason:{kind:'user'}):void
}
type Step = {agent:Agent;messages:Message[];turn:number;signal:AbortSignal;modelSelection:ModelSelection}
type Decision = {kind:string}
type Summary = {sessionId:string; updatedAt?:number; projections?:{values:{title?:string}}}
export type WordHost = {
  get(name:'llm'):{resolveCallConfig(selection:ModelSelection):Promise<unknown>}
  get(name:'mnemonMemory'):unknown
  get(name:'sessionQuery'):{readEvent(input:object,signal:AbortSignal):Promise<{target:{type:string;data:Message}}>}
  get(name:'workspaceRegistry'):{
    create(path:string,title:string):Promise<{id:string}>
    resolveByPath(path:string):Promise<{id:string}|undefined>
    get(id:string):{sessionIds:readonly string[];title:string}|undefined
    archivedSessionIds:readonly string[]
  }
  get(name:'sessionController'):{
    modelCatalog?():Promise<OfficeModelCatalog>
    create(input:{sessionId:string;workspaceId:string}):Promise<{sessionId:string}>
    rename(input:{sessionId:string;title:string}):Promise<unknown>
    resolveAgent(id:string):Promise<{agent:Agent}|{error:unknown}>
    list(input:object,signal:AbortSignal):Promise<{items:Summary[]}>
  }
  get(name:'sessions'):{flush(session:Session):Promise<boolean>}
  on(name:'agent/pre-step',fn:(step:Step,next:()=>Promise<Decision>)=>Promise<Decision>):void
  on(name:'llm/stream',fn:(input:{sessionId?:string;signal?:AbortSignal},next:()=>AsyncIterable<StreamChunk>)=>AsyncIterable<StreamChunk>):void
  on(name:'session/event',fn:(session:Session,event:{seq:number;type:string;data:{turn:number;id?:string}})=>void):void
}
type Scope = {workspace:string;doc:string;session:string}
type Job = Scope & {
  cards:string|null
  model?:ModelSelection
  id:string;agent:Agent;turn?:number;signal?:AbortSignal
  start:PromiseWithResolvers<boolean>;end:PromiseWithResolvers<boolean>
  reply:PromiseWithResolvers<string>
  update:PromiseWithResolvers<void>;preview:string;timer:NodeJS.Timeout
  streaming:boolean;settling:boolean;lines:Line[];note:string;noteLength:number
}
const unavailable = '会话已删除、已归档或不属于当前工作区，请重新选择。'
const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

type Entry={doc:string;message:string;note:number;seq:number;cards:string|null}

// Display metadata is never a file grant. Do not serialize native picker objects.
function messageCards(input:unknown){
  if(input===undefined)return null
  if(!Array.isArray(input)||input.length>limits.files)throw Error('附件列表无效。')
  if(!input.length)return null
  return JSON.stringify(input.map((file,i)=>{
    const {name,sizeBytes}=file??{}
    if(typeof name!=='string'||name.length>300||/[\\/:<>\x00-\x1f]/.test(name))throw Error('附件名称无效。')
    checkFiles([{name,sizeBytes}])
    const path=typeof file.path==='string'&&/^word:[0-9a-f]{64}$/.test(file.path)?file.path:'sent:'+i
    return {name,sizeBytes,ext:name.split('.').pop()!.toLowerCase(),path}
  }))
}
const noteLabel='\n\n已确认的任务摘要：\n'
function transcript(session:Session,entries:Entry[],doc:string,shared:boolean,showNote=false):Line[]{
  const turns=new Map(entries.map(row=>[row.message,row]))
  // An orphan reply after host compaction has no verifiable document parent.
  let include=false
  return session.deriveMessages().flatMap((m):Line[]=>{
    if(m.role!=='assistant' && !(m.role==='user'&&m.source?.kind==='user'))return []
    let text=visibleText(m)
    if(m.role==='user'){
      const entry=turns.get(m.id)
      include=entry?entry.doc===doc:!(shared&&text.startsWith('Word · '))
      if(include&&showNote&&entry?.cards)return [{role:m.role,text,attachments:JSON.parse(entry.cards)} as Line]
      if(entry?.note&&!showNote)text=text.slice(0,-entry.note-noteLabel.length)
    }
    return include&&text?[{role:m.role,text}]:[]
  })
}

async function* response(job:Job):AsyncIterable<StreamChunk>{
  job.start.resolve(true)
  yield {type:'block-start',index:0,blockType:'text'}
  let sent=''
  let text:string
  while(true){
    const update=job.update
    const final=await Promise.race([job.reply.promise,update.promise])
    job.signal?.throwIfAborted()
    if(typeof final==='string'){
      text=final
      break
    }
    job.update=Promise.withResolvers()
    if(job.preview.startsWith(sent)&&job.preview.length>sent.length){
      yield {type:'text-delta',index:0,text:job.preview.slice(sent.length)}
      sent=job.preview
    }
  }
  // Tool runs can replace a provisional paragraph. The settlement block owns the final text.
  if(text.startsWith(sent)&&text!==sent)yield {type:'text-delta',index:0,text:text.slice(sent.length)}
  yield {type:'block-end',index:0,block:{type:'text',text}}
  yield {type:'finish',reason:{kind:'stop'}}
}

/** Stores links only. Never copy prompts, selections or tool payloads into the index. */
export class WordSessions {
  private readonly db:DatabaseSync
  private readonly jobs=new Map<string,Job>()
  private readonly edits=new Map<string,Scope>()
  private readonly host:WordHost
  // One active editor per kind. Only Word has durable, document-bound agents.
  private readonly choices=new Map<'docs'|'sheets'|'slides',ModelSelection>()
  private draft?:{workspace:string;doc:string;model:ModelSelection}
  private readonly catalog:()=>Promise<OfficeModelCatalog>
  constructor(host:WordHost,path:string,catalog?:()=>Promise<OfficeModelCatalog>){
    this.catalog=catalog??(()=>{
      const controller=host.get('sessionController')
      if(!controller.modelCatalog)throw Error('无法读取智询模型目录。')
      return controller.modelCatalog()
    })
    this.host=host
    this.db=new DatabaseSync(path)
    this.db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS links (workspace TEXT, doc TEXT, session TEXT, PRIMARY KEY(workspace,doc,session))')
    this.db.exec('CREATE INDEX IF NOT EXISTS links_by_doc ON links(doc)')
    this.db.exec('CREATE TABLE IF NOT EXISTS word_owned (session TEXT PRIMARY KEY, workspace TEXT NOT NULL)')
    this.db.exec(`CREATE TABLE IF NOT EXISTS word_selection (
      doc TEXT PRIMARY KEY, workspace TEXT NOT NULL, session TEXT NOT NULL
    )`)
    this.db.exec(`CREATE TABLE IF NOT EXISTS word_turns (
      workspace TEXT NOT NULL, doc TEXT NOT NULL, session TEXT NOT NULL, message TEXT NOT NULL,
      seq INTEGER NOT NULL, note INTEGER NOT NULL, PRIMARY KEY(workspace,session,message)
    )`)
    if(!this.db.prepare('PRAGMA table_info(word_turns)').all().some(row=>row.name==='cards'))
      this.db.exec('ALTER TABLE word_turns ADD COLUMN cards TEXT')
    host.on('agent/pre-step',async(step,next)=>{
      const job=this.jobs.get(step.agent.session.id)
      if(job && step.agent===job.agent && step.messages.some(m=>m.id===job.id)){
        job.signal=step.signal
        job.model=step.modelSelection
        job.turn=step.turn
        step.signal.addEventListener('abort',()=>job.reply.resolve('已停止。'),{once:true})
      }
      return next()
    })
    host.on('llm/stream',(input,next)=>{
      const job=input.sessionId && this.jobs.get(input.sessionId)
      if(!job || !job.signal || job.signal!==input.signal || job.streaming)return next()
      job.streaming=true
      return response(job)
    })
    host.on('session/event',(session,event)=>{
      const job=this.jobs.get(session.id)
      if(job && session===job.agent.session && event.type==='user/message' && event.data.id===job.id){
        this.db.prepare('INSERT OR IGNORE INTO word_turns(workspace,doc,session,message,seq,note,cards) VALUES(?,?,?,?,?,?,?)')
          .run(job.workspace,job.doc,job.session,job.id,event.seq,job.noteLength,job.cards)
      }
      if(job && session===job.agent.session && event.type==='turn/end' && (job.turn===undefined||job.turn===event.data.turn)){
        this.release(job,job.streaming && !job.signal?.aborted)
      }
    })
  }

  private release(job:Job,completed:boolean){
    if(this.jobs.get(job.session)!==job)return
    this.jobs.delete(job.session)
    clearTimeout(job.timer)
    job.start.resolve(false)
    job.reply.resolve('编辑器已断开，请检查文档。')
    job.end.resolve(completed)
  }
  private cancel(job:Job){
    if(this.jobs.get(job.session)!==job)return
    job.agent.cancel({kind:'user'})
    this.release(job,false)
  }
  close(){
    for(const job of this.jobs.values())this.cancel(job)
    this.edits.clear()
    this.choices.clear()
    this.draft=undefined
    this.db.close()
  }
  private members(workspace:string){
    const registry=this.host.get('workspaceRegistry')
    const group=registry.get(workspace)
    if(!group)throw Error('会话归属已失效，请重新加载。')
    const archived=new Set(registry.archivedSessionIds)
    return new Set(group.sessionIds.filter(id=>!archived.has(id)))
  }
  assertMember(workspace:string,session:string){
    if(!this.members(workspace).has(session))throw Error(unavailable)
  }
  private linked({workspace,doc,session}:Scope){
    this.assertMember(workspace,session)
    if(!this.db.prepare('SELECT 1 FROM links WHERE workspace=? AND doc=? AND session=?').get(workspace,doc,session))throw Error(unavailable)
  }
  link(workspace:string,doc:string,session:string){
    this.assertMember(workspace,session)
    if(!uuid.test(doc))throw Error('无法识别当前文档。')
    this.db.prepare('INSERT OR IGNORE INTO links VALUES(?,?,?)').run(workspace,doc,session)
  }
  private remember({doc,workspace,session}:Scope){
    this.db.prepare(`INSERT INTO word_selection(doc,workspace,session) VALUES(?,?,?)
      ON CONFLICT(doc) DO UPDATE SET workspace=excluded.workspace,session=excluded.session`).run(doc,workspace,session)
  }
  /** Find only exact file links, including authorized links made before the dedicated workspace. */
  async forDocument(doc:unknown,signal:AbortSignal){
    if(typeof doc!=='string'||!uuid.test(doc))throw Error('无法识别当前文档。')
    const links=this.db.prepare('SELECT workspace,session FROM links WHERE doc=?').all(doc)
    const registry=this.host.get('workspaceRegistry')
    const eligible=()=>{
      const archived=new Set(registry.archivedSessionIds)
      const owners=new Map<string,string>()
      for(const {workspace,session} of links){
        if(typeof workspace==='string'&&typeof session==='string'&&!archived.has(session)
          &&registry.get(workspace)?.sessionIds.includes(session))owners.set(session,workspace)
      }
      return owners
    }
    if(!eligible().size)return []
    const {items}=await this.host.get('sessionController').list({},signal)
    const current=eligible()
    const selected=this.db.prepare('SELECT workspace,session FROM word_selection WHERE doc=?').get(doc)
    return items.flatMap(item=>{
      const workspace=current.get(item.sessionId)
      return workspace?[{id:item.sessionId,workspace,title:item.projections?.values.title||'未命名会话',updated:item.updatedAt,
        lastUsed:selected?.workspace===workspace&&selected.session===item.sessionId}]:[]
    }).sort((a,b)=>(b.updated??0)-(a.updated??0))
  }
  /** Never take over a main-chat source just because its deliverable was opened in Word. */
  ownedDocuments(dedicated?:string){
    const registry=this.host.get('workspaceRegistry')
    const archived=new Set(registry.archivedSessionIds)
    const members=new Map<string,Set<string>>()
    const rows=this.db.prepare(`SELECT l.workspace,l.session,l.doc,MAX(t.seq) AS latest
      FROM links l JOIN word_turns t ON t.session=l.session AND t.workspace=l.workspace AND t.doc=l.doc
      LEFT JOIN word_owned o ON o.session=l.session AND o.workspace=l.workspace
      WHERE o.session IS NOT NULL OR l.workspace=?
      GROUP BY l.workspace,l.session,l.doc ORDER BY latest DESC`).all(dedicated??null)
    const owned=new Map<string,Scope>()
    for(const row of rows){
      const {workspace,session,doc}=row
      if(typeof workspace!=='string'||typeof session!=='string'||typeof doc!=='string'||!uuid.test(doc)||
          archived.has(session)||owned.has(session))continue
      if(!members.has(workspace))members.set(workspace,new Set(registry.get(workspace)?.sessionIds??[]))
      if(members.get(workspace)?.has(session))owned.set(session,{workspace,session,doc})
    }
    return owned
  }
  private async agent(scope:Scope){
    this.linked(scope)
    const found=await this.host.get('sessionController').resolveAgent(scope.session)
    this.linked(scope)
    if(!('agent' in found))throw Error(unavailable)
    return found.agent
  }
  /** Session references only. Re-read a confirmed note from its original event after compaction. */
  private async history(scope:Scope,agent:Agent,signal:AbortSignal,display=false){
    const {workspace,doc,session}=scope
    const entries=this.db.prepare('SELECT doc,message,seq,note,cards FROM word_turns WHERE workspace=? AND session=? ORDER BY seq')
      .all(workspace,session) as Entry[]
    const shared=!!this.db.prepare('SELECT 1 FROM links WHERE workspace=? AND session=? AND doc<>?').get(workspace,session,doc)
    const lines=transcript(agent.session,entries,doc,shared,display)
    const last=entries.findLast(entry=>entry.doc===doc&&entry.note>0)
    if(!last||display)return {lines,note:''}
    let message=agent.session.deriveMessages().find(m=>m.id===last.message)
    if(!message){
      const record=await this.host.get('sessionQuery').readEvent({sessionId:session,seq:last.seq,before:0,after:0},signal)
      this.linked(scope)
      if(record.target.type==='user/message')message=record.target.data
    }
    if(!message||message.id!==last.message||message.source?.kind!=='user')throw Error('请核对任务摘要来源。')
    const note=visibleText(message).slice(-last.note)
    return {lines,note}
  }
  /** Called by the local bridge on real model output, never by editor RPC. */
  assessmentProgress(run:string){
    const job=[...this.jobs.values()].find(candidate=>candidate.id===run)
    if(!job||!job.streaming||job.settling||job.signal?.aborted)throw Error('本轮已结束。')
    this.linked(job)
    job.timer.refresh()
  }
  /** The frame supplies only a one-turn capability. Validate it again for every tool round. */
  modelContext(run:string):WordContext & {model:ModelSelection|undefined}{
    const job=[...this.jobs.values()].find(candidate=>candidate.id===run)
    if(!job||!job.streaming||job.settling||job.signal?.aborted)throw Error('本轮已结束。')
    this.linked(job)
    const preferences=this.host.get('mnemonMemory')?personalPreferences(job.agent.session.deriveMessages()):''
    return {lines:job.lines,session:job.session,note:job.note,preferences,model:job.model}
  }
  editorModel(kind:'docs'|'sheets'|'slides'){
    return this.choices.get(kind)
  }
  private pendingModel(workspace:string,doc:string){
    const draft=this.draft
    return draft&&draft.workspace===workspace&&draft.doc===doc?draft:undefined
  }
  private async available(selection:unknown,catalog:OfficeModelCatalog,signal:AbortSignal){
    if(!selection||typeof selection!=='object'||!('provider' in selection)||!('model' in selection))throw Error('请选择可用模型。')
    const {provider,model}=selection
    const group=typeof provider==='string'?catalog.groups.find(item=>item.id===provider):undefined
    const option=typeof model==='string'?group?.models.find(item=>item.id===model):undefined
    if(!option)throw Error('模型已不可用，请重新选择。')
    const reasoningEffort='reasoningEffort' in selection?selection.reasoningEffort:undefined
    if(reasoningEffort!==undefined && (typeof reasoningEffort!=='string' ||
      !option.reasoning?.efforts.some(effort=>effort.id===reasoningEffort)))throw Error('模型已不可用，请重新选择。')
    const next:ModelSelection={provider,model,...typeof reasoningEffort==='string'
      ?{reasoningEffort:reasoningEffort as ModelSelection['reasoningEffort']}:{}}
    try{await this.host.get('llm').resolveCallConfig(next)}
    catch{throw Error('无法切换模型，请核对可用模型后重试。')}
    signal.throwIfAborted()
    return next
  }
  private async models(input:Record<string,unknown>,signal:AbortSignal){
    const {kind,workspace,doc,session,selection}=input
    if(kind!=='docs'&&kind!=='sheets'&&kind!=='slides')throw Error('编辑器不可用。')
    let scope:Scope|undefined
    if(kind==='docs'&&typeof workspace==='string'&&typeof doc==='string'&&uuid.test(doc)){
      if(session!==undefined&&typeof session!=='string')throw Error(unavailable)
      scope={workspace,doc,session:session??''}
      if(scope.session)this.linked(scope)
      else this.members(workspace)
    }else if(session!==undefined&&session!=='')throw Error(unavailable)
    const agent=scope?.session?await this.agent(scope):undefined
    if(agent&&selection!==undefined)await agent.whenIdle()
    signal.throwIfAborted()
    const catalog=await this.catalog()
    let choice=this.choices.get(kind)
    if(scope){
      if(scope.session)this.linked(scope)
      choice=agent?agent.model.current():this.pendingModel(scope.workspace,scope.doc)?.model
    }
    if(selection!==undefined){
      choice=await this.available(selection,catalog,signal)
      if(agent&&scope){
        this.linked(scope)
        if(agent.status!=='idle')throw Error('当前回复尚未结束，请稍后重试。')
        agent.model.select(choice)
      }else if(scope){
        this.members(scope.workspace)
        this.draft={workspace:scope.workspace,doc:scope.doc,model:choice}
      }
    }
    signal.throwIfAborted()
    if(choice)this.choices.set(kind,choice)
    else this.choices.delete(kind)
    return {current:choice??catalog.default,groups:catalog.groups,failures:catalog.failures.map(({id,name})=>({id,name,message:'模型目录暂不可用'}))}
  }
  private async begin(scope:Scope,name:string,text:string,signal:AbortSignal,note='',previous='',previousWorkspace=scope.workspace,cards:string|null=null){
    const {workspace,doc}=scope
    const controller=this.host.get('sessionController')
    let {session}=scope
    if(note){
      if(!previous||session&&(previous!==session||previousWorkspace!==workspace))throw Error('请选择当前文档的来源会话。')
      this.linked({workspace:previousWorkspace,doc,session:previous})
    }
    let initial:ModelSelection|undefined
    if(!session){
      const pending=this.pendingModel(workspace,doc)
      if(pending){
        initial=await this.available(pending.model,await this.catalog(),signal)
        if(pending!==this.draft)throw Error('已切换模型，请重新发送。')
      }
      this.members(workspace)
      session=randomUUID()
      const created=await controller.create({workspaceId:workspace,sessionId:session})
      if(created.sessionId!==session)throw Error('创建会话失败，请重新选择。')
      this.link(workspace,doc,session)
      this.db.prepare('INSERT INTO word_owned VALUES(?,?)').run(session,workspace)
      await controller.rename({sessionId:session,title:text.replace(/\s+/g,' ').slice(0,48)})
    }
    const agent=await this.agent({workspace,doc,session})
    if(agent.status!=='idle'||this.jobs.has(session))throw Error('这条会话正在回复，请稍后再发。')
    if(initial){
      agent.model.select(initial)
      this.draft=undefined
    }
    const old=await this.history({workspace,doc,session},agent,signal)
    signal.throwIfAborted()
    this.linked({workspace,doc,session})
    if(note)this.linked({workspace:previousWorkspace,doc,session:previous})
    if(agent.status!=='idle'||this.jobs.has(session))throw Error('这条会话正在回复，请稍后再发。')
    const job:Job={cards,workspace,doc,session,agent,lines:old.lines,note:note||old.note,noteLength:note.length,id:randomUUID(),streaming:false,settling:false,
      update:Promise.withResolvers(),preview:'',start:Promise.withResolvers(),end:Promise.withResolvers(),reply:Promise.withResolvers(),
      timer:setTimeout(()=>this.cancel(job),30000)}
    this.jobs.set(session,job)
    try{
      agent.followup(Object.freeze({id:job.id,role:'user',source:Object.freeze({kind:'user'}),
        content:Object.freeze([Object.freeze({type:'text',text:'Word · '+name+'\n'+text+(note?noteLabel+note:'')})])}))
      if(!await job.start.promise||job.signal?.aborted)throw Error('智询未能启动本轮，请检查模型与会话状态。')
      this.linked(job)
      clearTimeout(job.timer)
      job.timer=setTimeout(()=>this.cancel(job),600000)
      return {session,run:job.id}
    }catch(error){this.cancel(job);throw error}
  }
  async request(value:Record<string,unknown>,signal:AbortSignal):Promise<unknown>{
    if(value.op==='officeModels')return this.models(value,signal)
    const {op,workspace,doc,session='',run,text,name}=value
    if(typeof workspace!=='string'||!workspace||typeof doc!=='string'||!uuid.test(doc)||typeof session!=='string')throw Error('请重新打开文档并选择会话。')
    const scope={workspace,doc,session}
    const controller=this.host.get('sessionController')
    if(op==='list'){
      const ids=this.db.prepare('SELECT session FROM links WHERE workspace=? AND doc=?').all(workspace,doc)
      const members=this.members(workspace)
      const wanted=new Set(ids.map(row=>String(row.session)).filter(id=>members.has(id)))
      if(!wanted.size)return []
      const {items}=await controller.list({},signal)
      const active=this.members(workspace)
      return items.filter(item=>wanted.has(item.sessionId)&&active.has(item.sessionId))
        .sort((a,b)=>(b.updatedAt??0)-(a.updatedAt??0))
        .map(item=>({id:item.sessionId,title:item.projections?.values.title||'未命名会话',updated:item.updatedAt}))
    }
    if(op==='read'||op==='summary'||op==='page'){
      const agent=await this.agent(scope)
      const {lines,note}=await this.history(scope,agent,signal,op!=='summary')
      this.linked(scope)
      if(op==='page'){
        // Older pages and background save receipts must not change the selected conversation.
        if(value.before===undefined&&!signal.aborted)this.remember(scope)
        const end=typeof value.before==='number'&&Number.isSafeInteger(value.before)
          ?Math.max(0,Math.min(value.before,lines.length)):lines.length
        const earlier=Math.max(0,end-200)
        return {items:lines.slice(earlier,end),earlier}
      }
      return op==='summary'?taskBrief(lines,note):lines.slice(-200)
    }
    if(op==='bind'){
      if(value.firstSave===true && typeof value.previous==='string'&&uuid.test(value.previous)){
        const previous=value.previous
        const active=this.members(workspace)
        if(this.draft?.doc===previous&&this.draft.workspace===workspace)this.draft.doc=doc
        for(const row of this.db.prepare('SELECT session FROM links WHERE workspace=? AND doc=?').all(workspace,previous)){
          if(typeof row.session==='string'&&active.has(row.session))this.link(workspace,doc,row.session)
        }
        this.db.prepare('UPDATE word_turns SET doc=? WHERE workspace=? AND doc=?').run(doc,workspace,previous)
        const selected=this.db.prepare('SELECT session FROM word_selection WHERE doc=? AND workspace=?').get(previous,workspace)
        if(typeof selected?.session==='string'&&active.has(selected.session)){
          this.db.prepare(`UPDATE OR REPLACE word_selection SET doc=? WHERE doc=? AND workspace=?
            AND EXISTS(SELECT 1 FROM links WHERE workspace=? AND doc=? AND session=?)`)
            .run(doc,previous,workspace,workspace,doc,selected.session)
        }
        return true
      }
      const previous=value.previous
      if(typeof previous!=='string'||!uuid.test(previous))throw Error(unavailable)
      this.linked({...scope,doc:previous})
      this.link(workspace,doc,session)
      return true
    }
    if(op==='start'&&typeof text==='string'&&text.trim()&&text.length<=100000&&typeof name==='string'&&name.length<=256){
      const {note='',previous='',previousWorkspace=workspace}=value
      if(typeof previousWorkspace!=='string')throw Error('来源会话不可用。')
      if(typeof note!=='string'||note.length>1600||typeof previous!=='string')throw Error('任务摘要无效。')
      const job=await this.begin(scope,name.replace(/[\r\n]/g,' '),text.trim(),signal,note.trim(),previous,previousWorkspace,messageCards(value.attachments))
      this.remember({...scope,session:job.session})
      return job
    }
    if(op==='saved'&&typeof run==='string'&&typeof name==='string'&&name.length<=256){
      const edit=this.edits.get(run)
      if(!edit||edit.session!==session||edit.workspace!==workspace||edit.doc!==doc)return false
      this.linked(scope)
      this.edits.delete(run)
      const saved=await this.begin(scope,name,'保存文档',signal)
      return this.request({...scope,run:saved.run,op:'finish',text:'已保存。'},signal)
    }
    const job=this.jobs.get(session)
    if(!job||job.workspace!==workspace||job.doc!==doc||run!==job.id||job.settling)throw Error('本轮已结束，请检查文档。')
    if(op==='cancel'){this.cancel(job);return true}
    try{this.linked(job)}catch(error){this.cancel(job);throw error}
    if(op==='check')return true
    if(op==='progress'&&typeof text==='string'&&text.length<=200000){
      job.preview=text
      job.update.resolve()
      return true
    }
    if(op==='finish'&&typeof text==='string'&&text.length<=200000){
      job.settling=true
      job.reply.resolve(text||'未收到回复。')
      if(!await job.end.promise || !await this.host.get('sessions').flush(job.agent.session))throw Error('未能确认会话保存，请在智询中核对。')
      if(value.mutated===true){
        for(const [key,prior] of this.edits)if(prior.doc===doc&&prior.workspace===workspace&&prior.session===session)this.edits.delete(key)
        this.edits.set(job.id,scope)
      }
      return true
    }
    throw Error('不支持的会话操作。')
  }
}
