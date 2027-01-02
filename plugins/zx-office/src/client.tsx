import {chooseSaveAs,writeLocal} from './web/save-as'
import {replyCommand} from './reply-transfer'
import {chooseDelivery,type DeliveryService} from './web/delivery-dialog'
import {restoreChat,type HistoryService} from './history-client'
import {confirmedSave} from './web/save-state'
import { officeRequest, wordClient, type WordClient } from './word-client'
import { officeAddress, recentFiles } from './office-start'
import { useEffect, useState, useRef } from 'react'
import { Home, pathId, type Recent, type Kind } from './home'
import styles from './office.css'
import waitStyles from './generation-wait.css'
import {openAttachment,type PanelPreview} from './attachment-bridge'
import { FilePanel } from './sheets'
import {ReadOnly} from './preview'
import {pages,type Page} from './home-tasks.ts'
import homeStyles from './home.css'
import wordHomeStyles from './word-home.css'
import type {WordTemplate} from './word-templates'
import { askRecovery, askBeforeSwitch } from './recovery-dialog'

import {BrowserFiles,browserStyles} from './web/files'
import {wordAction,type Picture} from './web/word-files'
import {wordPicker,wordPicture} from './web/word-picker'
import {outputName} from './web/word-output'

declare const ZX_OFFICE_WEB:boolean
const web=typeof ZX_OFFICE_WEB!=='undefined'&&ZX_OFFICE_WEB
export const name = 'zx-office'
export const inject = web?['slots']:['slots','layout','workspaces','uiWorkspace']
type Context = WordClient & {
  get(service:'sidebarPanelPreview'):PanelPreview|undefined
  layout: { selectPanel(panel: string | null, options?: { collapseSidebar?: boolean }): void }
  slots: {
    inject(name: string, register: () => () => void): () => void
    register(options:{name:'deliverables.file.actions';id:string},component:ReturnType<typeof wordClient>['Action']):()=>void
    register(options:{name:'conversation.chat.assistant-actions';id:string;order:number},component:ReturnType<typeof wordClient>['Reply']):()=>void
    register(options: { name: string; key: string }, panel: () => React.JSX.Element): () => void
  }
  effect(effect: () => () => void, label: string): void
}
type State = { path?:string; name: string; dirty: boolean; ready: boolean; writing?: boolean; progress?:string; hasFile?:boolean;scope?:string;sheet?:string }
type Answer = { resolve(value: unknown): void; reject(error: Error): void; timer: number }

// Keep one live browsing context across workbench switches. Moving or removing
// the iframe on unmount would silently lose edits in the renderer.
export class OfficeView {
  private waitingForReady = false
  readonly frame = document.createElement('iframe')
  readonly pending = new Map<string, Answer>()
  state: State = { name:'文档工作台', dirty:false, ready:false }
  url = ''
  loading = false
  problem = ''
  active: HTMLElement | undefined
  onChange: (() => void) | undefined
  onPreview?: (name:string,port:MessagePort)=>void
  onHome: (() => void) | undefined
  readonly changes=new EventTarget()
  besideKey?:string
  hasSession=false
  async prepareNew(){
    const {dirty,path,name,writing}=this.state
    if(writing)throw Error('请等待智询写作完成，或先停止生成。')
    const choice=dirty&&path?await askBeforeSwitch(name,'new'):undefined
    if(choice==='cancel')return false
    return this.request<boolean>('prepare-new',{choice,path})
  }
  async ensure(){
    if(!this.url&&!this.problem)await this.start()
    if(this.problem)throw Error(this.problem)
    if(this.state.ready)return
    await new Promise<void>((resolve,reject)=>{
      const finish=(error?:string)=>{
        clearTimeout(timer)
        this.changes.removeEventListener('state',check)
        if(error)reject(Error(error))
        else resolve()
      }
      const timer=window.setTimeout(()=>{
        this.waitingForReady=!!this.browser&&!this.problem
        finish(this.waitingForReady?'编辑器仍在启动，就绪后可继续。':'编辑器启动超时，请重试。')
      },35000)
      const check=()=>{
        if(this.problem)finish(this.problem)
        else if(this.state.ready)finish()
      }
      this.changes.addEventListener('state',check)
    })
  }
  private get layoutKey(){ return 'zx-office.ribbon.'+this.kind }
  file?:Recent
  constructor(readonly kind:Kind='docs',readonly browser?:BrowserFiles) {
    if(browser&&kind==='docs')this.word=input=>browser.assistant(this.file,input)
    this.frame.title = kind==='docs'?'Word 文档编辑器':kind==='slides'?'PPT 演示文稿编辑器':'Excel 表格编辑器'
    this.frame.className = kind==='docs'?'zx-office-frame':'zx-office-frame zx-'+kind+'-frame'
    this.frame.allow = 'clipboard-read; clipboard-write; local-fonts'
    this.frame.referrerPolicy = 'no-referrer'
    this.frame.hidden = true
    window.addEventListener('message', this.receive)
  }
  word?:(input:Record<string,unknown>)=>Promise<unknown>
  refreshModels(){
    if(this.url)this.frame.contentWindow?.postMessage({type:'zx-office:refresh-models'},new URL(this.url).origin)
  }
  notifyWord(){
    if(this.url)this.frame.contentWindow?.postMessage({type:'zx-word:refresh'},new URL(this.url).origin)
  }
  private cancelRecovery?:()=>void
  private receive = (e: MessageEvent) => {
    if (!this.url || e.source !== this.frame.contentWindow || e.origin !== new URL(this.url).origin) return
    const data = e.data
    if(data?.type==='zx-office:preview'||this.kind==='docs'&&data?.type==='zx-word:preview'){
      const port=e.ports[0]
      if((this.kind==='docs'||this.kind==='sheets')&&this.active&&!this.frame.hidden&&this.onPreview&&port&&e.ports.length===1&&
         typeof data.name==='string'&&data.name.length<=300&&!/[\\/]/.test(data.name))this.onPreview(data.name,port)
      else port?.close()
      return
    }
    if(data?.type==='zx-office:models'&&e.ports.length===1){
      const port=e.ports[0]!
      const {selection,session,workspace,doc}=data
      void (async()=>{
        if(selection!==undefined&&(!this.active||this.frame.hidden))throw Error('请回到当前编辑器再切换模型。')
        if(session&&this.kind!=='docs')throw Error('会话不可用。')
        const input={op:'officeModels',kind:this.kind,session,workspace,doc,selection}
        if(this.browser&&this.problem)throw Error('编辑器已断开，请先重新连接。')
        if(this.browser)return this.browser.assistant(this.file,input)
        if(session){
          if(!this.word)throw Error('文档会话不可用。')
          return this.word(input)
        }
        return officeRequest(input)
      })().then(value=>port.postMessage({value}),err=>port.postMessage({error:err.message})).finally(()=>port.close())
      return
    }
    if(data?.type==='zx-office:switch'&&e.ports.length===1){
      const port=e.ports[0]!
      const answer=async()=>{
        if(!this.pending.has(data.id)&&!(data.id===undefined&&this.active&&!this.frame.hidden&&this.kind!=='docs'))return 'cancel'
        return askBeforeSwitch(String(data.name).slice(0,260),data.named?'open':'untitled')
      }
      void answer().then(choice=>port.postMessage(choice)).finally(()=>port.close())
      return
    }
    if(data?.type==='zx-office:recover' && (this.kind==='docs'||this.kind==='slides') && e.ports.length===1){
      this.cancelRecovery?.()
      this.cancelRecovery=askRecovery(e.ports[0]!,String(data.name).slice(0,260),data.newer===true)
      return
    }
    if(data?.type==='zx-skills'&&typeof data.id==='string'){
      const respond=(fields:object)=>this.frame.contentWindow?.postMessage({type:'zx-skills-result',id:data.id,...fields},e.origin)
      const key='zx-office.skills.'+this.kind
      void (async()=>{
        const hidden:string[]=JSON.parse(localStorage.getItem(key)||'[]')
        if(typeof data.toggle==='string'){
          const next=hidden.includes(data.toggle)?hidden.filter(n=>n!==data.toggle):hidden.concat(data.toggle)
          localStorage.setItem(key,JSON.stringify(next))
          return next
        }
        if(data.name!==undefined&&(typeof data.name!=='string'||hidden.includes(data.name)))throw Error('技能已停用')
        const route=typeof data.query==='string'
        const args=route?{op:Array.isArray(data.select)?'officeDiscover':'officeRoute',query:data.query,select:data.select,hidden}:{op:'officeSkills',name:data.name}
        const response=this.browser?await this.browser.skills(this.file,args):await fetch('api/zx-office',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({origin:location.origin,kind:this.kind,...args}),signal:AbortSignal.timeout(route?13000:8000)})
        const {value,error}=await response.json()
        if(!response.ok||!value)throw Error(error||'技能库暂不可用')
        if(route){
          const disabled=JSON.parse(localStorage.getItem(key)||'[]')
          return value.filter((item:{name:string})=>!disabled.includes(item.name))
        }
        return data.name===undefined?{...value,hidden}:value
      })().then(value=>respond({value}),()=>respond({error:'技能不可用，请刷新列表后重试。'}))
      return
    }
    if(data?.type==='zx-word:request'&&this.word&&typeof data.id==='string'){
      const file=this.file
      const reply=(fields:object)=>{
        if(this.file===file)this.frame.contentWindow?.postMessage({type:'zx-word:reply',id:data.id,...fields},e.origin)
      }
      void this.word(data.input).then(value=>reply({value}),err=>reply({error:err.message}))
      return
    }
    if (data?.type === 'genoffice:disconnected') {
      this.waitingForReady=false
      this.cancelRecovery?.()
      // The iframe survives a lost socket so the user can copy unsaved text.
      // It cannot inspect the working copy or refresh models until reconnected.
      if(this.browser)this.state={...this.state,ready:false}
      this.problem = this.kind==='docs'?'编辑器已断开，请先复制未保存的文字再重新连接。':this.kind==='slides'?'演示文稿已断开。重连前请核对未保存的内容。':'表格连接已断开，请先复制未保存的数据。重连后可从最近记录检查恢复副本。'
      for(const entry of this.pending.values()){clearTimeout(entry.timer);entry.reject(Error('连接已断开，请先核对文档状态。'))}
      this.pending.clear()
      this.changes.dispatchEvent(new Event('state'))
      this.onChange?.()
    }
    if (data?.type==='zx-office:home' && this.active && !this.frame.hidden) this.onHome?.()
    if (data?.type==='zx-office:density' && ['full','compact','collapsed'].includes(data.density)) {
      try { localStorage.setItem(this.layoutKey,data.density) } catch { /* Editor still works without preferences. */ }
      return
    }
    if (data?.type !== 'zx-office') return
    if (data.state) {
      if(this.browser&&this.file){
        if(data.state.path!=='/office/'+this.file.key)return
        // Only an outstanding startup timeout is reversible. An actual socket
        // loss requires a new authenticated connection, even for the same file.
        if(this.waitingForReady&&data.state.ready===true){
          this.waitingForReady=false
          this.problem=''
        }
        this.state={...data.state,name:this.file.name,ready:!this.problem&&data.state.ready}
      }else this.state=data.state
      this.onChange?.()
      this.changes.dispatchEvent(new Event('state'))
    }
    const request = this.pending.get(data.id)
    if (!request) return
    this.pending.delete(data.id)
    clearTimeout(request.timer)
    if (data.error) request.reject(Error(data.error))
    else request.resolve(data.value)
  }
  async start() {
    if (this.loading) return
    if(this.browser&&this.state.dirty&&!confirm('重新连接会放弃未保存内容，是否继续？'))return
    this.loading = true
    this.waitingForReady=false
    this.problem = ''
    this.onChange?.()
    try {
      let url:URL
      if(this.browser){
        if(!this.file)throw Error('请先选择文档。')
        url=this.browser.url(this.file)
        if(this.kind==='docs'&&this.besideKey===this.file.key)url.searchParams.set('zxBeside','1')
      }else{
        url=new URL(await officeAddress(location.origin))
        if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.pathname!=='/docs/')throw Error('编辑器地址无效')
      }
      url.pathname='/'+this.kind+'/'
      try {
        const density = localStorage.getItem(this.layoutKey)
        if(density && ['full','compact','collapsed'].includes(density))url.searchParams.set('zxDensity',density)
      } catch { /* No stored layout. */ }
      this.url = url.href
      this.state.ready = false
      this.frame.src = this.url
      if (!this.frame.isConnected) document.body.appendChild(this.frame)
      if (this.active) this.place()
    } catch (e) { this.problem = e instanceof Error ? e.message : '无法启动文档编辑器' }
    finally { this.loading = false; this.changes.dispatchEvent(new Event('state')); this.onChange?.() }
  }
  place = () => {
    const bounds = this.active?.getBoundingClientRect()
    const wasHidden=this.frame.hidden
    this.frame.hidden = !bounds || !bounds.width || !bounds.height || !this.active?.getClientRects().length
    // A navigating iframe still receives messages in the previous document.
    // A fresh editor loads its own catalog once the file connection opens.
    if(wasHidden&&!this.frame.hidden&&(!this.browser||this.state.ready))this.refreshModels()
    if (bounds) Object.assign(this.frame.style,{ left:bounds.x+'px', top:bounds.y+'px',
      width:bounds.width+'px', height:bounds.height+'px' })
  }
  request<T>(op:string, args:object = {}) {
    return new Promise<T>((resolve,reject) => {
      if (!this.frame.contentWindow || !this.state.ready || this.problem) return reject(Error('请等待文档就绪'))
      const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
      const timer = window.setTimeout(() => {
        this.pending.delete(id)
        reject(Error('未收到编辑结果，请先核对文档当前状态'))
      }, ['save','save-as','prepare-new','open','new','recent','catalog-open','pick'].includes(op) ? 300000 : 15000)
      this.pending.set(id,{resolve: value => resolve(value as T),reject,timer})
      this.frame.contentWindow.postMessage({ type:'zx-office:request', id, op, ...args },new URL(this.url).origin)
    })
  }
  close() {
    this.cancelRecovery?.()
    window.removeEventListener('message', this.receive)
    for (const req of this.pending.values()) { clearTimeout(req.timer); req.reject(Error('编辑器已关闭')) }
    this.pending.clear()
    this.frame.remove()
  }
}
export function apply(ctx: Context) {
  const browser=web?new BrowserFiles():undefined
  const views={docs:new OfficeView('docs',browser),sheets:new OfficeView('sheets',browser),slides:new OfficeView('slides',browser)}
  const all=Object.values(views)
  ctx.effect(()=>{
    const style=document.createElement('style')
    const css=styles+homeStyles+wordHomeStyles+waitStyles
    style.textContent=browser?browserStyles(css):css
    const warn=(e:BeforeUnloadEvent)=>{
      if(all.some(view=>view.state.dirty||view.state.writing)){e.preventDefault();e.returnValue=''}
    }
    if(browser)window.addEventListener('beforeunload',warn)
    document.head.append(style)
    return ()=>{for(const view of all)view.close();style.remove();window.removeEventListener('beforeunload',warn)}
  },'文档工作台编辑器')
  let selected:Kind|null=null
  let page:Page='home'
  let running=false
  const navigation=new EventTarget()
  const publish=()=>window.dispatchEvent(new CustomEvent('zx-office:page',{detail:selected??(page==='home'?'':page)}))
  function navigate(next:Page){
    if(running)return
    selected=null
    page=next
    navigation.dispatchEvent(new Event('change'))
    publish()
  }
  ctx.effect(()=>{
    const jump=(e:Event)=>{
      const value=(e as CustomEvent).detail
      if(pages.includes(value))navigate(value)
    }
    window.addEventListener('zx-office:navigate',jump)
    window.addEventListener('zx-office:current',publish)
    return ()=>{
      window.removeEventListener('zx-office:navigate',jump)
      window.removeEventListener('zx-office:current',publish)
    }
  },'文档工作台快捷入口')
  if(!browser&&location.origin==='dsh-app://app')ctx.effect(()=>{
    const deliver=async (id:unknown)=>{
      if(running)throw Error('文档工作台正在处理另一份文件。')
      const editor=views.docs
      if(!id){
        navigate('docs')
        ctx.layout.selectPanel(name,{collapseSidebar:true})
        return
      }
      if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw Error('请重新选择报告。')
      if(editor.state.dirty||editor.state.writing)throw Error('请先保存文档工作台中的修改，再打开报告。')
      running=true
      navigation.dispatchEvent(new Event('change'))
      try{
        await editor.ensure()
        const file=await officeRequest<Recent>({op:'quarterlyOpen',id})
        const opened=await editor.request<boolean|'cancelled'|'prompt'>('catalog-open',{key:file.key})
        if(!opened||opened==='cancelled')throw Error('打开已取消，报告仍保留在本机。')
        editor.hasSession=true
        selected='docs'
        page='docs'
        publish()
        ctx.layout.selectPanel(name,{collapseSidebar:true})
      }finally{
        running=false
        navigation.dispatchEvent(new Event('change'))
      }
    }
    const receive=(event:Event)=>{
      const {id,finish}=(event as CustomEvent).detail??{}
      if(typeof finish!=='function'||event.defaultPrevented)return
      event.preventDefault()
      void deliver(id).then(()=>finish(),err=>finish(err.message))
    }
    window.addEventListener('zx-office:quarterly',receive)
    return ()=>window.removeEventListener('zx-office:quarterly',receive)
  },'本机季度报告')
  if(browser)ctx.effect(()=>{
    const host=(window as Window & {__ZHIXUN_WORKBENCH__?:Partial<HistoryService & DeliveryService>}).__ZHIXUN_WORKBENCH__
    const lifetime=new AbortController()
    const show=(kind:Kind)=>{
      if(lifetime.signal.aborted)return
      selected=kind
      page=kind
      publish()
      navigation.dispatchEvent(new Event('change'))
    }
    const remove=host?.registerWorkbenchHistory?.({
      sessionIds:new Set<string>(),
      search:(query,signal,limit)=>browser.enabled?browser.history({query,limit},signal):Promise.resolve([]),
      async open(key){
        if(running)throw Error('正在打开文件，请稍后再试。')
        running=true
        navigation.dispatchEvent(new Event('change'))
        try{
          const result=await browser.history<{file:Recent;session?:string;doc?:string;chatId?:string;projectId?:string}>({key},lifetime.signal)
          if(lifetime.signal.aborted)return
          const {file}=result,editor=views[file.kind]
          const same=editor.hasSession&&editor.file?.key===file.key&&!editor.problem
          if(editor.state.writing||editor.loading)throw Error('请等待当前操作完成。')
          if(!same&&editor.state.dirty)throw Error('请先保存当前文件，再打开其他会话。')
          if(!same){
            editor.file=file
            editor.state={name:file.name,ready:false,dirty:false}
            editor.hasSession=true
            await editor.start()
          }
          if(lifetime.signal.aborted)return
          show(file.kind)
          await editor.ensure()
          if(lifetime.signal.aborted||editor.file?.key!==file.key)return
          await restoreChat(editor,{...result,kind:file.kind,path:'/office/'+file.key},lifetime.signal,show)
        }finally{
          running=false
          navigation.dispatchEvent(new Event('change'))
        }
      }
    })
    const release=host?.registerOfficeDelivery?.(async(payload,signal,current)=>{
      if(running)throw Error('正在打开文件，请稍后再试。')
      running=true
      const valid=()=>current()&&!signal.aborted&&!lifetime.signal.aborted
      navigation.dispatchEvent(new Event('change'))
      try{
        const reply='reply' in payload?payload.reply:undefined
        const attachment='file' in payload?payload:undefined
        const markdown=attachment&&/\.(md|markdown)$/i.test(attachment.file.name)
        const kind='reply' in payload?payload.reply.kind:markdown?'docs':browser.kind(payload.file)
        if(reply){
          if('reply' in payload&&payload.beside&&reply.materials)throw Error('请在独立 Word 中带入材料。')
          replyCommand(kind,reply.text,'/office/new',reply.materials)
        }
        const editor=views[kind]
        function ready(){
          if(editor.state.writing||editor.loading)throw Error('请等待当前操作完成。')
          if(editor.state.dirty)throw Error('请先保存当前文件，再打开聊天成果。')
          return valid()
        }
        if(!ready())return
        let text=reply?.text
        if(attachment&&markdown){
          const {file}=attachment
          if(file.size>400000)throw Error('请使用十万字以内的 UTF-8 文本。')
          try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
          catch{throw Error('无法读取 UTF-8 文本。')}
          if(!text.trim()||text.length>100000||text.includes('\0'))throw Error('请使用非空、十万字以内的 UTF-8 文本。')
        }
        await browser.list()
        if(!ready())return
        if(reply&&kind!=='docs'&&!browser.enabled)throw Error('此环境未启用助手，请返回原会话。')
        const result=attachment&&!markdown?await browser.delivered(attachment.file,attachment.source,'',signal):
          {file:await browser.create(kind),changed:false}
        if(!ready())return
        let row=result.file
        if(attachment&&result.changed){
          const {file,source}=attachment
          const choice=await chooseDelivery(file.name,[signal,lifetime.signal])
          if(!choice||!ready())return
          if(choice==='original')row=(await browser.delivered(file,source,choice,signal)).file
        }
        if(!ready())return
        if(!editor.hasSession||editor.file?.key!==row.key||editor.problem){
          editor.besideKey=kind==='docs'&&'reply' in payload&&payload.beside===true?row.key:undefined
          editor.file=row
          editor.state={name:row.name,ready:false,dirty:false}
          editor.hasSession=true
          await editor.start()
        }
        if(!valid())return
        show(kind)
        await editor.ensure()
        if(text&&valid()&&editor.file?.key===row.key){
          const command=replyCommand(kind,text,'/office/'+row.key,reply?.materials)
          const accepted=await editor.request(command.op,command.data)
          if(command.op==='compose'&&!accepted)throw Error('助手尚未就绪。')
        }
      }catch(error){
        if(valid())window.alert(error instanceof Error?error.message:'打开成果失败。')
      }finally{
        running=false
        navigation.dispatchEvent(new Event('change'))
      }
    },async request=>{
      const editor=views.docs
      const file=editor.file
      const active=()=>!lifetime.signal.aborted&&!running&&page==='docs'&&selected==='docs'&&
        editor.file===file&&!editor.problem&&editor.state.ready&&!editor.state.writing&&!editor.loading
      if(!file||!active())throw Error('请先打开 Word 并等待编辑器就绪。')
      const path='/office/'+file.key
      const result=await editor.request(request.key?'chat-apply':'chat-capture',{path,key:request.key,text:request.text})
      if(!active())throw Error('当前文件已发生变化，请核对后重试。')
      return result
    })
    return ()=>{lifetime.abort();release?.();remove?.()}
  },'文档工作台历史')
  if(!browser&&typeof ctx.get==='function')ctx.effect(()=>{
    const words=wordClient(ctx,views,kind=>{
      selected=kind
      page=kind
      publish()
      navigation.dispatchEvent(new Event('change'))
      ctx.layout.selectPanel(name, { collapseSidebar: true })
    },()=>running)
    const remove=ctx.slots.inject('deliverables.file.actions',()=>ctx.slots.register({name:'deliverables.file.actions',id:name},words.Action))
    const removeReply=ctx.slots.inject('conversation.chat.assistant-actions',()=>ctx.slots.register({
      name:'conversation.chat.assistant-actions',id:'zx-office-reply',order:20
    },words.Reply))
    return ()=>{removeReply();remove();words.close()}
  },'Word 会话与成果')
  function Panel(){
    const [,update]=useState(0)
    const input=useRef<HTMLInputElement>(null)
    const picker=useRef<{target:Kind;prompt?:string}>({target:'docs'})
    const kind=selected
    const [files,setFiles]=useState<Recent[]>([])
    const [openingKey,setOpeningKey]=useState<string>()
    const [preview,setPreview]=useState<Recent>()
    const [issue,setIssue]=useState('')
    useEffect(()=>{
      if(kind!=='docs'&&kind!=='sheets')return
      let close:(()=>void)|undefined
      views[kind].onPreview=(name,port)=>{
        const service=ctx.get?.('sidebarPanelPreview')
        if(!service?.open){port.close();setIssue('请更新智询客户端后再预览附件。');return}
        try{close=openAttachment(service,name,port)}
        catch{setIssue('请返回文档工作台重试。')}
      }
      return ()=>{views[kind].onPreview=undefined;close?.()}
    },[kind])
    const busy=running
    useEffect(()=>{
      const notify=()=>update(n=>n+1)
      navigation.addEventListener('change',notify)
      return ()=>navigation.removeEventListener('change',notify)
    },[])
    const [ready,setReady]=useState(false)
    const [reload,refresh]=useState(0)
    const [,render]=useState(0)
    const view=kind?views[kind]:null
    const docs=views.docs
    useEffect(()=>{
      if(!browser||!kind)return
      const editor=views[kind]
      const lifetime=new AbortController()
      const receive=(event:MessageEvent)=>{
        if(!['zx-word:file','zx-word:download'].includes(event.data?.type)||!editor.url||event.source!==editor.frame.contentWindow||
          event.origin!==new URL(editor.url).origin||event.ports.length!==1)return
        const port=event.ports[0]!
        const file=editor.file
        const active=()=>!!file&&editor.file===file&&selected===kind&&!!editor.active&&!editor.frame.hidden&&
          !lifetime.signal.aborted&&editor.state.ready&&!editor.problem&&!editor.state.writing&&!editor.loading
        if(event.data.type==='zx-word:download'){
          const {id,blob,ext,map}=event.data
          const types:Record<string,string>=map===true?
            {png:'image/png',svg:'image/svg+xml',mm:'application/x-freemind',xmind:'application/vnd.xmind.workbook'}:
            {pdf:'application/pdf',zip:'application/zip',png:'image/png',md:'text/markdown;charset=utf-8',html:'text/html;charset=utf-8'}
          try{
            if(kind!=='docs'&&(map||ext!=='pdf')||!active()||running||!file||id!==file.key||typeof ext!=='string'||!Object.prototype.hasOwnProperty.call(types,ext)||
              !(blob instanceof Blob)||blob.type!==types[ext]||!blob.size||blob.size>72*1024*1024)return port.postMessage(false)
            const link=document.createElement('a')
            link.download=outputName(file.name,map===true?'导图.'+ext:ext)
            link.href=URL.createObjectURL(blob)
            try{document.body.append(link);link.click();port.postMessage(true)}
            finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
          }finally{port.close()}
          return
        }
        const op=wordAction(event.data,file?.key,active()&&!running)
        if(!op||!file){port.postMessage(null);port.close();return}
        running=true
        setIssue('')
        void (async():Promise<Picture|null>=>{
          if(op==='save-as'){await saveAs(editor);return null}
          const choice=await wordPicker(browser,file.key,op==='image',lifetime.signal)
          if(!choice||!active())return null
          if(op==='image'){
            if('key' in choice)return null
            const picture=await wordPicture(browser,file.key,choice,active)
            return active()?picture:null
          }
          if(choice instanceof File&&browser.kind(choice)!==kind)throw Error('请选择当前编辑器支持的文件。')
          running=false
          if(choice instanceof File)await enter('open',kind,undefined,undefined,undefined,choice)
          else if('key' in choice&&choice.kind===kind)await enter('recent',kind,choice)
          return null
        })().then(result=>port.postMessage(result),error=>{
          port.postMessage(null)
          if(!lifetime.signal.aborted)setIssue(error instanceof Error?error.message:'文件操作失败，请重试。')
        }).finally(()=>{running=false;port.close()})
      }
      window.addEventListener('message',receive)
      return ()=>{lifetime.abort();window.removeEventListener('message',receive)}
    },[kind])
    const starting=browser?!ready&&!issue:!docs.state.ready&&!docs.problem
    function show(next:Kind|null){
      setPreview(undefined)
      selected=next
      publish()
      navigation.dispatchEvent(new Event('change'))
      setIssue('')
      setReady(false)
    }
    useEffect(()=>{
      if(view)return
      let live=true
      const notify=()=>{if(live)render(n=>n+1)}
      for(const editor of all)editor.changes.addEventListener('state',notify)
      // The host owns the local ledgers. Loading the Word frame in parallel
      // keeps the picker and disk monitor warm without delaying the list.
      void (browser?browser.list():recentFiles(location.origin)).then(rows=>{
        if(live)setFiles(rows)
      },err=>{
        if(!live)return
        setFiles([])
        setIssue(err instanceof Error?err.message:'读取最近文件失败')
      }).finally(()=>{if(live)setReady(true)})
      if(!browser)void docs.ensure().catch(err=>{
        if(!live||docs.state.ready||docs.problem)return
        // A renderer that never reports readiness must leave a retry path.
        docs.problem=err instanceof Error?err.message:'编辑器启动失败'
        notify()
      })
      return ()=>{
        live=false
        for(const editor of all)editor.changes.removeEventListener('state',notify)
      }
    },[view,reload])
    async function enter(action:'new'|'open'|'recent'|'resume',target:Kind='docs',file?:Recent,prompt?:string,template?:WordTemplate,upload?:File){
      if(running||starting&&!view)return
      if(browser&&action==='open'&&!upload){picker.current={target,prompt};input.current?.click();return}
      running=true
      setOpeningKey(file?.key)
      navigation.dispatchEvent(new Event('change'))
      setIssue('')
      let opening=false
      try{
        if(browser&&!browser.enabled&&prompt)throw Error('此环境尚未授权模型，请先手动编辑。')
        if(upload&&browser){
          const picked=browser.kind(upload)
          if(prompt&&picked!==target)throw Error('所选文件类型与当前任务不符，请重新选择。')
          target=picked
        }
        if(!browser&&action==='new'&&template?.id==='hr-quarterly'){
          if(docs.state.writing||docs.state.dirty)throw Error('请先保存当前修改，再使用新模板。')
          file=await officeRequest<Recent>({op:'quarterlyBlank'})
          template=undefined
          action='recent'
        }
        if(!browser&&action==='open'){
          const picked=await docs.request<Recent|null>('pick')
          if(!picked)return
          if(prompt&&picked.kind!==target)throw Error('所选文件类型与当前任务不符，请重新选择。')
          file=picked
        }
        const editor=views[file?.kind??target]
        // Word status can still describe the previous document after New.
        // catalog-open checks the live path before discarding or replacing anything.
        const same=browser?!preview&&editor.hasSession&&file&&file.key===editor.file?.key:editor.kind!=='docs'&&file&&!file.recovery&&editor.hasSession&&pathId(file)===pathId(editor.state.path)
        let deferred=false
        if(action!=='resume'&&!same){
          if(browser){
            const {dirty,name,writing}=editor.state
            if(writing)throw Error('请等待当前写作完成。')
            const choice=dirty?await askBeforeSwitch(name,action==='new'?'new':'open'):undefined
            if(choice==='cancel')return
            if(choice==='copy'&&!await saveAs(editor))return
            if(choice==='save')await saveRemote(editor,false)
            const personal=template?.id.startsWith('personal-')
            const row=file?await browser.fromArea(file):await browser.create(editor.kind,upload,personal?undefined:template?.id)
            if(editor.state.writing||editor.state.dirty&&choice!=='discard')throw Error('当前文件有新的修改，请保存后重试。')
            if(choice==='discard'&&editor.file&&!editor.problem)await browser.discard(editor.file)
            editor.file=row
            editor.state={name:row.name,ready:false,dirty:false}
            editor.hasSession=true
            await editor.start()
            show(editor.kind)
            try{await editor.ensure()}
            catch(err){
              editor.problem=err instanceof Error?err.message:'打开文件失败'
              editor.onChange?.()
              // The active view already displays this error. A second sticky
              // notice would survive the matching late ready notification.
              return
            }
            if(prompt&&!await editor.request<boolean>('compose',{key:prompt}))throw Error('助手未就绪，请从继续编辑进入。')
            if(personal&&template)await editor.request('draft',{blankPath:'/office/'+row.key,text:template.text,tone:template.tone})
            return
          }
          opening=true
          if(preview&&editor.problem&&!editor.hasSession)await editor.start()
          await editor.ensure()
          if(action==='new'&&!file&&editor.kind==='docs'&&editor.hasSession&&!await editor.prepareNew())return
          const op=file?(editor.kind==='sheets'?'recent':'catalog-open'):'new'
          const ok=template&&action==='new'&&editor.kind==='docs'
            ?await editor.request<boolean>('draft',template.id==='committee-minutes'||template.id==='open-source-review'?{master:template.id}:{text:template.text,tone:template.tone})
            :await editor.request<boolean|'prompt'|'cancelled'>(op,{key:file?.key,interactive:op==='catalog-open'&&editor.kind==='docs'})
          if(ok==='cancelled')return
          deferred=ok==='prompt'
          if(!ok)throw Error(file?'无法打开文件，请检查文件位置和格式。':'新建失败，请重试。')
          opening=false
        }
        editor.hasSession=true
        if(template)editor.notifyWord()
        if(editor.kind==='sheets')show(editor.kind)
        if(prompt&&!deferred){
          // Mount first. A replaced workbook may not initialize its grid until visible.
          await editor.ensure()
          const accepted=await editor.request<boolean>('compose',{key:prompt})
          if(!accepted)throw Error('助手未就绪，请从继续编辑进入。')
        }
        if(editor.kind!=='sheets')show(editor.kind)
      }catch(err){
        if(opening&&file&&!file.recovery&&!views[file.kind].state.dirty&&!views[file.kind].state.writing)setPreview(file)
        setIssue(err instanceof Error?err.message:'操作失败')
      }
      finally{setOpeningKey(undefined);running=false;navigation.dispatchEvent(new Event('change'))}
    }
    if(preview&&!view)return <ReadOnly key={preview.key} file={preview} browser={browser} issue={issue} busy={busy||!!browser&&!ready}
      back={()=>{setIssue('');setPreview(undefined)}} retry={()=>enter('recent',preview.kind,preview)}/>
    async function saveAs(editor:OfficeView){
      const file=editor.file
      if(!browser||!file)throw Error('请先选择文档。')
      const choice=await chooseSaveAs(file)
      if(!choice)return false
      const request=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5')
      const path='/office/'+file.key
      function check(){
        if(editor.file!==file||editor.problem||!editor.state.ready||editor.state.writing||editor.state.path!==path)
          throw Error('文件或连接已变化，请核对另存结果。')
      }
      check()
      let saved:Recent|null
      try{
        await browser.saveAs(file,request,'begin',choice.name)
        check()
        if(editor.state.dirty)await saveRemote(editor,false)
        check()
        saved=await browser.saveAs(file,request,'finish')
      }catch(error){
        await browser.saveAs(file,request,'cancel').catch(()=>{})
        throw error
      }
      if(!saved||saved.key===file.key||saved.kind!==editor.kind||saved.name!==choice.name)
        throw Error('无法核对另存文件，请查看最近文件。')
      check()
      if(editor.state.dirty)throw Error('工作副本已另存，仍有新的修改，请先保存。')
      // Reopen by its own id so subsequent saves and assistant sessions are
      // scoped to the new file. Never transfer local paths or file handles.
      editor.file=saved
      editor.state={name:saved.name,ready:false,dirty:false}
      await editor.start()
      await editor.ensure()
      if(choice.local){
        try{
          if(editor.file!==saved)throw Error()
          const bytes=await browser.snapshot(saved)
          if(editor.file!==saved)throw Error()
          await writeLocal(choice.local,bytes)
        }catch{throw Error('工作台已另存，本机写入未确认。请使用“下载副本”重试。')}
      }
      return true
    }
    async function saveRemote(editor:OfficeView,copy:boolean){
      if(!browser||!editor.file)throw Error('请先选择文档。')
      if(!copy||editor.state.dirty){
        const path='/office/'+editor.file.key
        if(!await editor.request<boolean>('save'))throw Error('尚未保存，请核对当前文件。')
        await confirmedSave(editor,path)
      }
      if(copy)await browser.download(editor.file)
      return true
    }
    async function run(op:string){
      if(!view)return false
      if(op==='new'||op==='open'){await enter(op,view.kind);return true}
      if(op==='save-copy'){
        if(running)return false
        running=true
        try{return await saveAs(view)}
        finally{running=false}
      }
      if(op==='reload'&&view.file&&browser){
        if(view.state.writing)throw Error('请等待当前写作完成。')
        if(view.state.dirty)await saveRemote(view,false)
        if(view.state.dirty||view.state.writing)throw Error('当前文件还有修改，请另存后再载入。')
        await view.start()
        await view.ensure()
        return true
      }
      return (op==='save'||op==='save-as')&&saveRemote(view,op==='save-as')
    }
    const unavailable=browser?'':docs.problem
    const recent=unavailable?files.filter(row=>!row.recovery):files
    return <>{browser&&<input type="file" hidden ref={input} accept=".docx,.xlsx,.pptx" onChange={e=>{
      const upload=e.target.files?.[0]
      e.target.value=''
      if(upload)void enter('open',picker.current.target,undefined,picker.current.prompt,undefined,upload)
    }}/>}
    {view?<FilePanel key={view.kind} view={view} monitor={views.docs} home={()=>{if(!running)show(null)}} issue={issue} files={browser?{run,opening:busy,area:browser.area,preview(){
        if(running||!view.file||!view.problem||view.state.dirty||view.state.writing)return
        show(null)
        setPreview(view.file)
      }}:undefined}/>:
      <section className="zx-office" aria-label="文档工作台">
        <Home page={page} area={browser?.area} quarterly={browser?.quarterly} nav={navigate} ready={ready} starting={starting} busy={busy} openingKey={openingKey}
          error={issue||(unavailable&&recent.length?'编辑器暂不可用，点击最近文件可只读预览。':unavailable)} back={()=>browser?page==='home'?history.back():navigate('home'):ctx.layout.selectPanel(null)}
          recent={recent.map(row=>({...row,current:!row.recovery&&views[row.kind].hasSession&&(browser?views[row.kind].file?.key===row.key:pathId(row)===pathId(views[row.kind].state.path))}))}
          sessions={all.filter(v=>v.hasSession).map(v=>({kind:v.kind,...v.state}))}
          enter={enter} reload={()=>{setIssue('');if(browser?.area)setReady(false);if(!browser&&views.docs.problem)void views.docs.start();refresh(n=>n+1)}}/>
      </section>}</>
  }
  ctx.effect(()=>ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:name},Panel)),'文档工作台主面板')
}
