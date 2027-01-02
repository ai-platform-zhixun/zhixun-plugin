import type {Recent} from '../home'
import type {BrowserFiles} from './files'
import {imageMime,maxImageBytes,type Picture} from './word-files.ts'

export type AreaImage={id:string;name:string;version:number}
type Choice=File|Recent|AreaImage

export function wordPicker(browser:BrowserFiles,key:string,image:boolean,signal:AbortSignal){
  return new Promise<Choice|null>((resolve,reject)=>{
    if(signal.aborted)return resolve(null)
    const modal=document.createElement('dialog')
    modal.className='zx-reply-dialog zx-word-picker'
    const title=document.createElement('strong')
    const kind=key.endsWith('.pptx')?'slides':key.endsWith('.xlsx')?'sheets':'docs'
    const ext=kind==='docs'?'docx':kind==='slides'?'pptx':'xlsx'
    title.textContent=image?'插入图片':kind==='docs'?'打开 Word 文档':kind==='slides'?'打开演示文稿':'打开工作簿'
    modal.setAttribute('aria-label',title.textContent)
    const hint=document.createElement('p')
    hint.textContent=(browser.area?'智询文件区':'工作台')+' · '+(image?'PNG、JPEG、GIF，最大 8 MB':ext.toUpperCase()+'，最大 16 MB')
    const search=document.createElement('input')
    search.type='search'
    search.placeholder=image?'搜索图片':'搜索文档'
    search.setAttribute('aria-label',search.placeholder)
    const list=document.createElement('section')
    const input=document.createElement('input')
    input.type='file'
    input.hidden=true
    input.accept=image?'.png,.jpg,.jpeg,.gif':'.'+ext
    const footer=document.createElement('div')
    const cancel=document.createElement('button'),local=document.createElement('button')
    cancel.textContent='取消'
    local.textContent=browser.area?'从本机导入':image?'选择本机图片':'选择本机文档'
    footer.append(cancel,local)
    modal.append(title,hint,search,list,input,footer)
    let choice:Choice|null=null
    const finish=(value:Choice|null)=>{choice=value;modal.close()}
    const abort=()=>finish(null)
    modal.onclose=()=>{signal.removeEventListener('abort',abort);modal.remove();resolve(choice)}
    cancel.onclick=abort
    input.onchange=()=>{if(input.files?.[0])finish(input.files[0])}
    local.onclick=()=>input.click()
    signal.addEventListener('abort',abort,{once:true})
    document.body.append(modal)
    try{modal.showModal()}catch{
      signal.removeEventListener('abort',abort)
      modal.remove();reject(Error('无法显示文件选择窗口。'));return
    }
    search.focus()
    list.textContent='正在读取…'
    const rows=image?browser.images(key):browser.documents(kind)
    void rows.then(items=>{
      if(!modal.open)return
      function draw(){
        list.replaceChildren()
        const query=search.value.trim().toLowerCase()
        for(const item of items){
          if(!item.name.toLowerCase().includes(query))continue
          const button=document.createElement('button')
          button.textContent=item.name
          button.title=item.name
          button.disabled='key' in item&&item.key===key
          const version=document.createElement('small')
          version.textContent=button.disabled?'当前文档':'version' in item?'版本 '+item.version:''
          button.append(version)
          button.onclick=()=>finish(item)
          list.append(button)
        }
        if(!list.childElementCount)list.textContent=query?'没有匹配项':image?'暂无可选图片，请从本机选择。':'暂无可选文档。'
      }
      search.oninput=draw
      draw()
    }).catch(()=>{list.textContent='无法读取文件列表，请关闭窗口后重试。'})
  })
}

async function decodePicture(name:string,blob:Blob):Promise<Picture>{
  if(!blob.size||blob.size>maxImageBytes)throw Error('请选择 8 MB 以内的图片。')
  const mime=imageMime(name,new Uint8Array(await blob.slice(0,16).arrayBuffer()))
  const picture=new Image()
  const url=URL.createObjectURL(blob)
  try{
    picture.src=url
    await picture.decode()
    if(!picture.naturalWidth||picture.naturalWidth*picture.naturalHeight>24000000)throw Error()
  }catch{throw Error('图片无法解码或超过 2400 万像素。')}
  finally{URL.revokeObjectURL(url)}
  const base64=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result).split(',')[1])
    reader.onerror=()=>reject(Error('无法读取图片。'))
    reader.readAsDataURL(blob)
  })
  return {name,mime,base64}
}

export async function wordPicture(browser:BrowserFiles,key:string,choice:File|AreaImage,active:()=>boolean){
  if(choice instanceof File){
    const picture=await decodePicture(choice.name,choice)
    if(!browser.area)return picture
  }
  if(!active())throw Error('文档已切换，请重新选择。')
  return decodePicture(choice.name,await browser.picture(key,choice))
}
