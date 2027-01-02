import type {Kind,Recent} from '../home'
import type {AreaImage} from './word-picker'

export function browserStyles(css:string){
    const theme=(dark:boolean)=>css.replace(/light-dark\(([^(),]+),([^(),]+)\)/g,(_,light,night)=>dark?night:light)
      .replace(/color-mix\(in srgb,\s*currentColor (\d+)%,\s*transparent\)/g,(_,percent)=>'rgba('+(dark?'255,255,255,':'25,28,36,')+Number(percent)/100+')')
    let result=CSS.supports('color','light-dark(white,black)')?css:theme(false)+'@media(prefers-color-scheme:dark){'+theme(true)+'}'
    if(!('togglePopover' in HTMLElement.prototype))result+='.zx-office .zx-commands{display:none;z-index:15}.zx-office .zx-commands[data-open]{display:block}'

    return result
}

export class BrowserFiles {
  area=false
  quarterly=async(signal:AbortSignal):Promise<string[]|null>=>{
    if(!this.origin)await this.list()
    const response=await fetch(this.origin+'/quarterly',{credentials:'include',redirect:'error',cache:'no-store',signal})
    return response.ok?response.json():null
  }
  async documents(kind:Kind='docs'):Promise<Recent[]>{
    const rows=await (await this.call('/files')).json() as Recent[]
    return rows.filter(row=>row.kind===kind&&!row.recovery)
  }
  async fromArea(file:Recent & {areaId?:string;version?:number}){
    if(this.area&&file.recovery){
      const query=new URLSearchParams({kind:file.kind,id:file.key})
      return (await this.call('/area/recover?'+query,'')).json() as Promise<Recent>
    }
    if(!file.areaId)return file
    const query=new URLSearchParams({id:file.areaId,version:String(file.version)})
    const response=await fetch(this.origin+'/area/open?'+query,{method:'POST',credentials:'include',cache:'no-store',redirect:'error'})
    if(!response.ok)throw Error('文件版本或授权有变化，请刷新文件区后重试。')
    return await response.json() as Recent
  }
  private async pictureRequest(doc:string,source?:File|AreaImage){
    const query=new URLSearchParams({doc,op:!source?'list':source instanceof File?'import':'read'})
    if(source instanceof File)query.set('name',source.name)
    else if(source){query.set('id',source.id);query.set('version',String(source.version))}
    const response=await fetch(this.origin+'/area/image?'+query,{method:'POST',credentials:'include',cache:'no-store',
      redirect:'error',body:source instanceof File?source:''})
    if(!response.ok)throw Error('文件区图片不可用，请核对格式、版本和授权后重试。')
    return response
  }
  async images(doc:string):Promise<AreaImage[]>{
    return this.area?(await this.pictureRequest(doc)).json():[]
  }
  async picture(doc:string,source:File|AreaImage){
    return (await this.pictureRequest(doc,source)).blob()
  }
  private origin=''
  enabled=false
  private evidence=false
  private pending?:Promise<Recent[]>

  list(){
    if(!this.pending)this.pending=this.authorize().finally(()=>{this.pending=undefined})
    return this.pending
  }

  private async authorize():Promise<Recent[]>{
    const transport=(globalThis as typeof globalThis & {
      __DSH_TRANSPORT__?:{
        resolveAsset(path:string):string
        takeOfficeLaunch?(path:string):Promise<Response|undefined>|undefined
      }
    }).__DSH_TRANSPORT__
    const address=transport?.resolveAsset('/plugins/zx-office/launch')
    const route=address&&new URL(address,location.origin)
    if(!route||route.origin!==location.origin||route.search||route.hash||
      !/^\/plugin-static\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/plugins\/zx-office\/launch$/.test(route.pathname))
      throw Error('需要当前文档工作台的静态授权。')
    // The host may already have started this exact, authorized visit while loading the iframe.
    const shared=await transport?.takeOfficeLaunch?.(route.pathname)
    const auth=shared??await fetch(route.pathname,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error'})
    if(auth.status===409)throw Error('当前账号已有办公窗口，请先关闭再重试。')
    if(!auth.ok)throw Error('当前文档服务未接入或工作台授权已失效，请刷新重试。')
    const {editor,token}=await auth.json()
    const url=new URL(editor)
    if(url.protocol!=='https:'||url.origin!==editor||url.hostname===location.hostname)throw Error('文档服务地址无效。')
    this.origin=editor
    const response=await this.call('/exchange',token)
    this.area=response.headers.get('X-ZX-File-Area')==='enabled'
    this.enabled=response.headers.get('X-ZX-Assistant')==='enabled'
    this.evidence=this.enabled&&response.headers.get('X-ZX-Word-Evidence')==='enabled'
    return response.json()
  }

  private async call(path:string,body?:BodyInit){
    const response=await fetch(this.origin+path,{method:body===undefined?'GET':'POST',credentials:'include',body,cache:'no-store'})
    if(response.status===409)throw Error('已有编辑窗口，请先关闭再重试。')
    if(!response.ok)throw Error(response.status===400?'无法打开文件，请选择 16 MB 以内的 DOCX、XLSX 或 PPTX。':'文档服务不可用或授权已失效，请刷新。')
    return response
  }

  async history<T>(input:object,signal:AbortSignal):Promise<T>{
    if(!this.enabled||!this.origin)throw Error('文档服务尚未就绪。')
    const response=await fetch(this.origin+'/history',{method:'POST',credentials:'include',
      body:JSON.stringify(input),signal,cache:'no-store',redirect:'error'})
    if(!response.ok)throw Error('文件或会话不可用，请重新搜索。')
    return response.json()
  }

  async assistant(file:Recent|undefined,input:object){
    if(!this.enabled||!file)throw Error('当前文档服务未连接智询宿主。')
    const query=new URLSearchParams({kind:file.kind,id:file.key})
    const response=await fetch(this.origin+'/assistant?'+query,{
      method:'POST',credentials:'include',body:JSON.stringify(input),cache:'no-store'
    })
    if(!response.ok)throw Error('模型或会话不可用，请核对当前文件和宿主授权。')
    return (await response.json()).value
  }

  async skills(file:Recent|undefined,args:object){
    if(!file)throw Error('请先打开文件。')
    const query=new URLSearchParams({kind:file.kind,id:file.key})
    return this.call('/skills?'+query,JSON.stringify({...args,kind:file.kind}))
  }

  url(row:Recent){
    const url=new URL('/'+row.kind+'/',this.origin)
    url.searchParams.set('id',row.key)
    if(this.enabled)url.searchParams.set('zxSessions','1')
    if(this.evidence&&row.kind==='docs')url.searchParams.set('zxEvidence','1')
    url.searchParams.set('zxHost',location.origin)
    return url
  }

  kind(file:File):Kind {
    if(file.size>16*1024*1024)throw Error('请选择 16 MB 以内的文件。')
    const ext=file.name.split('.').pop()?.toLowerCase()
    if(ext==='docx')return 'docs'
    if(ext==='xlsx')return 'sheets'
    if(ext==='pptx')return 'slides'
    throw Error('请选择 DOCX、XLSX 或 PPTX 文件。')
  }

  async delivered(file:File,source:string,version:string,signal:AbortSignal):Promise<{file:Recent;changed?:boolean}>{
    this.kind(file)
    const query=new URLSearchParams({source,name:file.name,version})
    const result=await fetch(this.origin+'/delivery?'+query,{
      method:'POST',credentials:'include',body:file,signal,cache:'no-store',redirect:'error'
    })
    if(!result.ok)throw Error(result.status===400?'无法读取成果，请检查文件格式。':'授权失效，请返回原会话重试。')
    return result.json()
  }

  async create(kind:Kind,upload?:File,master?:string):Promise<Recent>{
    const query=upload?'name='+encodeURIComponent(upload.name):'blank='+encodeURIComponent(master??kind)
    return (await this.call('/files?'+query,upload??'')).json()
  }

  async preview(file:Recent,signal:AbortSignal){
    const query=new URLSearchParams({kind:file.kind,id:file.key})
    const response=await fetch(this.origin+'/preview?'+query,{
      credentials:'include',cache:'no-store',redirect:'error',signal
    })
    if(response.status===422)throw Error('无法只读预览。文件可能已移走、损坏或超出预览限制。')
    if(!response.ok)throw Error('文档服务不可用或授权已失效，请返回首页刷新。')
    return response.json() as Promise<{name:string;xml:string}[]>
  }

  async inspect(file:Recent){
    const response=await this.call('/disk?id='+file.key+'&kind='+file.kind)
    return response.json() as Promise<{stamp:string;key?:string;missing?:boolean;copy?:Recent;changed?:boolean}|null>
  }

  async discard(file:Recent){
    await this.call('/discard?'+new URLSearchParams({kind:file.kind,id:file.key}),'')
  }

  async saveAs(file:Recent,request:string,op:'begin'|'finish'|'cancel',name?:string):Promise<Recent|null>{
    const query=new URLSearchParams({kind:file.kind,id:file.key})
    const response=await fetch(this.origin+'/save-as?'+query,{
      method:'POST',credentials:'include',cache:'no-store',redirect:'error',
      body:JSON.stringify({op,request,name})
    })
    if(response.status===409)throw Error('已有同名工作副本，请换一个文件名。')
    if(!response.ok)throw Error('无法确认另存结果，请检查文件名和工作台连接。')
    return response.json()
  }

  async snapshot(file:Recent){
    return (await this.call('/editing?id='+file.key+'&kind='+file.kind)).blob()
  }

  async download(file:Recent){
    const bytes=await this.snapshot(file)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(bytes)
    link.download=file.name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
