import type {Kind,Recent} from '../home'

export function browserStyles(css:string){
    const theme=(dark:boolean)=>css.replace(/light-dark\(([^(),]+),([^(),]+)\)/g,(_,light,night)=>dark?night:light)
      .replace(/color-mix\(in srgb,\s*currentColor (\d+)%,\s*transparent\)/g,(_,percent)=>'rgba('+(dark?'255,255,255,':'25,28,36,')+Number(percent)/100+')')
    let result=CSS.supports('color','light-dark(white,black)')?css:theme(false)+'@media(prefers-color-scheme:dark){'+theme(true)+'}'
    if(!('togglePopover' in HTMLElement.prototype))result+='.zx-office .zx-commands{display:none;z-index:15}.zx-office .zx-commands[data-open]{display:block}'

    return result
}

export class BrowserFiles {
  private origin=''
  private pending?:Promise<Recent[]>

  list(){
    if(!this.pending)this.pending=this.authorize().finally(()=>{this.pending=undefined})
    return this.pending
  }

  private async authorize():Promise<Recent[]>{
    const auth=await fetch('/zx-office/launch',{method:'POST',credentials:'same-origin',cache:'no-store'})
    if(!auth.ok)throw Error('当前工作台没有文档服务授权。')
    const {editor,token}=await auth.json()
    const url=new URL(editor)
    if(url.protocol!=='https:'||url.origin!==editor||url.hostname===location.hostname)throw Error('文档服务地址无效。')
    this.origin=editor
    return (await this.call('/exchange',token)).json()
  }

  private async call(path:string,body?:BodyInit){
    const response=await fetch(this.origin+path,{method:body===undefined?'GET':'POST',credentials:'include',body,cache:'no-store'})
    if(response.status===409)throw Error('已有编辑窗口，请先关闭再重试。')
    if(!response.ok)throw Error(response.status===400?'无法打开文件，请选择 16 MB 以内的 DOCX、XLSX 或 PPTX。':'文档服务不可用或授权已失效，请刷新。')
    return response
  }

  async skills(kind:Kind,args:object){
    return this.call('/skills',JSON.stringify({...args,kind}))
  }

  url(row:Recent){
    const url=new URL('/'+row.kind+'/',this.origin)
    url.searchParams.set('id',row.key)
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

  async create(kind:Kind,upload?:File,master?:string):Promise<Recent>{
    const query=upload?'name='+encodeURIComponent(upload.name):'blank='+encodeURIComponent(master??kind)
    return (await this.call('/files?'+query,upload??'')).json()
  }

  async download(file:Recent){
    const response=await this.call('/download?id='+file.key+'&kind='+file.kind)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(await response.blob())
    link.download=file.name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
