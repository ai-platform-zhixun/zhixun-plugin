import {zxWordFile} from './word-files.ts'

export const hosted=location.protocol==='https:'&&window.parent!==window&&!!document.querySelector('meta[name=zx-parent]')
export {zxWordFile}
const id=()=>new URLSearchParams(location.search).get('id')??''

export async function imageFile(){
  const image=await zxWordFile('image')
  if(!image)return
  const bytes=Uint8Array.from(atob(image.base64),c=>c.charCodeAt(0))
  return new File([bytes],image.name,{type:image.mime})
}

export async function slideImage(api:{addImageBytes:(op:object)=>Promise<unknown>},slideIndex:number,fitWidthPx:number){
  const image=await zxWordFile('image')
  if(!image)return null
  const source=new Image()
  source.src='data:'+image.mime+';base64,'+image.base64
  await source.decode()
  return api.addImageBytes({slideIndex,fitWidthPx,base64:image.base64,ext:image.mime==='image/jpeg'?'jpg':image.mime.slice(6),
    naturalPx:{width:source.naturalWidth,height:source.naturalHeight}})
}

export async function areaMaterials(local:()=>void,add:(files:File[])=>Promise<unknown>,notice:(text:string)=>void){
  if(!document.querySelector('meta[name=zx-area-materials]'))return local()
  const dialog=document.createElement('dialog')
  if(typeof dialog.showModal!=='function')return local()
  const original=id()
  const controller=new AbortController()
  const read=async(row?:{id:string;version:number})=>{
    const params=new URLSearchParams({doc:original})
    if(row){params.set('id',row.id);params.set('version',String(row.version))}
    const response=await fetch('/word/material?'+params,{method:'POST',cache:'no-store',redirect:'error',signal:controller.signal})
    if(!response.ok||id()!==original)throw Error('材料已变更，请重新选择。')
    return response
  }
  dialog.setAttribute('aria-label','文件区材料')
  dialog.style.cssText='padding:20px;min-width:300px;max-width:88vw;max-height:70vh;border-radius:12px;color:var(--text,#222);background:var(--panel,white);border:1px solid #8886'
  dialog.textContent='文件区材料 · 只读'
  function button(title:string,click:()=>void){
    const button=document.createElement('button')
    button.className='ai-plus-item'
    button.style.cssText='display:block;width:100%;padding:10px;text-align:left;cursor:pointer'
    button.textContent=title
    button.onclick=click
    dialog.append(button)
    return button
  }
  dialog.onclose=()=>{controller.abort();dialog.remove()}
  button('取消',()=>dialog.close())
  button('从本机选择',()=>{dialog.close();local()})
  document.body.append(dialog)
  dialog.showModal()
  const failed=()=>{if(dialog.open){dialog.close();notice('材料版本或权限已变化，请重试。')}}
  try{
    const list=await (await read()).json()
    if(!list.length)dialog.append('暂无可引用的其他文件')
    for(const row of list)button(row.name+' · 版本 '+row.version,async()=>{
      for(const b of dialog.querySelectorAll('button'))b.disabled=true
      try{
        const file=new File([await (await read(row)).blob()],row.name)
        if(!dialog.open||id()!==original)return
        dialog.close()
        await add([file])
      }catch{failed()}
    })
  }catch{failed()}
}

// Keep the native page planner. Only the final OS dialog and PDF destination change.
export async function browserPrint(html:string){
  if(!html||html.length>32*1024*1024)throw Error('请缩小打印范围。')
  const frame=document.createElement('iframe')
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0'
  frame.setAttribute('sandbox','allow-same-origin allow-modals')
  frame.title='打印版'
  const loaded=new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('打印页面准备超时')),20000)
    frame.onload=()=>{clearTimeout(timer);resolve()}
  })
  const policy="default-src 'none';style-src 'unsafe-inline';img-src data:;font-src data:;base-uri 'none';form-action 'none'"
  frame.srcdoc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+html
  document.body.append(frame)
  try{
    await loaded
    const win=frame.contentWindow!
    await win.document.fonts.ready
    win.addEventListener('afterprint',()=>frame.remove(),{once:true})
    win.focus()
    win.print()
    setTimeout(()=>frame.remove(),120000)
    return {ok:true}
  }catch(error){frame.remove();throw error}
}

export async function pdf(html:string){
  const parent=document.querySelector<HTMLMetaElement>('meta[name=zx-parent]')!.content
  const active=id()
  const response=await fetch('/word/pdf?doc='+encodeURIComponent(active),{method:'POST',body:new Blob([html],{type:'text/plain'}),
    cache:'no-store',redirect:'error'})
  if(!response.ok||id()!==active)throw Error('请确认当前文件或缩小输出范围。')
  const blob=await response.blob()
  if(blob.type!=='application/pdf'||await blob.slice(0,5).text()!=='%PDF-')throw Error('未得到有效 PDF')
  await new Promise<void>((resolve,reject)=>{
    const channel=new MessageChannel()
    const finish=(ok:boolean)=>{
      clearTimeout(timer);channel.port1.close()
      if(ok)resolve()
      else reject(Error('下载未完成，请回到当前文档。'))
    }
    const timer=setTimeout(()=>finish(false),12000)
    channel.port1.onmessage=e=>finish(e.data===true)
    window.parent.postMessage({type:'zx-word:download',id:active,ext:'pdf',blob},parent,[channel.port2])
  })
  return {ok:true,path:'浏览器下载列表',canceled:false}
}
export async function sheetPdf(req:{html:string}){return pdf(req.html)}
export async function sheetPrint(req:{html:string}){return browserPrint(req.html)}
export function slidePdf({pages,widthPx,heightPx,fontCss}:{pages:{png?:string;svg?:string}[],widthPx:number,heightPx:number,fontCss?:string}){
  if(!pages.length||![widthPx,heightPx].every(v=>Number.isFinite(v)&&v>=1&&v<=6000))throw Error('幻灯片尺寸无效')
  const css='@page{margin:0;size:'+widthPx+'px '+heightPx+'px}body{margin:0}section{width:'+widthPx+'px;height:'+heightPx+'px;break-after:page;overflow:hidden}section:last-child{break-after:auto}section>svg,section>img{display:block;width:100%;height:100%}'
  return pdf('<!doctype html><meta charset="utf-8"><style>'+css+(fontCss??'')+'</style>'+pages.map(p=>'<section>'+(p.svg||'<img src="data:image/png;base64,'+p.png+'">')+'</section>').join(''))
}
