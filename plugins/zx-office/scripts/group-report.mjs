import {devUrl} from './dev-paths.mjs'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const file=name=>new URL('../src/'+name,import.meta.url)
const entry=name=>JSON.stringify(fileURLToPath(file(name)).replaceAll('\\','/'))
// The approved artwork stays outside Git. Bundle it locally, never fetch or read a user's deck at runtime.
export function groupAsset(){
  const path=process.env.ZX_OFFICE_GROUP_TEMPLATE||new URL('智询设计/集团PPT模板/扩展版/集团汇报版式库_27式.potx',devUrl)
  const asset=readFileSync(path)
  if(createHash('sha256').update(asset).digest('hex')!=='963fcde24d5ace35498dc627b10a2446d68872d96ce8db7a6d55191b2868e4f8')
    throw Error('集团汇报模板与已验收的版式字段不匹配')
  return asset
}

const skeleton=JSON.stringify(fileURLToPath(new URL('KnowWork-research/GenOffice-KW/apps/slides/src/renderer/ai/layout-skeleton.ts',devUrl)).replaceAll('\\','/'))

export function groupMain(code,replace){
  // Python cannot resolve paths inside Electron's app.asar.
  const office=new URL('KnowWork-research/KnowWork/runtime-host/plugins/dsh-host/skills/resources/office/',devUrl)
  const scripts=['validate.py','ooxml.py','soffice.py'].map(name=>readFileSync(new URL(name,office),'utf8'))
  const parse="      const parsed = parsePageSpec(String(op?.specJson ?? ''))"
  code=replace(code,parse,`      if(op?.zxTemplate){
        try{
          const bytes=op.zxTemplate===true?Buffer.from('${groupAsset().toString('base64')}','base64'):op.zxTemplate
          if(!(bytes instanceof Uint8Array)||bytes.byteLength>32*1024*1024)throw Error('模板过大')
          const {deck}=await openPptx(bytes)
          const metrics=getFontMetrics()
          const layout=extractLayoutSkeleton(deck.slides.map((slide,i)=>
            buildRenderSlide(slide,deck.size,{fitWidthPx:1280,metrics,slideNo:i+1})))
          if(layout)return {ok:true,layout}
        }catch{}
        return {ok:false,error:'无法读取参考模板的版式，请检查文件或更换模板。'}
      }
`+parse)
  const cache='        const path = randomUUID()\n        let size=bytes.byteLength'
  code=replace(code,cache,'        await validateSlidePackage(bytes,zxOfficeScripts)\n'+cache)
  return `import {validateSlidePackage} from ${entry('knowwork.ts')}
import {extractLayoutSkeleton} from ${skeleton}
const zxOfficeScripts=${JSON.stringify(scripts)} as const
`+code
}

export function groupPanel(code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  const hook='  const loopRef = useRef<AgentLoop | null>(null)'
  change(hook,`  const [zxChoice,zxSetChoice]=useState<Choice>('auto')
  const zxTemplatePicker=useRef<HTMLInputElement>(null)
  const [zxReference,zxSetReference]=useState<File|null>(null)
  const zxBrief=useRef<{context:string,template?:string,styleSkill?:string,layout?:unknown}|null>(null)
`+hook)
  change('    const access: DeckAccess = {',`    const access: DeckAccess = {
      zxBrief:()=>zxBrief.current,`)
  change('      loadStyleTemplate: async (name) => {',`      loadStyleTemplate: async (name) => {
        if(name==='zx-local' && zxBrief.current?.styleSkill){
          const {styleSkill,layout}=zxBrief.current
          return {ok:true,styleSkill,layout}
        }`)
  change('    void collectImageAttachments(sentAtts)',`    zxBrief.current=null
    const zxNew=!currentFilePath && !scope && !sentAtts.length && !opts?.slideShot &&
      !historicChat.length && (!chat.length||opts?.retry||chat.at(-1)?.error) &&
      slidesRef.current.length===1 && !slidesRef.current[0].nodes.length && createsReport(instruction)
    void collectImageAttachments(sentAtts)`)
  const start='        runStartingRef.current = false\n        await onBeforeRunRef.current?.()'
  change(start,`        if(zxNew){
          const mode=zxReference?'reference':reportMode(instruction,zxChoice)
          let layout
          if(mode==='standard'||zxReference){
            zxProgress.phase='读取本地模板版式'
            const template=zxReference?(zxReference.size<=32*1024*1024?new Uint8Array(await zxReference.arrayBuffer()):null):true
            const result=template && await window.slidesApi.localGeneratePage({specJson:'',zxTemplate:template})
            if(!result?.ok){
              patchLastAssistant({error:result?.error||'参考模板不能超过 32 MB。',streaming:false})
              runStartingRef.current=false
              setBusy(false)
              return
            }
            layout=result.layout
          }
          const styleSkill=mode==='free'?undefined:mode==='reference'?'按所附版式、标题位置、色彩和留白生成，原文不作为内容。':
            visualSkill.body+' 视觉规范 '+JSON.stringify(visualSkill.palette)
          zxBrief.current={context:instruction,template:styleSkill?'zx-local':undefined,styleSkill,layout}
          zxProgress.phase='等待模型规划文稿'
          const count=requestedCount(instruction)
          modelInstruction+='\\n用户已确认新建。直接调用 generate_deck，用 topic 和 approx_pages'+(count?'='+count:'')+
            '，不传 pages，由编辑器规划大纲和逐页生成。原始要求已作为 context 传入。若数字来自用户输入，传 dataSource="user"。保留原始口径和单位，只用可编辑文字和图形。'
        }
`+start)
  change('    let forceGeometryOnly = false','    let forceGeometryOnly = true')
  change('  const newChat = () => {',`  const newChat = () => {
    zxBrief.current=null
    zxSetReference(null)
    zxSetChoice('auto')`)
  change('              <AiSkillsMenu',`              {!currentFilePath && !historicChat.length && (!chat.length || chat.at(-1)?.error) && slidesRef.current.length===1 && !slidesRef.current[0].nodes.length &&
                <select aria-label="PPT 生成风格" title="新建演示文稿时使用。智能选择会根据要求决定是否使用集团模板。" value={zxReference?'reference':zxChoice}
                  onChange={e=>{
                    if(e.target.value==='reference'){zxTemplatePicker.current?.click();return}
                    zxSetReference(null);zxSetChoice(e.target.value as Choice)
                  }} disabled={busy}
                  style={{background:'transparent',color:'inherit',border:0,fontSize:12,maxWidth:108,cursor:'pointer'}}>
                  {Object.entries(modes).map(([id,label])=><option key={id} value={id} style={{color:'CanvasText',background:'Canvas'}}>{label}</option>)}
                  <option value="reference" style={{color:'CanvasText',background:'Canvas'}}>{zxReference?zxReference.name:'使用本地 PPT 模板…'}</option>
                </select>}
              <input type="file" hidden ref={zxTemplatePicker} accept=".pptx,.potx" aria-label="选择本地参考模板" onChange={e=>{
                const file=e.currentTarget.files?.[0]
                if(file)zxSetReference(file)
                e.currentTarget.value=''
              }}/>
              <AiSkillsMenu`)
  return `import {modes,createsReport,reportMode,visualSkill,type Choice} from ${entry('report-style.ts')}
import {requestedCount} from ${entry('group-plan.ts')}\n`+code
}
