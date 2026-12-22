import {devUrl} from './dev-paths.mjs'
import {withOutlinePreview} from './outline-preview.mjs'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=new URL('KnowWork-research/GenOffice/',devUrl)
const folder='apps/slides/src/renderer/'
const inputs=['App.tsx','styles.css','ai/slides-skill.ts','ai/AiPanel.tsx']
let upstream

// Use the pinned editor implementation. Do not maintain another queue or draft UI.
function sources(){
  if(!upstream){
    execFileSync('git',['diff','--quiet','fa5b3a04aaaa15781f5ec38645cbbb2f7bb7490f','--',...inputs.map(file=>folder+file)],{cwd:fileURLToPath(root)})
    upstream=inputs.map(file=>readFileSync(new URL(folder+file,root),'utf8').replaceAll('\r\n','\n'))
  }
  return upstream
}
function section(source,from,to){
  const start=source.indexOf(from)
  const end=source.indexOf(to,start+from.length)
  if(start<0||end<0)throw Error('Missing GenOffice source block '+from)
  return source.slice(start,end)
}

/** GenOffice page-draft feed with the pinned KW renderer and local page builder. */
export function canvasDraft(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  if(file.endsWith('/apps/slides/src/main/slides-main.ts')){
    code="import {draftPageSpecJson,withPicturePlaces} from 'zx:spec'\n"+code
    const hook="  ipcMain.handle(\n    'slides:local-page-generate',"
    change(hook,`  ipcMain.handle('slides:local-page-draft',async (_e,op)=>{
    if(typeof op?.partial!=='string'||op.partial.length>300000)return null
    const draft=draftPageSpecJson(op.partial)
    if(!draft||draft.elements<=op.have||draft.elements>200)return null
    try{
      const parsed=parsePageSpec(draft.json)
      if(!parsed.ok)return null
      const {bytes}=await buildPagePptx(withPicturePlaces(parsed.spec),{
        fontMetrics:getFontMetrics(),fetchImage:async()=>null
      })
      const opened=await openPptx(bytes)
      const page=opened.deck.slides[0]
      if(!page)return null
      promoteSlideBackground(page,opened.deck.size)
      autofitGeneratedTextBoxes(page)
      return {slide:buildRenderSlide(page,opened.deck.size,{fitWidthPx:1280,metrics:getFontMetrics()}),elements:draft.elements}
    }catch{return null}
  })
`+hook)
  }
  if(!file.includes('/apps/slides/src/renderer/'))return code
  const [app,css,skill,panel]=sources()
  if(file.endsWith('/ai/slides-skill.ts')){
    const batch=section(code,'      const GEN_BATCH = 2','\n')
    change(batch,section(skill,'      const GEN_CONCURRENCY = 2','\n'))
    change('  generatePageLocal?(args: {','  generatePageLocal?(args: {\n    onResponseStarted?:()=>void\n    draftAt?:number')
    change('      const genOne = async (p: Record<string, unknown>, pageIndex: number) => {',
      section(skill,'      const genOne = async (','        // Mark as running').trimEnd())
    const end='        }\n        const res = await tryGenerate(pageArgs, pageIndex)'
    change(end,section(skill,'          ...(onResponseStarted ? { onResponseStarted } : {}),',end)+end)
    const after='      if (!cancelled()) await flushLanded() // Finalize'
    const original=section(skill,'      // A page that finishes hands its place',after)
    // KW retains a separate retry pass for pages that never produced a marker.
    const failure='              pageProgressItems[idx] = {'
    change(section(code,'      for (let start = 0; start < total; start += GEN_BATCH)',after),
      replace(original,failure,'              genFailed.push(idx)\n'+failure))
  }
  if(file.endsWith('/renderer/App.tsx')){
    code="import type {PageDraft} from 'zx:feed'\n"+code
    const hook='  const [current, setCurrent] = useState(0)'
    change(hook,hook+'\n'+section(app,'  const [pageDraft, setPageDraft]','\n'))
    const slide='\n  const slide = slides[current]\n'
    const deps='  }, [draftIsNewPage, draftOnCanvas, slides.length])'
    change(slide,slide+section(app,'  const draftAt = pageDraft ?',deps)+deps+'\n')
    change('                zxMark={setZxMark}', '                zxMark={setZxMark} onPageDraft={setPageDraft}')
    change("thumb $"+ "{i === current ? 'active'", "thumb $"+"{i === current && !(draftIsNewPage && draftOnCanvas) ? 'active'")
    change('<SlideThumb slide={s} images={images} width={thumbW}', '<SlideThumb slide={i===draftAt?pageDraft!.slide:s} images={images} width={thumbW}')
    const end='                      </div>\n                      <div className="thumb-resizer"'
    change(end,section(app,'                        {pageDraft && draftIsNewPage && (',end)+end)
    const grid='                            {showGrid &&'
    change(grid,section(app,'                            {pageDraft && draftOnCanvas && (',grid)+grid)
  }
  if(file.endsWith('/renderer/styles.css')){
    change('\n.thumb {','\n.thumb,\n.thumb-draft {')
    change('\n.thumb.active {','\n.thumb.active,\n.thumb-draft.active {')
    code+='\n'+section(css,'.thumb-draft {\n  cursor: default;','\n.thumb-num {')+
      section(css,'.page-draft-overlay {','/* ================= Context menu')
  }
  if(file.endsWith('/ai/AiPanel.tsx')){
    code="import {createPageDraftBoard,createPageDraftFeed,type PageDraft} from 'zx:feed'\n"+
      section(panel,'const PAGE_DRAFT_INTERVAL_MS =','\n')+'\n'+code
    change('  zxSnapshots:number[]','  onPageDraft:(draft:PageDraft|null)=>void\n  zxSnapshots:number[]')
    change('  zxSnapshots,zxMark,zxCanRollback,zxLocate,','  onPageDraft,zxSnapshots,zxMark,zxCanRollback,zxLocate,')
    change('  const zxBefore=useRef<RenderSlide[]>([])',section(panel,'  const onPageDraftRef = useRef(onPageDraft)','  const pageDrafts = pageDraftsRef.current')+
      '  const pageDrafts = pageDraftsRef.current\n  useEffect(()=>{if(!busy)pageDrafts.clear()},[busy,pageDrafts])\n  useEffect(()=>()=>pageDrafts.clear(),[pageDrafts])\n  const zxBefore=useRef<RenderSlide[]>([])')
    const opts='opts:{onStarted?:()=>void;onText?:(text:string)=>void}={}'
    change("      label='',","      label='',"+opts+',')
    change('      label="",','      label="",'+opts+',')
    change('        maxTokens,label,','        maxTokens,label,opts,')
    change('timeoutMs, signal, maxTokens,label)','timeoutMs, signal, maxTokens,label,opts)')
    change("          if (chunk.type === 'delta') buf += chunk.text ?? ''","          if(chunk.type!=='ping')opts.onStarted?.()\n          if(chunk.type==='delta'){buf+=chunk.text??'';opts.onText?.(buf)}")
    const feed=section(panel,'        const draft = createPageDraftFeed({','        // only the first spec')
      .replace('partial: specFonts(partial)','partial').replace('              ...pageOp,\n','')
    const start="        let lastErr = ''\n        for (let attempt = 0; attempt < 2; attempt++) {"
    const pageBlock=section(code,'      generatePageLocal: async (args) => {','      // ── In-tool planning:')
    const call="(attempt?' · 重试':''))"
    const finish="        return { ok: false, error: lastErr || tGlobal('aiErrUnknown') }"
    const body=replace(pageBlock,start,feed+'        let written=false\n        try {\n'+start+'\n          draft.restart()')
    const request=replace(body,call,"(attempt?' · 重试':''),{onStarted:args.onResponseStarted,onText:draft.push})")
    const result=replace(request,'if (res?.ok && res.marker) return res','if (res?.ok && res.marker){written=true;return res}')
    change(pageBlock,replace(result,finish,finish+'\n'+section(panel,'        } finally {\n          draft.close()','\n      },')))
    change('            const appendedFrom =','            pageDrafts.dropWritten()\n            const appendedFrom =')
    change('  const cancel = () => {','  const cancel = () => {\n    pageDrafts.clear()')
  }
  return withOutlinePreview(file,code,replace)
}
