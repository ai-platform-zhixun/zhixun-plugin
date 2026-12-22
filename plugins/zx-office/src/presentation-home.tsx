import {useEffect,useRef,useState} from 'react'
import {FileHome,useFileSearch,type FileHomeProps} from './file-home'
import {Slide} from './home-art'
import {Doc} from './home-icons'
import {slideRequest,slideExamples} from './home-tasks'

export function PresentationHome(p:FileHomeProps){
  const state=useFileSearch()
  const [preview,setPreview]=useState<number>()
  const dialog=useRef<HTMLDialogElement>(null)
  const blocked=p.busy||p.starting||!p.ready
  const results=slideExamples.map(([title,outline],index)=>({title,outline,index}))
    .filter(({title,outline})=>(title+outline).includes(state.query.trim()))
  useEffect(()=>{
    if(preview!==undefined)dialog.current?.showModal()
    else dialog.current?.close()
  },[preview])
  function start(index:number){
    setPreview(undefined)
    p.enter('new','slides',undefined,slideRequest(index))
  }
  return <FileHome p={p} state={state} issue={p.error} hasResults={state.tab===0&&!!results.length} reload={p.reload}
    quick={slideExamples.slice(0,2).map(([title],index)=><button key={title} disabled={blocked}
      title={'新建演示文稿并预填要求 · '+title} onClick={()=>start(index)}><Doc kind="slides"/>{title}</button>)}>
    {state.tab===0&&!!results.length&&<div className="wh-gallery">
      {results.map(({title,index})=><div key={title}>
        <button className="wh-preview" onClick={()=>setPreview(index)} aria-label={'预览起草示例 '+title}>
          <div className="wh-mat" aria-hidden="true"><Slide title={title} theme={index} sub="起草示例"/></div>
          <span>{title}</span>
        </button>
      </div>)}
    </div>}
    <dialog className="wh-dialog" ref={dialog} onCancel={()=>setPreview(undefined)} aria-label="起草示例">
      {preview!==undefined&&<>
        <h2>{slideExamples[preview][0]}</h2>
        <Slide title={slideExamples[preview][0]} theme={preview} sub="起草示例"/>
        <p>{slideRequest(preview)}</p>
        <footer><button onClick={()=>setPreview(undefined)}>取消</button>
          <button disabled={blocked} onClick={()=>start(preview)}>带入助手</button></footer>
      </>}
    </dialog>
  </FileHome>
}
