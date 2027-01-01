import {zxOutput,mapDownload} from './web/word-export.ts'
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import type {Editor} from '@tiptap/core'
import {checkedTree,layout,topicAt,type Diagram,type Direction,type Topic} from './mind-map'
import {insertMap,raster} from './mind-map-image'
import './mind-map.css'

type Props={tree:Topic;onChange:(next:Topic)=>void;disabled:boolean;getEditor:()=>Editor
  onAsk:(label:string)=>void;onJumpBlock:(index:number)=>void}

function Drawing({map,selected,onSelect}:{map:Diagram;selected?:string;onSelect?:(id:string)=>void}){
  return <svg className="zx-map-drawing" viewBox={'0 0 '+map.width+' '+map.height} width={map.width} height={map.height}>
    <path d={map.edges.join(' ')} fill="none" stroke="var(--map-edge)" strokeWidth="2"/>
    {map.boxes.map(b=><g key={b.id} className={b.depth?'':'zx-map-root'}
      role={onSelect?'button':undefined} tabIndex={onSelect?0:undefined} aria-label={b.label}
      aria-pressed={onSelect?selected===b.id:undefined} onClick={()=>onSelect?.(b.id)}
      onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(b.id)}}}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="8"/>
      {b.lines.map((line,i)=><text key={i} x={b.x+b.w/2} y={b.y+24+22*i} textAnchor="middle">{line}</text>)}
    </g>)}
  </svg>
}

function Explorer({map,selected,select}:{map:Diagram;selected:string;select:(id:string)=>void}){
  const viewport=useRef<HTMLDivElement>(null)
  const [fit,setFit]=useState(1)
  const [zoom,setZoom]=useState<number>(()=>map.height>1200||map.width>1900?1:undefined)
  const scale=zoom??fit
  const drag=useRef<{x:number;y:number;left:number;top:number}|null>(null)
  useLayoutEffect(()=>{
    const el=viewport.current!
    const measure=()=>setFit(Math.min(1.3,(el.clientWidth-8)/map.width,(el.clientHeight-8)/map.height))
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[map.width,map.height])
  function magnify(factor:number){
    const el=viewport.current!
    const next=Math.min(5,Math.max(Math.min(fit,.25),scale*factor))
    const x=(el.scrollLeft+el.clientWidth/2)/el.scrollWidth
    const y=(el.scrollTop+el.clientHeight/2)/el.scrollHeight
    setZoom(next)
    requestAnimationFrame(()=>{
      el.scrollLeft=x*el.scrollWidth-el.clientWidth/2
      el.scrollTop=y*el.scrollHeight-el.clientHeight/2
    })
  }
  useEffect(()=>{
    const el=viewport.current!
    const wheel=(e:WheelEvent)=>{e.preventDefault();magnify(e.deltaY<0?1.2:1/1.2)}
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  })
  useLayoutEffect(()=>{
    viewport.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'center',inline:'nearest'})
  },[selected])
  return <div className="zx-map-stage">
    <div className="zx-map-viewport" ref={viewport} onPointerDown={e=>{
      if(e.button!==0||(e.target as Element).closest('g'))return
      const el=e.currentTarget
      el.setPointerCapture(e.pointerId)
      drag.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop}
    }} onPointerMove={e=>{
      const start=drag.current
      if(!start)return
      e.currentTarget.scrollTo(start.left+start.x-e.clientX,start.top+start.y-e.clientY)
    }} onLostPointerCapture={()=>{drag.current=null}}>
      <div style={{width:map.width*scale,height:map.height*scale,minWidth:'100%',minHeight:'100%',display:'grid',placeItems:'center'}}>
        <div style={{width:map.width*scale,height:map.height*scale}}>
          <Drawing map={map} selected={selected} onSelect={select}/>
        </div>
      </div>
    </div>
    <div className="zx-map-tools">
      <button aria-label="缩小" onClick={()=>magnify(1/1.3)}>−</button>
      <button title="原始大小" onClick={()=>setZoom(1)}>{Math.round(scale*100)}%</button>
      <button aria-label="放大" onClick={()=>magnify(1.3)}>＋</button>
      <button onClick={()=>setZoom(undefined)}>适应窗口</button>
    </div>
  </div>
}

export function MindMapCard({tree,onChange,disabled,getEditor,onAsk,onJumpBlock}:Props){
  const modal=useRef<HTMLDialogElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const [open,setOpen]=useState(false)
  const [direction,setDirection]=useState<Direction>('right')
  const [id,setId]=useState('0')
  const [folded,fold]=useState(new Set<string>())
  const [undo,setUndo]=useState<Topic[]>([])
  const [format,setFormat]=useState('xmind')
  const [busy,setBusy]=useState(false)
  const [notice,report]=useState('')
  const complete=useMemo(()=>layout(tree,direction),[tree,direction])
  const map=useMemo(()=>folded.size?layout(tree,direction,folded):complete,[complete,folded])
  const preview=useMemo(()=>{
    if(complete.width<=380&&complete.height<=300)return complete
    const branches=tree.children??[]
    const children=branches.slice(0,4).map(child=>({label:child.label}))
    if(branches.length>4)children.push({label:'另有 '+(branches.length-4)+' 个分支'})
    return layout({label:tree.label,children})
  },[tree,complete])
  const current=topicAt(tree,id)
  const [draft,setDraft]=useState(current.label)
  const changed=draft!==current.label
  const select=(key:string)=>{setId(key);setDraft(topicAt(tree,key).label);report('')}
  function update(action:'rename'|'add'|'delete'){
    const next:Topic=typeof structuredClone==='function'?structuredClone(tree):JSON.parse(JSON.stringify(tree))
    const node=topicAt(next,id)
    let key=id
    if(action==='rename')node.label=draft
    if(action==='add'){
      const children=node.children??=[]
      key+='.'+children.length
      children.push({label:'新主题'})
    }
    if(action==='delete'){
      key=id.slice(0,id.lastIndexOf('.'))
      topicAt(next,key).children!.splice(Number(id.split('.').at(-1)),1)
    }
    try{
      const result=checkedTree(next)
      setUndo([...undo.slice(-29),tree])
      onChange(result)
      setId(key)
      setDraft(topicAt(result,key).label)
      if(action!=='rename')fold(new Set())
      report('已更新导图，保存源文件可在关闭会话后继续编辑。')
      if(action==='add')requestAnimationFrame(()=>input.current?.select())
    }catch(error){report(String(error))}
  }
  async function run(insert:boolean){
    setBusy(true)
    report('')
    try{
      if(insert){
        const count=await insertMap(getEditor,tree,direction)
        modal.current?.close()
        report(count===1?'已插入文档。':'已分成 '+count+' 张高清图插入，可一次撤销。')
      }else{
        const png=format==='png'?new Uint8Array(await (await raster(complete)).arrayBuffer()):undefined
        if(zxOutput){
          await mapDownload(tree,direction,format,png)
          report('已请求下载 .'+format+' 文件。')
          return
        }
        const saved=await window.desktop.zxSaveMap({tree,format,direction,png})
        if(saved)report('已保存 .'+format+' 文件。')
      }
    }catch(error){report(error instanceof Error?error.message:'导图操作失败，请重试。')}
    finally{setBusy(false)}
  }
  const actions=<div className="zx-map-actions">
    <select aria-label="文件格式" value={format} onChange={e=>setFormat(e.target.value)}>
      <option value="xmind">XMind (.xmind)</option><option value="mm">FreeMind (.mm)</option>
      <option value="svg">SVG 矢量图</option><option value="png">PNG 图片</option>
    </select>
    <button disabled={busy||changed} onClick={()=>void run(false)}>另存为</button>
    <button disabled={busy||disabled||changed} onClick={()=>void run(true)}>插入文档</button>
  </div>
  const launch=()=>{select('0');fold(new Set());setOpen(true);modal.current?.showModal()}
  return <div className="ai-mindmap zx-map">
    <div className="zx-map-row"><strong>思维导图</strong><span>{complete.boxes.length} 个节点{preview!==complete?' · 概览':''}</span>
      <button className="zx-map-primary" onClick={launch}>放大与编辑</button>
    </div>
    <button className="zx-map-thumbnail" aria-label="查看大图" onClick={launch}>
      <Drawing map={preview}/>
    </button>
    {!open&&actions}
    {!open&&notice&&<div role="status">{notice}</div>}
    <dialog ref={modal} aria-label="编辑思维导图" onCancel={e=>{if(changed){e.preventDefault();select(id)}}}
      onClose={()=>{setOpen(false);setDraft(current.label)}}
      onKeyDown={e=>e.stopPropagation()}>
      {open&&<>
        <div className="zx-map-row"><strong>思维导图</strong>
          <button onClick={()=>setDirection(direction==='down'?'right':'down')}>{direction==='down'?'横向布局':'纵向布局'}</button>
          <button disabled={changed||!undo.length} onClick={()=>{
            const previous=undo.at(-1)!
            onChange(previous);setUndo(undo.slice(0,-1));fold(new Set());setId('0');setDraft(previous.label);report('')
          }}>撤销</button>
          {actions}
          <button disabled={changed} aria-label="关闭大图" onClick={()=>modal.current?.close()}>关闭</button>
        </div>
        <Explorer map={map} selected={id} select={next=>changed?report('请先应用修改或按 Esc 取消。'):select(next)}/>
        <div className="zx-map-edit">
          <label>节点文字
            <input ref={input} aria-label="节点文字" value={draft} maxLength={60} onChange={e=>setDraft(e.target.value)}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing)return
                if(e.key==='Enter'&&changed)update('rename')
                if(e.key==='Escape'&&changed){e.preventDefault();select(id)}
              }}/>
          </label>
          {changed&&<button onClick={()=>select(id)}>取消</button>}
          <button className="zx-map-primary" disabled={!changed||!draft.trim()} onClick={()=>update('rename')}>应用</button>
          <button disabled={changed} onClick={()=>update('add')}>添加子节点</button>
          {id!=='0'&&<button disabled={changed} onClick={()=>update('delete')}>删除分支</button>}
          {!!current.children?.length&&<button onClick={()=>{
            const next=new Set(folded)
            if(!next.delete(id))next.add(id)
            fold(next)
          }}>{folded.has(id)?'展开分支':'折叠分支'}</button>}
          <button disabled={changed} onClick={()=>{modal.current?.close();onAsk(current.label)}}>追问</button>
          {current.block!=null&&<button disabled={changed} onClick={()=>{modal.current?.close();onJumpBlock(current.block!)}}>定位原文</button>}
        </div>
        <div role="status">{notice||'点选节点改字或增删分支。滚轮缩放，拖动空白处平移。切换会话前请另存导图。'}</div>
      </>}
    </dialog>
  </div>
}
