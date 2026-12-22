import {useState,useEffect} from 'react'
import type {Recent} from './home'

async function previewParts(file:Recent):Promise<Part[]>{
  const r=await fetch('api/zx-office',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({op:'readOnly',file,origin:location.origin}),signal:AbortSignal.timeout(12000)})
  const result=await r.json()
  if(!r.ok||!Array.isArray(result.value))throw Error(result.error||'当前文件无法预览。')
  return result.value
}

type Part={name:string;xml:string}
function readText(parts:Part[]){
  const strings:string[]=[],lines:string[]=[]
  const elements=(node:Element|Document,name:string)=>Array.from(node.getElementsByTagNameNS('*',name))
  const joined=(node:Element)=>elements(node,'t').map(t=>t.textContent).join('')
  let left=40000
  function line(value:string){
    if(left<=0||!value.trim())return
    lines.push(value.slice(0,left))
    left-=value.length+1
  }
  for(const {name,xml} of parts){
    const doc=new DOMParser().parseFromString(xml,'application/xml')
    if(doc.querySelector('parsererror'))throw Error('文件结构异常，无法预览。')
    if(name==='xl/sharedStrings.xml'){
      for(const item of elements(doc,'si'))strings.push(joined(item))
    }else if(name.startsWith('xl/')){
      line('工作表文件 '+name.match(/\d+/)?.[0])
      for(const row of elements(doc,'row')){
        if(left<=0)break
        for(const cell of elements(row,'c')){
          const value=elements(cell,'v')[0]?.textContent??''
          const text=cell.getAttribute('t')==='s'?strings[Number(value)]:value||joined(cell)||elements(cell,'f')[0]?.textContent
          if(text)line((cell.getAttribute('r')??'')+'　'+text)
          if(left<=0)break
        }
      }
    }else{
      if(name.startsWith('ppt/'))line('幻灯片文件 '+name.match(/\d+/)?.[0])
      for(const p of elements(doc,'p')){if(left<=0)break;line(joined(p))}
    }
    if(left<=0){lines.push('仅显示前 4 万字。');break}
  }
  return lines.join('\n')||'没有可提取的正文。'
}
export function ReadOnly({file,back,retry,busy,issue}:{file:Recent;back():void;retry():void;busy:boolean;issue:string}){
  const [body,setBody]=useState('正在读取正文')
  useEffect(()=>{
    let active=true
    void previewParts(file).then(readText).then(text=>{if(active)setBody(text)})
      .catch(e=>{if(active)setBody(e instanceof Error?e.message:'无法预览。')})
    return ()=>{active=false}
  },[file])
  return <section className="zx-office" aria-label="只读预览">
    <div role="status" style={{flexWrap:'wrap'}}><button disabled={busy} onClick={back}>返回首页</button>
      <b>只读预览</b><span>{file.name}</span><span className="zx-gap"/>
      <button disabled={busy} onClick={retry}>重新打开编辑器</button></div>
    <div style={{padding:'12px 24px',color:'var(--muted)'}}>{issue}　仅提取已保存的文字，顺序和格式可能与原文件不同。</div>
    <article style={{flex:1,padding:'20px 6%',overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.85,background:'var(--paper)',userSelect:'text'}}>{body}</article>
  </section>
}
