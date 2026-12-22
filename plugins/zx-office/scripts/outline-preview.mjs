import {fileURLToPath} from 'node:url'

const entry=name=>JSON.stringify(fileURLToPath(new URL('../src/'+name,import.meta.url)).replaceAll('\\','/'))
export function withOutlinePreview(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  const before=(a,b)=>change(a,b+'\n'+a)
  if(file.endsWith('/renderer/App.tsx')){
    code='import {OutlinePreview} from '+entry('outline-preview.tsx')+'\nimport type {Preview} from '+entry('outline-stream.ts')+'\n'+code
    before('  const [pageDraft, setPageDraft]', '  const [zxOutline,zxSetOutline]=useState<Preview|null>(null)')
    change('onPageDraft={setPageDraft}','onOutline={zxSetOutline} onPageDraft={setPageDraft}')
    before('                            {pageDraft && draftOnCanvas && (',
      '                            {zxOutline && !pageDraft && current===0 && slides.length===1 && !slides[0].nodes.length && <OutlinePreview plan={zxOutline}/>}')
  }
  if(!file.endsWith('/ai/AiPanel.tsx'))return code
  code="import {textForModel as zxNodeText} from './redact-view'\n"+
    'import {beginOutline,streamedTitles,type Preview} from '+entry('outline-stream.ts')+'\n'+
    'import {businessSkill,checksBusiness,factRule,reviewFacts,reviseOutline,reviewMessage} from '+entry('report-evidence.ts')+'\n'+code
  before('  onPageDraft:(draft:PageDraft|null)=>void','  onOutline:(value:Preview|null|((prev:Preview|null)=>Preview|null))=>void')
  change('  onPageDraft,zxSnapshots,','  onOutline,onPageDraft,zxSnapshots,')
  before('  const pageDrafts = pageDraftsRef.current',`  useEffect(()=>{if(!busy)onOutline(null)},[busy,onOutline])
  useEffect(()=>()=>onOutline(null),[onOutline])
  const zxChecks=useRef<string[]>([])
  const zxReview=useRef<(sys:string,user:string,signal:AbortSignal)=>Promise<{ok:boolean,text?:string}>>(async()=>({ok:false}))`)
  change('  const cancel = () => {','  const cancel = () => {\n    onOutline(null)')
  change('const zxBrief=useRef<{context:string,','const zxBrief=useRef<{source:string,business:boolean,context:string,')
  before('    void collectImageAttachments(sentAtts)',`    zxChecks.current=[]
    onOutline(zxNew?beginOutline(instruction,requestedCount(instruction)):null)`)
  change('zxBrief.current={context:instruction,',`const business=checksBusiness(instruction)
          const useBusiness=business&&(sentSkills.includes('经营复盘')||zxSkillAccess.catalog.some(([,name])=>name==='经营复盘'))
          zxBrief.current={source:instruction,business,context:[instruction,factRule,useBusiness?businessSkill:''].filter(Boolean).join('\\n'),`)
  before('    const access: DeckAccess = {',`    zxReview.current=(sys,user,signal)=>runLlmOnce(sys,user,undefined,true,signal,3500,'核对成稿事实')`)
  change("attempt?'重试大纲':'大纲')",`attempt?'重试大纲':'大纲',{onText:text=>{
            if(!zxBrief.current||a.signal?.aborted)return
            const titles=streamedTitles(text,a.count)
            if(titles.length)onOutline(prev=>prev&&prev.titles.length!==a.startPage-1+titles.length?
              {...prev,reviewing:false,titles:[...prev.titles.slice(0,a.startPage-1),...titles]}:prev)
          }})`)
  change('          if (parsed.ok) return parsed',`          if(parsed.ok){
            const brief=zxBrief.current
            const pages=parsed.outline.pages
            const publish=(reviewing:boolean)=>{
              const titles=pages.map(p=>p.title)
              if(!a.signal?.aborted)onOutline(prev=>prev?{...prev,reviewing,titles:[...prev.titles.slice(0,a.startPage-1),...titles]}:null)
            }
            if(brief?.business&&!a.signal?.aborted){
              publish(true)
              zxProgress.phase='核对大纲事实'
              const check=await reviewFacts(brief.source,pages.map((p,i)=>({page:a.startPage+i,text:p.title+'\\n'+(p.brief||'')})),
                (sys,user)=>runLlmOnce(sys,user,undefined,true,a.signal,3500,'核对大纲事实'))
              if(a.signal?.aborted)return {ok:false,error:tGlobal('aiErrStopped')}
              const changed=reviseOutline(pages,a.startPage,check)
              zxChecks.current.push(reviewMessage('大纲',check,changed))
              window.dispatchEvent(new CustomEvent('zx-fact-review',{detail:{stage:'outline',verified:check.verified,issues:check.issues.length,notes:check.notes.length,changed}}))
            }
            publish(false)
            return parsed
          }`)
  change('qcRunningRef.current || !isQcEnabled()', 'qcRunningRef.current || (!isQcEnabled()&&!zxBrief.current?.business)')
  change('const capped = pages.slice(0, QC_MAX_PAGES)','const capped = isQcEnabled()?pages.slice(0, QC_MAX_PAGES):[]')
  change("const header = tGlobal('aiQcStart',", "const header = !capped.length?'核对文稿事实':tGlobal('aiQcStart',")
  change('if (pages.length > capped.length)', 'if (capped.length && pages.length > capped.length)')
  before("      if (controller.signal.aborted) lines.push(tGlobal('aiQcStopped'))",`      const brief=zxBrief.current
      if(brief?.business&&!controller.signal.aborted){
        zxProgress.phase='核对成稿事实'
        lines.push(...zxChecks.current)
        patchLastAssistant({text:renderEntry()+'\\n正在核对成稿事实…'})
        const entries=slidesRef.current.map((s,i)=>({page:i+1,text:s.nodes.map(n=>zxNodeText(n)).filter(Boolean).join('\\n')}))
        const check=await reviewFacts(brief.source,entries,(sys,user)=>zxReview.current(sys,user,controller.signal))
        if(!controller.signal.aborted){
          lines.push(reviewMessage('成稿',check))
          window.dispatchEvent(new CustomEvent('zx-fact-review',{detail:{stage:'deck',verified:check.verified,issues:check.issues.length,notes:check.notes.length}}))
        }
      }`)
  return code
}
