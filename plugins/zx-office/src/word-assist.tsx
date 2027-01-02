import type {Quote} from './reply-transfer.ts'
import {useEffect,useRef,useState} from 'react'
import {useBrowserMaterials} from './browser-materials.tsx'
import {browserTarget} from './web/word-materials.ts'
import {WordSource} from './web/word-source.tsx'
import {useAttachmentPreview} from './attachment-button.tsx'
import {previewContent} from './attachment-preview.ts'
import type {Editor} from '@tiptap/core'
import {useWordSuggestion} from './word-suggestion.tsx'
import type {useCommittee} from './committee.ts'
import type {Material} from './word-evidence.ts'
import {addSources,checkFiles,checkTotal,MaterialError} from './word-material-limits.ts'
import {readMaterial} from './word-materials.ts'
import {locate,createReport} from './skills/open-source-review/report.ts'
import {paragraphRequest,briefEvidence,slotTarget,referenceMaterials,asksMissingFields,attachmentsOnly,proposalOnly,materialContext,minutesReview,minutesTurn,planMinutes,writingMode} from './word-draft.ts'

type Props={editor:Editor;filePath?:string;only:boolean;busy:boolean;manual:string[];minutes:ReturnType<typeof useCommittee>
  ready:boolean;enabled:boolean;draft:string;expandPanel?:()=>void
  workspace:string;session:string;tracking:boolean;commit:(from:number,to:number,value:string,turn:string)=>boolean}
type Source={sent?:boolean;name:string;digest:string;file?:File;zxTicket?:string;sizeBytes?:number;chars?:number}
const lengthOf=(m:Material)=>m.pieces.reduce((n,p)=>n+p.text.length+1,-1)

export function useWordAssist({ready,enabled,draft,expandPanel,editor,filePath,busy,only,manual,minutes,workspace,session,tracking,commit}:Props){
  const browser=location.protocol==='https:'&&!!document.querySelector('meta[name="zx-parent"]')
  const identity=browser?document.querySelector<HTMLMetaElement>('meta[name="zx-word-target"]')?.content:undefined
  enabled=enabled&&(!browser||!!identity)
  const targetName=identity?browserTarget(identity):filePath
  const [items,setItems]=useState<Source[]>([])
  const used=useRef(false)
  const reading=useRef(false)
  const [incoming,setIncoming]=useState<{path:string;materials:Quote[]}>()
  useEffect(()=>{
    if(!browser||!enabled)return
    const receive=(event:Event)=>{
      const detail=(event as CustomEvent).detail
      if(detail?.editor!==editor||!filePath||detail.path!==filePath)return
      setIncoming({path:filePath,materials:detail.materials})
      event.preventDefault()
    }
    window.addEventListener('zx-word-quotes',receive)
    return ()=>window.removeEventListener('zx-word-quotes',receive)
  },[browser,enabled,filePath,editor])
  const revision=useRef(0)
  const previous=useRef<{workspace:string;path:string}>()
  const names=minutes.skills('核对依据',manual)
  const policy=JSON.stringify([filePath,workspace,session,names,minutes.enabled])
  const {view,clear,tell}=useWordSuggestion({
    editor,enabled,only,busy,tracking,policy,names,commit,ready:!browser||ready&&!incoming,
    load:async()=>{
      if(reading.current)throw Error('正在处理附件。')
      return loadAll()
    }
  })
  useEffect(()=>{revision.current++},[policy,only,busy])
  const request=(op:string,data={})=>window.desktop.zxHistory({op,draft,workspace,file:filePath||null,...data})
  const readTicket=async(id:string)=>Uint8Array.from(atob(await request('sources-read',{id})),c=>c.charCodeAt(0)).buffer
  async function sourceFile(source:Source){
    if(source.file)return source.file
    if(browser||!source.zxTicket||!source.name)throw Error('请重新添加材料。')
    return new File([await readTicket(source.zxTicket)],source.name)
  }
  async function read(source:Source){
    const m=await readMaterial(await sourceFile(source),targetName)
    if(m.digest!==source.digest)throw Error('附件已变化，请重新添加。')
    return m
  }
  async function loadAll(){
    const result:Material[]=[]
    let total=0
    for(const source of items){
      const m=await read(source)
      total+=lengthOf(m)
      checkTotal(total)
      result.push(m)
    }
    return result
  }
  async function bind(next:Source[]){
    if(!browser&&filePath)await request('sources-bind',{ids:next.flatMap(m=>m.sent&&m.zxTicket?[m.zxTicket]:[])})
  }
  useEffect(()=>{
    if(!enabled)return
    const firstSave=previous.current?.workspace===workspace&&!previous.current.path&&filePath
    previous.current={workspace,path:filePath||''}
    let alive=true
    reading.current=!browser
    if(!firstSave){setItems([]);used.current=false}
    const restore=async()=>{
      if(browser||!filePath||!workspace)return
      if(firstSave)return bind(items)
      const saved:Source[]=await request('sources-list')
      if(alive){setItems(saved.map(m=>({...m,sent:true})));if(saved.length)used.current=true}
    }
    if(browser)return ()=>{revision.current++}
    void restore().catch(()=>{if(alive)tell('无法恢复写作附件，请重新添加。')})
      .finally(()=>{if(alive)reading.current=false})
    return ()=>{alive=false;revision.current++}
  },[enabled,filePath,draft,workspace])

  async function prepare(instruction:string,original:typeof editor.state,tracking:boolean,bound?:string){
    if(reading.current)throw Error('正在处理附件，请稍后重试。')
    const doc=original.doc
    const blank=doc.childCount===1&&doc.firstChild?.type.name==='docParagraph'&&doc.firstChild.content.size===0
    const mode=writingMode(instruction,minutes.active,!original.selection.empty,blank)
    const sourcesOnly=attachmentsOnly(instruction,minutes.active)
    if(sourcesOnly){
      if(!items.length)throw Error('请先添加本次允许使用的附件。')
      if(mode!=='answer')throw Error('请先取消选区，单独询问附件，或明确允许读取待修改的正文。')
      const all=await loadAll()
      const materials=minutes.active&&proposalOnly(instruction)
        ?all.filter(m=>m.purpose==='申请'||m.purpose==='勘误'):all
      if(!materials.length)throw Error('请先添加上会报告。')
      return {mode,sourcesOnly,references:referenceMaterials(materials,minutes.active),context:materialContext(materials,minutes.active)}
    }
    if(original.selection.empty&&minutes.active&&mode==='answer'&&asksMissingFields(instruction)){
      const fields=minutes.review.findings.flatMap(f=>f.field?[f.field]:[])
      const reply=fields.length?'还需填写'+fields.join('、')+'。':'未发现待填占位符，请核对正文。'
      return {mode,context:'',turn:{local:true,canWrite:false,end:()=>reply}}
    }
    if(original.selection.empty&&bound==='open-source-review'){
      const report=locate(original.doc)
      if(!report)throw Error('评估模板已变化')
      // The active run supplies the approved rules exactly once.
      return createReport(original.doc,report,instruction,await loadAll(),'',tracking,mode==='answer')
    }
    if(mode==='unlocated')throw Error('请先选中要补写的内容，或说明要新写一段。')
    const paragraph=mode==='normal'&&blank&&!minutes.active?paragraphRequest(instruction):undefined
    const readBody=mode==='answer'&&!blank&&!minutes.active&&original.selection.empty
    if(!paragraph&&!items.length&&mode!=='minutes'&&!(mode==='answer'&&minutes.active))return mode==='answer'||mode==='selection'?{mode,readBody,question:instruction,doc,context:''}:undefined
    const materials=await loadAll()
    if(mode==='minutes'&&bound!=='committee-minutes')throw Error('纪要写作技能未启用')
    if(mode==='minutes'&&tracking)throw Error('请关闭修订后填写模板，或选中文字进行修订。')
    const plan=mode==='minutes'?planMinutes(materials,instruction,minutes.review.slots):undefined
    if(plan?.conflict)return {mode:'answer',sourcesOnly:true,context:materialContext(materials,true)+'\n本轮仅说明未写入原因。'+plan.conflict}
    const review=mode==='answer'&&minutes.active?minutesReview(materials,minutes.review.slots):''
    const findings=mode==='answer'&&minutes.active?minutes.review.findings.map(f=>f.message).join('、'):''
    const context=plan?.local?'':(materials.length?materialContext(plan?.reportSources??materials,minutes.active):'')+
      (findings?'\n仅在用户询问缺项或校核时说明，空位不等于错误。'+findings:'')+(review?'\n本地核对结果，请区分空位和材料缺失。\n'+review:'')
    // Recheck file-backed tickets at the write boundary, after model latency.
    const verifySources=async()=>{
      for(const source of items)if(source.zxTicket)await read(source)
    }
    const {from,to}=original.selection
    const slot=mode==='selection'&&materials.length&&/(?:选中文字|选中的文字|选区)(?:直接)?替换(?:成|为)(?:一|1)段/.test(instruction)
      &&slotTarget(doc.textBetween(from,to,'\n'))
      ?briefEvidence(materials,instruction):undefined
    const brief=paragraph&&materials.length?{...paragraph,...briefEvidence(materials,instruction)}:paragraph
    const references=mode==='answer'&&materials.length?referenceMaterials(materials,minutes.active):undefined
    return {mode,context,slot,paragraph:brief,references,readBody,question:instruction,doc,slots:plan?.slots,verifySources,
      turn:plan?minutesTurn(plan,materials.map(m=>m.digest.slice(0,12))):undefined}
  }

  const native=useAttachmentPreview((card,image)=>
    previewContent(card,items,async source=>(await sourceFile(source)).arrayBuffer(),image,readTicket,window.desktop.readAttachment),
    only?()=>tell('仅读选区时不读取附件。'):undefined)
  const local=useBrowserMaterials({active:browser&&enabled,items,read,add,blocked:only,tell})
  const {previewButton,dismiss}=browser?local:native
  useEffect(()=>()=>dismiss(),[filePath,draft,workspace,session,only,enabled])
  const keyOf=(m:Source)=>'word:'+m.digest
  function remove(path:string){
    dismiss(path)
    const item=items.find(m=>keyOf(m)===path)
    if(!item)return false
    if(busy||reading.current)return true
    const next=items.filter(m=>m!==item)
    clear()
    reading.current=true
    const current=revision.current
    void bind(next).then(()=>{
      if(current===revision.current)setItems(next)
      if((!filePath||!item.sent)&&item.zxTicket)void request('sources-release',{id:item.zxTicket}).catch(()=>{})
    }).catch(()=>tell('移除失败，请重试。')).finally(()=>{reading.current=false})
    return true
  }
  useEffect(()=>{
    if(!incoming)return
    if(incoming.path!==filePath||!enabled){setIncoming(undefined);return}
    if(!ready||busy||!workspace)return
    setIncoming(undefined)
    void add(incoming.materials.map(({name,text})=>new File([text],name+'（引用正文）.txt',{type:'text/plain'})))
  },[incoming,filePath,enabled,ready,busy,workspace])

  async function add(files:(File|Source)[]){
    if(!enabled||!files.length)return
    if(only||busy||reading.current){tell(only?'仅读选区时不使用附件。':'请等当前任务完成后再添加。');return}
    expandPanel?.()
    reading.current=true
    clear('正在读取材料')
    const current=revision.current
    try{
      checkFiles(files.map(f=>f instanceof File?{name:f.name,sizeBytes:f.size}:f))
      const next=await addSources(items,files,async file=>{
        if(file instanceof File&&targetName&&file.name.normalize().toLowerCase()===targetName.normalize().toLowerCase())
          throw new MaterialError('请勿将当前文档作为依据。')
        const m=file instanceof File?await readMaterial(file,targetName):await read(file)
        const source=file instanceof File?{name:file.name,digest:m.digest,sizeBytes:file.size,file}:file
        return {...source,chars:lengthOf(m)}
      },async source=>lengthOf(await read(source)))
      if(current!==revision.current)return
      setItems(next)
      used.current=true
      tell('')
    }catch(err){
      if(current===revision.current)tell('本次未添加。'+(err instanceof MaterialError?err.message:'请检查原件，使用简单 DOCX 或 UTF-8 TXT。'))
    }
    finally{reading.current=false}
  }
  useEffect(()=>{
    if(!enabled)return
    const drop=(e:DragEvent)=>{
      if(!e.dataTransfer?.files.length||!Array.from(e.dataTransfer.files).some(file=>/\.(docx|txt)$/i.test(file.name)))return
      e.preventDefault()
      e.stopImmediatePropagation()
      void add(Array.from(e.dataTransfer.files))
    }
    const over=(e:DragEvent)=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()}
    window.addEventListener('drop',drop,true)
    window.addEventListener('dragover',over,true)
    return ()=>{
      window.removeEventListener('drop',drop,true)
      window.removeEventListener('dragover',over,true)
    }
  })

  // A message consumes pending chips, not the document's read access.
  async function accepted(cards:{path:string}[]){
    const keys=new Set(cards.map(c=>c.path))
    const next=items.map(m=>keys.has(keyOf(m))?{...m,sent:true}:m)
    setItems(next)
    try{await bind(next)}catch{tell('附件仅在本次打开期间可用，重开后请重新添加。')}
  }
  const label=(m:Source)=>items.some(n=>n!==m&&n.name===m.name)?m.digest.slice(0,6)+' · '+m.name:m.name
  const cards=items.filter(m=>!m.sent).map(m=>({name:label(m),path:keyOf(m),ext:m.name.split('.').pop()!.toLowerCase(),sizeBytes:m.sizeBytes!}))
  const sent=items.filter(m=>m.sent)
  const area=browser&&enabled&&!!document.querySelector('meta[name="zx-word-area"]')
  const fileActions=(close:()=>void)=>(area||sent.length>0)&&<div style={{overflowY:'auto',maxHeight:'24vh'}}>
    {area&&<WordSource disabled={busy||only} add={add} error={tell} close={close}/>}
    {sent.map(m=><button key={keyOf(m)} type="button" className="ai-plus-item" role="menuitem"
      disabled={busy||only} title={'后续不再使用 '+label(m)} onClick={()=>{if(area)close();void remove(keyOf(m))}}>
      <span className="ai-plus-item-text" style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>停止使用 {label(m)}</span>
    </button>)}
  </div>
  return {view:browser?<>{view}{local.view}</>:view,cards,previewButton,accepted,fileActions,enabled,add,remove,prepare,used,reading,
    browser,pickLocal:local.pick}
}
