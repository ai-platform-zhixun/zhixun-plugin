import type { WorkbenchHistory } from '@zx-build/dsh/client/ui-workspace/src/client/workbench-history.ts'
import type { OfficeView } from './client'
import { pathId, type Kind } from './home'
import type { officeRequest } from './word-client'

export type HistoryService={registerWorkbenchHistory(source:WorkbenchHistory):()=>void}
type Chat={projectId:string;chatId:string}
type Target={kind:Kind;key?:string;path:string;session?:string;doc?:string}&Partial<Chat>
const delay=()=>new Promise<void>(resolve=>window.setTimeout(resolve,100))

export function connectHistory(service:HistoryService,views:Record<Kind,OfficeView>,request:typeof officeRequest,
  show:(kind:Kind)=>void,busy:()=>boolean,setBusy:(value:boolean)=>void){
  const lifetime=new AbortController()
  let dispose:(()=>void)|undefined
  let revision=0
  let hidden=new Set<string>()
  async function active(){
    const ids:Partial<Record<Kind,string>>={}
    await Promise.all((['sheets','slides'] as const).map(async kind=>{
      const view=views[kind]
      if(!view.hasSession||view.state.path||!view.state.ready||view.problem)return
      const chat=await view.request<Chat|null>('chat-id').catch(()=>null)
      if(chat?.chatId.startsWith('unsaved-'))ids[kind]=chat.chatId
    }))
    return ids
  }
  async function resume(key:string){
    if(busy())throw Error('正在打开文件，请稍后再试。')
    setBusy(true)
    try{
      const target=await request<Target>({op:'historyOpen',key,active:await active()},lifetime.signal)
      const {kind,path}=target
      const editor=views[kind]
      const same=editor.hasSession&&pathId(editor.state.path)===pathId(path)
      if(!path&&!same)throw Error('未保存的文件已关闭，无法恢复该会话。')
      if(editor.state.writing)throw Error('请等待当前生成结束，或先停止生成。')
      if(!same&&editor.state.dirty)throw Error('请先保存当前文件，再打开其他会话。')
      await editor.ensure()
      // Word publishes its status on a timer. Let the editor check the live path even if the snapshot still matches.
      if(!same||(kind==='docs'&&path)){
        const result=await editor.request<boolean|'cancelled'|'prompt'>(kind==='sheets'?'recent':'catalog-open',{key:target.key})
        if(result==='cancelled')throw Error('已取消打开，原文件未改变。')
        if(!result)throw Error('未能打开原文件，请检查文件位置。')
        editor.hasSession=true
        if(result==='prompt'){show(kind);return}
      }
      // A workbook may need a visible grid to finish mounting. The native engine restores its own model context.
      if(kind==='sheets')show(kind)
      await editor.ensure()
      await restoreChat(editor,target,lifetime.signal,show)
    }finally{setBusy(false)}
  }
  const search:WorkbenchHistory['search']=async(query,signal,limit)=>
    request({op:'historySearch',query,limit,active:await active()},AbortSignal.any([signal,lifetime.signal]))
  function publish(ids:Set<string>){
    if(dispose&&hidden.size===ids.size&&[...ids].every(id=>hidden.has(id)))return
    hidden=ids
    const previous=dispose
    dispose=service.registerWorkbenchHistory({sessionIds:hidden,open:resume,search})
    previous?.()
  }
  async function refresh(){
    const ticket=++revision
    try{
      const ids=await request<string[]>({op:'historyIds'},lifetime.signal)
      if(ticket===revision&&!lifetime.signal.aborted)publish(new Set(ids))
    }catch{/* Keep the last verified ownership snapshot during a reconnect. */}
  }
  publish(hidden)
  void refresh()
  return {
    refresh,
    created(id:string){revision++;publish(new Set([...hidden,id]));void refresh()},
    close(){lifetime.abort();dispose?.()},
  }
}

export async function restoreChat(editor:OfficeView,target:Target,signal:AbortSignal,show:(kind:Kind)=>void){
  const {kind,path,doc,session}=target
  await editor.request('show-chat')
  const deadline=Date.now()+15000
  do{
    if(signal.aborted)throw Error('工作台会话已关闭。')
    if(pathId(editor.state.path)===pathId(path)){
      if(kind==='docs'){
        if(await editor.request<boolean>('resume-chat',{doc,session})){show(kind);return}
      }else{
        const actual=await editor.request<Chat|null>('chat-id')
        if(actual&&actual.projectId===target.projectId&&actual.chatId===target.chatId){
          if(kind!=='sheets')show(kind)
          return
        }
      }
    }
    await delay()
  }while(Date.now()<deadline)
  throw Error('文件与会话未能匹配，请重新搜索。')
}
