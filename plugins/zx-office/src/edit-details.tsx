import {useState} from 'react'
import './edit-details.css'

export type EditDetail = {
  label:string; before?:string; after?:string; locate?:()=>void
}

/** Keep only the current page mounted, including for bulk cell edits. */
export function EditDetails({rows,count}:{rows:(start:number,end:number)=>EditDetail[];count:number}){
  const [offset,setOffset]=useState(0)
  if(!count)return null
  const start=offset<count?offset:0
  const end=Math.min(count,start+8)
  return <details className="zx-edit-details">
    <summary>查看修改明细 · {count} 项</summary>
    <ol start={start+1}>
      {rows(start,end).map((row,i)=><li key={start+i}>
        {row.locate?<button type="button" onClick={row.locate} title="定位到修改处">{row.label}</button>:<strong>{row.label}</strong>}
        {row.before!==undefined&&<del>{row.before}</del>}
        {row.after!==undefined&&<ins>{row.after}</ins>}
      </li>)}
    </ol>
    {count>8&&<div>
      <button type="button" disabled={!start} onClick={()=>setOffset(start-8)}>上一组</button>
      <span>{start+1}–{end} / {count}</span>
      <button type="button" disabled={end===count} onClick={()=>setOffset(end)}>下一组</button>
    </div>}
  </details>
}
