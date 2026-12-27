import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Member, Result, Tag, Task } from './tag-model'

export type Action=(action:string,params?:Record<string,unknown>)=>Promise<{
  current:Tag; options:Member[]; sample:Result[]; task:Task; rows:Result[]; groupId:string
}|undefined>

export function Dialog({title,icon,close,children}:{title:string;icon?:ReactNode;close:()=>void;children:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=ref.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <div className="ae-tools"><h2>{icon}{title}</h2><button aria-label="关闭" onClick={close}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 5l14 14M19 5 5 19"/></svg>
    </button></div>
    {children}
  </dialog>
}

export function Results({rows,approved,review,source,verified}:{rows:Result[];source?:string;verified?:string;approved?:string[];review?:(k:string)=>void}) {
  const [selected,open]=useState<Result>()
  return <div className="tg-table">
    <table aria-label={review?'验证结果':'运行结果'}>
      <thead><tr><th>对象</th><th>输出结果</th><th>主要依据</th>{review&&<><th>来源</th><th>人工复核</th></>}</tr></thead>
      <tbody>{rows.map(r=>{
        const passed=approved?.includes(r.key)
        return <tr key={r.key} onClick={()=>open(r)}>
          <td><button className="tg-name" onClick={()=>open(r)}>{r.name}</button></td>
          <td><button className="tg-value" onClick={()=>open(r)}>{r.value}</button></td>
          <td><button className="tg-evidence" onClick={()=>open(r)}>{r.evidence.join(' · ')}</button></td>
          {review&&<td><span className="review-source">{source}</span></td>}
          {review&&<td><button className={'tg-link '+(passed?'approved':'')} aria-pressed={passed}
            onClick={e=>{e.stopPropagation();review(r.key)}}>{passed?'✓ 已通过':'复核通过'}</button></td>}
        </tr>
      })}</tbody>
    </table>
    {selected&&<Dialog title={selected.name+' · '+(review?'验证输出':'运行输出')} close={()=>open(undefined)}>
      <div className="review-context"><span>{selected.detail}</span>{review&&<><span>{source}</span><span>{verified}</span></>}</div>
      <article className="tg-block review-output"><h3>输出结果</h3><p>{selected.value}</p></article>
      <article className="tg-block review-evidence"><h3>判断依据</h3>{selected.evidence.map((s,i)=><p key={i}><b>{i+1}</b>{s}</p>)}</article>
      {review&&<button className="tg-primary" onClick={()=>{review(selected.key);open(undefined)}}>
        {approved?.includes(selected.key)?'撤回复核':'复核通过'}</button>}
    </Dialog>}
  </div>
}
