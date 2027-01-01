import {useEffect,useRef,useState} from 'react'
type Row={id:string;name:string;version:number}
export function WordSource({disabled,add,error,close}:{disabled:boolean;add:(items:File[])=>Promise<void>;error:(s:string)=>void;close:()=>void}){
 const [rows,show]=useState<Row[]>(),[query,filter]=useState('')
 const request=useRef<AbortController>()
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 useEffect(()=>{if(rows&&!dialog.current?.open)dialog.current?.showModal()},[rows])
 function dismiss(){
   request.current?.abort()
   dialog.current?.close()
   close()
 }
 async function read(row?:Row){
   if(disabled)return
   request.current?.abort()
   const token=request.current=new AbortController()
   try{
     const doc=new URLSearchParams(location.search).get('id')||''
     const params=new URLSearchParams({doc})
     if(row){params.set('id',row.id);params.set('version',String(row.version))}
     const res=await fetch('/word/material?'+params,{method:'POST',signal:token.signal,redirect:'error',cache:'no-store'})
     if(!res.ok)throw Error()
     if(!row){filter('');show(await res.json());return}
     const file=new File([await res.blob()],row.name)
     if(token.signal.aborted)return
     // The menu owns the dialog. Dismiss both before returning to the composer.
     dismiss()
     await add([file])
   }catch{if(!token.signal.aborted){dismiss();error('材料版本或授权有变化，请重新选择。')}}
 }
 return <>
   <button type="button" className="ai-plus-item" role="menuitem" disabled={disabled}
     onClick={e=>{e.stopPropagation();void read()}}>从文件区添加材料</button>
   {rows&&<dialog ref={dialog} aria-label="文件区材料" onCancel={dismiss}
     onClick={e=>e.stopPropagation()} style={{width:'min(450px,80vw)',background:'var(--panel,#fff)',color:'var(--text,#222)',padding:20,border:'1px solid #9996',borderRadius:12}}>
     <strong>文件区材料 · 只读</strong>
     <p>仅显示 4 MiB 以内的其他 DOCX。发送时使用所选材料。</p>
     <input type="search" placeholder="搜索材料" value={query} onChange={e=>filter(e.target.value)} style={{width:'100%',padding:8}}/>
     <div style={{maxHeight:'42vh',overflowY:'auto',margin:'12px 0'}}>
      {rows.filter(r=>r.name.toLowerCase().includes(query.toLowerCase())).map(r=>
       <button className="ai-plus-item" key={r.id} disabled={disabled} onClick={()=>void read(r)}>{r.name} · 版本 {r.version}</button>)}
      {!rows.some(r=>r.name.toLowerCase().includes(query.toLowerCase()))&&'暂无匹配材料'}
     </div>
     <button onClick={dismiss}>取消</button>
   </dialog>}
 </>
}
