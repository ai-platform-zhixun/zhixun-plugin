import {useEffect,useState,useRef} from 'react'
import {OfficeView} from '../client'
import {Home,type HomeProps,type Recent} from '../home'
import {FilePanel} from '../sheets'
import styles from '../office.css'
import home from '../home.css'
import wordHome from '../word-home.css'

export const name='zx-office'
export const inject=['slots']
type Context={
  slots:{inject(area:string,install:()=>()=>void):()=>void
    register(spec:{name:string,key:string},component:()=>React.JSX.Element):()=>void}
  effect(setup:()=>()=>void,label:string):void
}

class WebView extends OfficeView {
  protected remoteFiles=true
  constructor(readonly origin:string,readonly file:Recent){super(file.kind)}
  protected normalize(state:OfficeView['state']){
    return {...state,name:this.file.name,ready:state.ready&&state.path==='/office/'+this.file.key}
  }
  async start(){
    if(this.url&&this.state.dirty&&!confirm('重新连接会放弃未保存内容，是否继续？'))return
    this.problem=''
    this.state.ready=false
    this.url=this.origin+'/'+this.kind+'/?id='+this.file.key+'&zxHost='+encodeURIComponent(location.origin)
    this.frame.src=this.url
    if(!this.frame.isConnected)document.body.appendChild(this.frame)
    this.place()
    this.onChange?.()
  }
}

export function apply(ctx:Context){
  let origin='',active:WebView|undefined
  async function call(path:string,body?:BodyInit){
    const response=await fetch(origin+path,{method:body===undefined?'GET':'POST',credentials:'include',body,cache:'no-store'})
    if(response.status===409)throw Error('已有编辑窗口，请先关闭再重试。')
    if(!response.ok)throw Error(response.status===400?'无法打开文件，请选择 16 MB 以内的 DOCX、XLSX 或 PPTX。':'文档服务不可用或授权已失效，请刷新。')
    return response
  }
  ctx.effect(()=>{
    const style=document.createElement('style')
    const css=styles+home+wordHome
    const theme=(dark:boolean)=>css.replace(/light-dark\(([^(),]+),([^(),]+)\)/g,(_,light,night)=>dark?night:light)
      .replace(/color-mix\(in srgb,\s*currentColor (\d+)%,\s*transparent\)/g,(_,percent)=>'rgba('+(dark?'255,255,255,':'25,28,36,')+Number(percent)/100+')')
    style.textContent=CSS.supports('color','light-dark(white,black)')?css:theme(false)+'@media(prefers-color-scheme:dark){'+theme(true)+'}'
    if(!('togglePopover' in HTMLElement.prototype))style.textContent+='.zx-office .zx-commands{display:none;z-index:15}.zx-office .zx-commands[data-open]{display:block}'

    document.head.append(style)
    const warn=(e:BeforeUnloadEvent)=>{if(active?.state.dirty){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',warn)
    return ()=>{active?.close();style.remove();window.removeEventListener('beforeunload',warn)}
  },'文档编辑器')
  function Panel(){
    const [view,show]=useState(active)
    const [page,nav]=useState<HomeProps['page']>('home')
    const [rows,list]=useState<Recent[]>([])
    const [error,report]=useState('')
    const [busy,wait]=useState(false)
    const [ready,setReady]=useState(false)
    const [reload,refresh]=useState(0)
    const input=useRef<HTMLInputElement>(null)
    useEffect(()=>{
      if(view)return
      let live=true
      async function load(){
        const auth=await fetch('/zx-office/launch',{method:'POST',credentials:'same-origin',cache:'no-store'})
        if(!auth.ok)throw Error('当前工作台没有文档服务授权。')
        const {editor,token}=await auth.json()
        const url=new URL(editor)
        if(url.protocol!=='https:'||url.origin!==editor||url.hostname===location.hostname)throw Error('文档服务地址无效。')
        if(!live)return
        origin=editor
        const data=await (await call('/exchange',token)).json()
        if(live){list(data);report('');setReady(true)}
      }
      void load().catch(e=>{if(live){report(e.message);setReady(false)}})
      return ()=>{live=false}
    },[view,reload])
    useEffect(()=>{
      if(!view)return
      const timer=setTimeout(()=>{if(!view.state.ready){view.problem='文件未能打开，请检查格式或重新连接。';view.onChange?.()}},35000)
      return ()=>clearTimeout(timer)
    },[view])
    function close(){
      if(view?.state.dirty&&!confirm('工作副本还有未保存的修改，确定放弃这些修改？'))return false
      view?.close()
      active=undefined
      show(undefined)
      setReady(false)
      report('')
      return true
    }
    async function open(file?:Recent,create?:string,upload?:File){
      if(busy)return
      wait(true)
      report('')
      try{
        if(upload&&upload.size>16*1024*1024)throw Error('请选择 16 MB 以内的文件。')
        const row=file??await (await call('/files?'+(upload?'name='+encodeURIComponent(upload.name):'blank='+create),upload??'')).json()
        active=new WebView(origin,row)
        show(active)
      }catch(e){report(e instanceof Error?e.message:'无法打开文件')}
      finally{wait(false)}
    }
    const enter:HomeProps['enter']=(action,kind,file,prompt,template)=>{
      if(template?.id.startsWith('personal-')){report('个人模板写入尚未在此环境启用，请打开本地 DOCX。');return}
      if(prompt){report('此环境尚未授权模型，请先手动编辑。');return}
      if(action==='open'){input.current?.click();return}
      void open(file,template?.id??kind)
    }
    async function run(op:string){
      if(!view)return false
      if(op==='new'||op==='open'){
        if(close())enter(op,view.kind)
        return true
      }
      if(op!=='save'&&op!=='save-as')return false
      if(op==='save'||view.state.dirty){
        const saved=await view.request<boolean>('save')
        if(!saved)throw Error('尚未保存，请核对当前文件。')
      }
      if(op==='save-as'){
        const response=await call('/download?id='+view.file.key+'&kind='+view.kind)
        const link=document.createElement('a')
        link.href=URL.createObjectURL(await response.blob())
        link.download=view.file.name
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      }
      return true
    }
    return <><input type="file" hidden ref={input} accept=".docx,.xlsx,.pptx" onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if(file)void open(undefined,undefined,file)
    }}/>
    {view?<FilePanel view={view} monitor={view} home={close} files={{run}} issue={error}/>:
      <section className="zx-office" aria-label="文档工作台">
        <Home {...{page,nav,ready,busy,error,enter}} starting={!ready&&!error} recent={rows} sessions={[]}
          back={()=>page==='home'?history.back():nav('home')} reload={()=>refresh(n=>n+1)}/>
      </section>}</>
  }
  ctx.effect(()=>ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:name},Panel)),'文档工作台主面板')
}
