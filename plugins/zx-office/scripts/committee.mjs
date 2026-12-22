import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'

import {wordTemplates} from '../src/word-templates.ts'
import {wordPacks,validateCatalog} from '../src/office-skills.ts'
validateCatalog()
const packs=wordPacks({})
const committee=JSON.stringify(fileURLToPath(new URL('../src/committee.ts',import.meta.url)).replaceAll('\\','/'))
const local=process.env.ZX_MINUTES_LOCAL_SHA256
export const bytes=readFileSync(new URL(local?'../.evidence/committee-minutes.docx':'../src/skills/committee-minutes/assets/template.docx',import.meta.url))
const reviewSha=process.env.ZX_REVIEW_LOCAL_SHA256
export const reviewMaster=readFileSync(new URL(reviewSha?'../.evidence/open-source-review.docx':'../src/templates/open-source-review/template.docx',import.meta.url))
if(reviewSha&&createHash('sha256').update(reviewMaster).digest('hex')!==reviewSha.toLowerCase())throw Error('本地开源评估母版摘要不匹配')
if(local&&createHash('sha256').update(bytes).digest('hex')!==local.toLowerCase())throw Error('本地纪要母版摘要不匹配')

const masters=new Map([['committee-minutes',bytes],['open-source-review',reviewMaster]])
for(const {id} of wordTemplates){
  const content=masters.get(id)
  if(!content||content.readUInt32LE(0)!==0x04034b50||!content.includes('word/document.xml'))
    throw Error('缺少有效的 Word 母版 '+id)
}

export function withCommittee(file,source,replace){
  const change=(from,to)=>{source=replace(source,from,to)}
  if(file.endsWith('/apps/docs/src/renderer/file-actions.ts')){
    change('function newFile(ctx: FileActionContext)', 'function newFile(ctx: FileActionContext, master?: "committee-minutes" | "open-source-review")')
    // The initial blank document can still be waiting for its hidden iframe to be shown.
    change('function focusDocumentStart(editor: Editor): void {\n  const startedAt', `function focusDocumentStart(editor: Editor, position: number | 'start' = 'start'): void {
  const generation = openGeneration
  const startedAt`)
    change('if (editor.isDestroyed) return\n    const active = document.activeElement', 'if (editor.isDestroyed || generation !== openGeneration) return\n    const active = document.activeElement')
    // A floating picture is the first node on the cover. Start in the editable project line.
    change("editor.commands.focus('start', { scrollIntoView: false })", "editor.commands.focus(position, { scrollIntoView: false })")
    change('    focusDocumentStart(ctx.editor)\n    noteDocumentSwapped()', `    let firstField: number | 'start' = 'start'
    if (master === 'open-source-review') {
      ctx.editor.state.doc.descendants((node,pos) => {
        if (firstField !== 'start') return false
        if (node.isTextblock && node.textContent.includes('【项目名称】')) firstField = pos + 1
      })
    }
    if (firstField !== 'start') ctx.editor.commands.setTextSelection(firstField)
    focusDocumentStart(ctx.editor, firstField)
    noteDocumentSwapped()`)
    change('ctx.setHeader(null)', `ctx.setHeader(master && parsed.headerParas?.length ? {
      text: parsed.headerText ?? '', pageNumber: parsed.headerHasPageNumber, paras: parsed.headerParas
    } : null)`)
    change('ctx.setFooter(null)', `ctx.setFooter(master && parsed.footerHasPageNumber ? {
      text: parsed.footerText ?? '', pageNumber: parsed.footerHasPageNumber, paras: parsed.footerParas ?? undefined
    } : null)`)
    change('const bytes = await blankDocxBytes()',`const template = master==='open-source-review'
      ? {name:'开源技术准入评估报告', data:'${reviewMaster.toString('base64')}'}
      : master==='committee-minutes' ? {name:'技术架构委员会会议纪要', data:'${bytes.toString('base64')}'} : null
    const bytes = template ? Uint8Array.from(atob(template.data),c=>c.charCodeAt(0)) : await blankDocxBytes()`)
    change("fileName: t('appUntitledDocx'), hash: '', isBlank: true", "fileName: template?template.name+'.docx':t('appUntitledDocx'), hash: '', isBlank: !template")
    change('ctx.dirtyRef.current = false\n    // same rule', 'ctx.dirtyRef.current = !!template\n    // same rule')
    change("ctx.setShowAi(aiPanelInitiallyOpen('aidocs.showAi'))\n    ctx.setStatus(t('appNewDocCreated'))",
      "ctx.setShowAi(!!template || aiPanelInitiallyOpen('aidocs.showAi'))\n    ctx.setStatus(template?'已新建'+template.name:t('appNewDocCreated'))")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')){
    const hook='  const [attachedSkills, setAttachedSkills] = useState<string[]>([])'
    change(hook,hook+`
  useEffect(()=>bindWordTemplates(zxPacks,()=>editor.isDestroyed?undefined:wordProfile(editor.state.doc,locateReview)),[editor])
  const minutes=useCommittee(editor)`)
    const local=file=>JSON.stringify(fileURLToPath(new URL('../src/'+file,import.meta.url)).replaceAll('\\','/'))
    source='import {bindWordTemplates} from '+local('skill-request.ts')+'\n'+
      'import {wordProfile} from '+local('word-profile.ts')+'\n'+
      'import {locate as locateReview} from '+local('skills/open-source-review/report.ts')+'\n'+
      'const zxPacks='+JSON.stringify(packs)+'\n'+source
    change('const sentSkills = attachSkills ? attachedSkillsRef.current : []',
      'const sentSkills = minutes.skills(instruction,attachSkills ? attachedSkillsRef.current : [])')
    source='import {useCommittee} from '+committee+'\n'+source
  }
  return source
}
