import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {Card} from '../attachment-preview.ts'
import {sheetFiles} from './sheet-session.ts'

function column(index:number){
  let title=''
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))title=String.fromCharCode(65+(n-1)%26)+title
  return title
}

function Preview({card,close}:{card:Card;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [tab,setTab]=useState(0)
  const [start,setStart]=useState(0)
  const [left,setLeft]=useState(0)
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  let sheets
  try{sheets=sheetFiles?.open([card.path])[0].sheets}catch{ /* expired card */ }
  const table=sheets?.[tab]?.local
  const rows=Math.min(60,(table?.rowCount??0)-start)
  const cols=Math.min(32,(table?.columnCount??0)-left)
  const indices=Array.from({length:cols},(_,i)=>left+i)
  return <dialog className="zx-sheet-reader" ref={dialog} aria-label="只读表格" onCancel={close}>
    <header><strong title={card.name}>{card.name}</strong><span>只读数据</span>
      <button onClick={close}>关闭</button></header>
    {!table?<p role="alert">本轮附件已不可用，请重新添加。</p>:<>
      <div className="zx-sheet-bar">
        <select aria-label="工作表" value={tab} onChange={e=>{setTab(Number(e.target.value));setStart(0);setLeft(0)}}>
          {sheets?.map(({name},i)=><option key={i} value={i}>{name}</option>)}
        </select>
        {table.formulaCount>0&&<span>{table.formulaCount} 个公式已重算</span>}
        <span>第 {start+1} 至 {start+rows} 行，共 {table.rowCount} 行</span>
        {table.rowCount>60&&<>
          <button disabled={!start} onClick={()=>setStart(start-60)}>上一页</button>
          <button disabled={start+rows>=table.rowCount} onClick={()=>setStart(start+60)}>下一页</button>
        </>}
        {table.columnCount>32&&<>
          <button disabled={!left} onClick={()=>setLeft(left-32)}>前 32 列</button>
          <button disabled={left+cols>=table.columnCount} onClick={()=>setLeft(left+32)}>后 32 列</button>
        </>}
      </div>
      <div className="zx-sheet-grid" key={tab+'-'+start+'-'+left} tabIndex={0}>
        <table><thead><tr><th></th>{indices.map(c=><th key={c}>{column(c)}</th>)}</tr></thead>
          <tbody>{Array.from({length:rows},(_,i)=>start+i).map(row=><tr key={row}>
            <th>{row+1}</th>{indices.map(c=><td key={c}>{String(table.matrix[row]?.[c]?.v??'')}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
  </dialog>
}
export function useSheetPreview(){
  const [card,setCard]=useState<Card>()
  const dismiss=(path?:string)=>setCard(value=>!path||value?.path===path?undefined:value)
  function previewButton(item:Card){
    return <button type="button" className="zx-attachment-open" aria-label={'预览 '+item.name}
      onMouseDown={event=>event.preventDefault()} onClick={()=>setCard(item)}/>
  }
  const reader=card?createPortal(<Preview card={card} close={()=>dismiss()}/>,document.body):null
  return {dismiss,previewButton,reader}
}
