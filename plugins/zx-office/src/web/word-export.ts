import {checkedTree,layout,svgText,type Direction} from '../mind-map.ts'
import {freeMindText,xmindParts} from '../map-text.ts'
import {zipSync,strToU8} from 'zx:zip'
import {outputName,pageRule} from './word-output.ts'

export const zxOutput=location.protocol==='https:'&&window.parent!==window&&!!document.querySelector('meta[name=zx-parent]')
export function outputTitle(name:string){
  const encoded=document.querySelector<HTMLMetaElement>('meta[name=zx-output-name]')?.content
  return encoded?decodeURIComponent(encoded):name
}
type Status=(v:string)=>void
const problem=(e:unknown)=>'导出失败，请检查页面或稍后重试。'+(e instanceof Error?e.message:'')
async function download(name:string,bytes:BlobPart,type:string,map=false){
  const parent=document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')!.content
  const id=new URLSearchParams(location.search).get('id')
  const blob=new Blob([bytes],{type})
  if(!blob.size||blob.size>72*1024*1024)throw Error('输出文件过大。')
  const ok=await new Promise<boolean>(resolve=>{
    const {port1,port2}=new MessageChannel()
    const finish=(ok:boolean)=>{clearTimeout(timer);port1.close();resolve(ok)}
    const timer=setTimeout(()=>finish(false),10000)
    port1.onmessage=e=>finish(e.data===true)
    port1.onmessageerror=()=>finish(false)
    window.parent.postMessage({type:'zx-word:download',id,blob,map,ext:name.split('.').pop()},parent,[port2])
  })
  if(!ok)throw Error('请回到当前文档重试。')
}
function archive(name:string,entries:Record<string,Uint8Array>){
  return download(outputName(name,'zip'),zipSync(entries,{level:0}),'application/zip')
}
async function inline(src:string){
  if(/^data:image\/(png|jpeg|gif|webp|bmp|svg\+xml);/i.test(src))return src
  const url=new URL(src,location.href)
  if(url.origin!==location.origin||url.protocol!=='blob:'&&!url.pathname.startsWith('/__media://'))throw Error('存在无法读取的图片。')
  const r=await fetch(url,{redirect:'error',cache:'no-store'})
  if(!r.ok)throw Error('图片读取失败。')
  const blob=await r.blob()
  if(!blob.type.startsWith('image/'))throw Error('图片类型不受支持。')
  return new Promise<string>((ok,no)=>{
    const reader=new FileReader()
    reader.onload=()=>ok(String(reader.result))
    reader.onerror=()=>no(Error('图片读取失败。'))
    reader.readAsDataURL(blob)
  })
}
export async function textOutput(status:Status,name:string,content:string,images?:{name:string;src:string}[]){
  try{
    name=outputTitle(name)
    if(images?.length){
      const entries:Record<string,Uint8Array>={}
      for(const img of images){
        const data=await inline(img.src)
        if(!/^image[0-9]+\.[a-z0-9]+$/i.test(img.name)||!data.includes(';base64,'))throw Error('图片无法打包。')
        entries['media/'+img.name]=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
      }
      entries[outputName(name,'md')]=strToU8(content.replaceAll('__genoffice_media__/','media/'))
      await archive(name,entries)
    }else if(images)await download(outputName(name,'md'),content,'text/markdown;charset=utf-8')
    else{
      const doc=new DOMParser().parseFromString(content,'text/html')
      doc.title=name.replace(/\.docx$/i,'')
      doc.querySelectorAll('script,object,embed,iframe,base,form,meta[http-equiv]').forEach(el=>el.remove())
      const meta=doc.createElement('meta')
      meta.httpEquiv='Content-Security-Policy'
      meta.content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'"
      doc.head.prepend(meta)
      doc.querySelectorAll('img:not([src]),img[src=""]').forEach(el=>el.remove())
      for(const img of Array.from(doc.images))img.src=await inline(img.getAttribute('src')||'')
      await download(outputName(name,'html'),'<!doctype html>'+doc.documentElement.outerHTML,'text/html;charset=utf-8')
    }
    status('已请求浏览器下载，请在下载列表中查看。')
    return true
  }catch(e){status(problem(e));return false}
}
function rules(pages:HTMLElement[]){
  return pages.map((page,i)=>pageRule(i,parseFloat(page.style.width),parseFloat(page.style.height))).join('\n')
}
export function printPages(pages:HTMLElement[]){
  const style=document.createElement('style')
  try{
    style.textContent='@media print{'+rules(pages)+'.app > *:not(.pagination-preview){display:none!important}.pv-page:not(.pv-print-skip){print-color-adjust:exact;-webkit-print-color-adjust:exact}}'
    document.head.append(style)
    pages.forEach((page,i)=>page.classList.add('zx-sheet-'+i))
    window.focus()
    window.print()
    return {ok:true,error:''}
  }catch{return {ok:false,error:'请检查浏览器打印权限。'}}
  finally{style.remove();pages.forEach((page,i)=>page.classList.remove('zx-sheet-'+i))}
}

export const imageStage='zx:output:png'
let staged:Uint8Array|undefined
export function takeStaged(){
  const bytes=staged
  staged=undefined
  return bytes
}
export function saveImages(name:string,images:Record<string,Uint8Array>){
  const list=Object.keys(images)
  if(list.length===1)return download(list[0],images[list[0]],'image/png')
  return archive(name,images)
}
export async function pdfOutput(status:Status,name:string,pages:HTMLElement[],path?:string){
  try{
    const active=new URLSearchParams(location.search).get('id')
    if(!active||!pages.length)throw Error('请重新打开文档。')
    const css=Array.from(document.styleSheets).flatMap(sheet=>Array.from(sheet.cssRules,r=>r.cssText)).join('\n')
    const holder=document.createElement('div')
    holder.className='pv-scroll'
    for(const [index,page] of pages.entries()){
      const node=page.cloneNode(true) as HTMLElement
      node.classList.add('zx-sheet-'+index)
      node.querySelectorAll('script,iframe,object,embed,form,link,meta,base,.pv-pageno,img.ProseMirror-separator,img:not([src]),img[src=""]').forEach(el=>el.remove())
      node.querySelectorAll('img').forEach(img=>{img.removeAttribute('srcset');img.loading='eager'})
      for(const img of Array.from(node.querySelectorAll('img')))img.src=await inline(img.src)
      const originals=page.querySelectorAll('canvas')
      node.querySelectorAll('canvas').forEach((canvas,i)=>{
        const img=document.createElement('img')
        img.src=originals[i].toDataURL()
        img.style.cssText=canvas.style.cssText
        img.width=canvas.width;img.height=canvas.height
        canvas.replaceWith(img)
      })
      holder.append(node)
    }
    const style=css+'\n'+rules(pages)+'\nhtml,body,#root,.app,.pagination-preview,.pv-scroll{display:block!important;height:auto!important;overflow:visible!important;padding:0!important;margin:0!important;background:white!important} .pv-page{transform:none!important;zoom:1!important;break-inside:avoid;-webkit-print-color-adjust:exact}'
    const snapshot='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>'+style.replace(/<\/style/gi,'<\\/style')+'</style><body><div id="root"><div class="app"><div class="pagination-preview">'+holder.outerHTML+'</div></div></div></body></html>'
    const blob=new Blob([snapshot],{type:'text/plain'})
    if(blob.size>32*1024*1024)throw Error('页面内容超过 32 MiB，请分段导出。')
    const response=await fetch('/word/pdf?doc='+encodeURIComponent(active),{method:'POST',body:blob,redirect:'error',cache:'no-store'})
    if(!response.ok)throw Error('文档已切换、服务忙或权限已失效。')
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')throw Error('未得到有效的 PDF。')
    if(path===imageStage)staged=bytes
    else{await download(outputName(name,'pdf'),bytes,'application/pdf');status('已生成 PDF，请在浏览器下载列表查看。')}
    return true
  }catch(e){status(problem(e));return false}
}

export function mapDownload(value:unknown,direction:Direction,format:string,png?:Uint8Array){
  const tree=checkedTree(value)
  if(format==='png'&&png&&png.length<=32*1024*1024)return download('导图.png',png,'image/png',true)
  if(format==='svg')return download('导图.svg',svgText(layout(tree,direction)),'image/svg+xml',true)
  if(format==='mm')return download('导图.mm',freeMindText(tree),'application/x-freemind',true)
  if(format==='xmind'){
    const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
    const files:Record<string,Uint8Array>={}
    for(const [path,content] of Object.entries(xmindParts(tree,direction,id)))files[path]=strToU8(content)
    return download('导图.xmind',zipSync(files),'application/vnd.xmind.workbook',true)
  }
  throw Error('请检查导图大小和输出格式。')
}
