import {resolve} from 'node:path'
const entry=JSON.stringify(resolve(import.meta.dirname,'../src/word-proof.tsx').replaceAll('\\','/'))

export function withProofing(file,code,replace){
  const change=(a,b)=>{code=replace(code,a,b)}
  if(file.endsWith('/packages/ui/src/ai-attachments.tsx')){
    change('  previews,','  previews, previewButton,')
    change('  previews: Record<string, string>', '  previews: Record<string, string>\n  previewButton?:(a:AiAttachmentLike,image?:string)=>React.ReactNode')
    for(const kind of ['thumb','card']){
      const span='className="ai-attachment-'+kind+'" title={a.name}>'
      change(span,span+'{previewButton?.(a,previews[a.path])}')
    }
    return code
  }
  if(!file.includes('/apps/docs/src/renderer/'))return code
  if(file.endsWith('/ai/zx-grammar.ts')){
    change('Report grammar problems only:', '检查明确的中文错别字、同音误用和语法错误。Also report')
    change('Do not report spelling mistakes, style or matters of taste.', 'Do not report style preferences or rewrite correct text.')
    // A broken response is an unfinished check. Only a parsed [] is a clean result.
    change(`  if (open === -1 || close < open) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(content.slice(open, close + 1))
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []`, `  if (open === -1 || close < open) throw Error('Incomplete proofreading response')
  const parsed = JSON.parse(content.slice(open, close + 1))`)
    change('      suggestions,\n    })\n  }\n  return out', `      suggestions,
    })
  }
  if (parsed.length && !out.length) throw Error('Invalid proofreading items')
  return out`)
    return code
  }
  if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    change('  AI_REWRITE_ACK_KEY,\n','')
    const start=code.indexOf('  // Review > Editor,')
    const end=code.indexOf('  // "has unsaved changes"',start)
    if(start<0||end<0)throw Error('Missing Word proofread action')
    change(code.slice(start,end),`  const runAiProofread = useCallback(() => {
    const ed=editorRef.current
    if(!ed||ed.isDestroyed||!ed.state.doc.textContent.trim())return
    setShowAi(true)
    setAiPresetRaw({text:'',nonce:Date.now(),proof:{doc:ed.state.doc,selection:ed.state.selection}})
  }, [])

`)
    change("      // Word's Editor / Translate start working as soon as they're clicked",
      '      if(text===null)return runAiProofread()')
  }
  if(file.endsWith('/apps/docs/src/renderer/components/ribbon-tabs.tsx')){
    // Retain the native language menu and icon assets. Review keeps Word spelling.
    const cut=(from,to)=>{
      const start=code.indexOf(from),end=code.indexOf(to,start+1)
      if(start<0||end<0)throw Error('Missing ribbon boundary '+from)
      const part=code.slice(start,end)
      change(part,'')
      return part
    }
    change('  hostOwnsAi,\n','')
    cut('/** One-time "AI rewrites','export type { BalloonMode')
    cut('  // One-time acknowledgement before','  return (\n    <>\n      {/* Word: Proofing')
    change('      {/* Word: Proofing (Editor) sits leftmost */}\n','')
    cut('          <button\n            className="rb-big"\n            disabled={!hasDoc}\n            data-tip={`${t(\'ribbonEditorTip\')}', '          <button\n            className={`rb-big ${spellcheck')
    const start=code.indexOf('data-tip={`${t(\'ribbonTranslateTip\')}')
    if(start<0)throw Error('Missing translation menu')
    const block=code.slice(code.lastIndexOf('      <div className="ribbon-group">',start),code.indexOf('      <div className="ribbon-group">',start))
    change(block,'')
    code=code.replaceAll('${aiCreditNote()}','')
    if(/aiCreditNote|confirmAiRewrite|hasRangeSelection/.test(code))throw Error('Obsolete review actions remain')
    const menu=block.slice(block.indexOf('<div className="rb-split-wrap">'),block.indexOf('\n        </div>'))
      .replace('className="rb-big"','className="rb-big ai-entry"')
      .replace('disabled={!hasDoc}','disabled={disabled}')
      .replace('data-tip={`${t(\'ribbonTranslateTip\')}${aiCreditNote()}`}','data-tip={t("ribbonTranslateTip")}')
      .replace("t('ribbonTranslate')","label")
      .replace('hasRangeSelection()', '!editor.state.selection.empty')
      .replace('confirmAiRewrite()', "window.confirm(t('ribbonAiRewriteConfirm'))")
    code+=`
export function WordReviewActions({editor,disabled,dropdown,setDropdown,onAiPreset}){
  const {lang,t}=useI18n()
  const zh=lang.startsWith('zh')
  const label=zh?'AI 翻译':'AI Translate'
  const proof=zh?'AI 校对':'AI Proofread'
  return <>
    <button className="rb-big ai-entry" disabled={disabled} data-tip={proof+' · F7'} onClick={()=>onAiPreset(null)}>
      <span className="rb-big-icon"><span className="ai-feature-icon" aria-hidden="true">
        <img src={iconEditor} width={22} height={22} alt="" />
      </span></span>
      <span>{proof}</span>
    </button>
    ${menu}
  </>
}
`
  }
  if(file.endsWith('/apps/docs/src/renderer/components/Ribbon.tsx')){
    change('  ReviewTab,','  ReviewTab, WordReviewActions,')
    const polish="                  <span>{t('aiPolishBtn')}</span>\n                </button>"
    change(polish,polish+`
                <WordReviewActions editor={editor} disabled={docEmpty} dropdown={dropdown}
                  setDropdown={setDropdown} onAiPreset={onAiPreset} />`)
  }
  if(/\/apps\/docs\/src\/renderer\/i18n\/ribbon\/[\w-]+\.ts$/.test(file)){
    const zh=/\/zh(-TW)?\.ts$/.test(file)
    if(!code.includes('ribbonAiCreditNote:'))return code
    const start=code.indexOf('  ribbonAiCreditNote:')
    const end=code.indexOf('  ribbonTabHome:',start)
    if(start<0||end<0)throw Error('Missing rewrite confirmation')
    change(code.slice(start,end),'  ribbonAiRewriteConfirm: '+JSON.stringify(zh?
      '将翻译并替换全文，修改会保留为修订。要继续吗？':'Translate and replace the entire document with tracked changes?')+',\n')
  }
  if(file.endsWith('/components/AiAskPopover.tsx')){
    // A local selection belongs to one send. Never enqueue it for a later cursor position.
    change('  const hostAi = hostOwnsAi()', '  const hostAi = hostOwnsAi() || !editor.state.selection.empty')
    change('      {trigger && !open && showAskTrigger && (',`      {trigger && !open && showAskTrigger && new URL(location.href).searchParams.get('zxEvidence')==='1' ? (
        <div className="ai-ask-trigger zx-ask-group" role="group" aria-label="选中文字操作"
          style={{left:Math.max(8,Math.min(trigger.left,window.innerWidth-310)),top:Math.min(trigger.top,window.innerHeight-48)}}
          onMouseDown={e=>e.preventDefault()}>
          <button onClick={openFromSelection}>{t('aiAskBtn')}</button>
          {actions.map((action,i)=><button key={action} type="button" title={action+' · Ctrl+Alt+'+shortcuts[i]}
            aria-keyshortcuts={'Control+Alt+'+shortcuts[i]}
            onClick={()=>window.dispatchEvent(new CustomEvent('zx-word-suggest',{detail:action}))}>{action}</button>)}
        </div>
      ) : trigger && !open && showAskTrigger && (`)
    return 'import {actions,shortcuts} from '+entry.replace('word-proof.tsx','word-language.ts')+'\n'+code
  }
  if(file.endsWith('/editor/extensions.ts')){
    change('  StreamingTailGuardExtension,','  StreamingTailGuardExtension, AiScopeGuardExtension, GrammarMarksExtension,')
    return "import {AiScopeGuardExtension} from 'zx:guard'\nimport {GrammarMarksExtension} from 'zx:marks'\n"+code
  }
  if(file.endsWith('/components/ContextMenu.tsx')){
    change("          {item(t('appSynonyms'), {",`          {hasSelection && new URL(location.href).searchParams.get('zxEvidence')==='1' &&
            item('核对依据', {
              disabled: isRedactedSelection || !editor.isEditable,
              ai: true,
              key: 'Ctrl+Alt+L',
              onClick: run(() => window.dispatchEvent(new CustomEvent('zx-word-suggest',{detail:'核对依据'}))),
            })}
          {item(t('appSynonyms'), {`)
    change('disabled: !synonymText,','disabled: !synonymText || isRedactedSelection || !editor.isEditable,')
    change("onAiPreset(t('appSynonymsPrompt', { text: synonymText }))","showSynonyms(editor,synonymText,from,to,menu.x,menu.y)")
    return 'import {showSynonyms} from '+entry+'\n'+code
  }
  if(file.endsWith('/ai/protocol.ts')){
    change('export const HTML_RULES = [','export const HTML_RULES = [\n  blockRule,')
    change('export function parseHtmlFragment(raw: string, numIds: NumIds): PmNode[] {',`export function parseHtmlFragment(raw: string, numIds: NumIds, single=false): PmNode[] {
  const nodes=zxReadBlocks(raw,numIds)
  return single?nodes:splitItems(nodes)
}
function zxReadBlocks(raw: string, numIds: NumIds): PmNode[] {`)
    change('  // plain text response (no tags): one paragraph per blank-line-separated chunk','  // Each explicit line in generated plain text starts a paragraph.')
    change('      .split(/\\n{2,}/)','      .split(/(?:\\r?\\n)+/)')
    change('  const pushFormula = (el: Element) => {','  unwrapBlocks(parsed.body)\n  const pushFormula = (el: Element) => {')
    return 'import {blockRule,splitItems,unwrapBlocks} from '+entry.replace('word-proof.tsx','word-structure.ts')+'\n'+code
  }
  if(file.endsWith('/ai/tools.ts')){
    change('nodes = parseHtmlFragment(html, numIds)\n      } catch (e) {\n        return fail(t(\'aiSumInsertContent\')',
      'nodes = parseHtmlFragment(html, numIds,!!editor.storage.aiScopeGuard.writing?.paragraph)\n      } catch (e) {\n        return fail(t(\'aiSumInsertContent\')')
    // Check native parsed text, not raw tool HTML. Keep all existing marks on
    // plain-language edits and refuse changes before the first transaction.
    change('      replaceInlineRange(editor, range.from, range.to, nodes, track)',`      const only=editor.storage.aiScopeGuard.only
      if(only?.edit){
        let text=nodes.map(n=>n.textContent).join('')
        const original=doc.textBetween(range.from,range.to)
        if(only.prefix&&text.startsWith(only.prefix))text=text.slice(only.prefix.length).trimStart()
        if(only.prefix&&(!text.trim()||nodes.some(n=>!n.isText)||/^[（(]?[一二三四五六七八九十\\d]+[）)、.．]/.test(text))){
          only.reason='请只提交所选分项的正文，保留原编号。'
          return fail(t('aiSumReplaceSelection'),only.reason)
        }
        const slot=editor.storage.aiScopeGuard.writing?.slot
        if(slot){
          try{text=slotText(original,text,slot)}catch(error){
            only.reason=error.message
            return fail(t('aiSumReplaceSelection'),only.reason)
          }
        }
        const reason=original===text?'原句没有变化。':only.polish&&nodes.some(n=>!n.isText)
          ?'请选择普通文字。':only.polish?rewriteWarning(original,text,only.expand):''
        if(reason){
          only.reason=reason
          return fail(t('aiSumReplaceSelection'),reason)
        }
        if(only.mixed&&nodes.some(n=>!n.isText)){
          only.reason='混排选区仅支持文字替换。'
          return fail(t('aiSumReplaceSelection'),only.reason)
        }
        if((only.prefix||only.polish||slot||only.mixed)&&anchor?.isText&&nodes.every(n=>n.isText)){
          const marks=anchor.marks.filter(m=>!REVISION_MARK_TYPES.has(m.type.name))
          nodes.splice(0,nodes.length,schema.text(text,marks))
        }
      }
      if(only?.mixed)zxReplaceStyled(editor,range.from,range.to,nodes[0].text,track)
      else replaceInlineRange(editor, range.from, range.to, nodes, track)`)
    change('      replaceBlockRange(editor, range.start, range.end, nodes, track)',`      let left=range.start,right=range.end
      const original=editor.state.doc
      while(left<right&&nodes.length>1&&sameParagraph(original.child(left),nodes[0])){
        left++
        nodes.shift()
      }
      while(left<right&&nodes.length>1&&sameParagraph(original.child(right),nodes[nodes.length-1])){
        right--
        nodes.pop()
      }
      replaceBlockRange(editor,left,right,nodes,track)`)
    return 'import {sameParagraph} from '+entry.replace('word-proof.tsx','word-structure.ts')+'\nimport {zxReplaceStyled} from "./protocol"\nimport {slotText} from '+entry.replace('word-proof.tsx','word-draft.ts')+'\nimport {rewriteWarning} from '+entry.replace('word-proof.tsx','word-language.ts')+'\n'+code
  }
  if(file.endsWith('/ai/docs-skill.ts')){
    change('      return buildDocContext(',`      const only=editor.storage.aiScopeGuard.only
      if(only){
        const {from,to,startIndex,endIndex}=frozen.scope
        if(only.doc!==frozen.doc || from!==only.from || to!==only.to)throw Error('选区已变化，请重新选择。')
        setAiScope(editor,startIndex,endIndex)
        const range=editor.storage.aiScopeGuard.range
        if(!range)throw Error('选区不可用')
        only.whole=from<=range.from+Number(frozen.doc.child(startIndex).isTextblock)&&
          to>=range.to-Number(frozen.doc.child(endIndex).isTextblock)
        // A complete, unprotected paragraph can become several paragraphs.
        // Retain the inline path for partial selections and run-level checks.
        only.start=startIndex
        only.end=endIndex
        only.inline=only.selection.$from.sameParent(only.selection.$to)&&only.selection.$from.parent.inlineContent
        const parent=only.selection.$from.parent
        if(only.inline&&only.whole&&only.edit&&!only.polish&&!only.mixed&&
          !editor.storage.aiScopeGuard.writing?.slot&&only.selection.$from.depth===1&&
          parent.type.name==='docParagraph'&&!parent.attrs.blockRevision&&!parent.attrs.pPrChange&&
          !parent.attrs.paraMarkDel&&!parent.attrs.paraMarkIns&&
          parent.content.content.every(n=>n.isText&&n.marks.every(m=>FORMAT_MARKS.has(m.type.name))))only.inline=false
        if(only.edit&&!only.inline&&!only.whole){
          only.answer=true
          only.reason='跨段修改请选中完整段落，或在一个段落内选择文字。'
        }
        return JSON.stringify(selectionContext(frozen.doc,frozen.scope,only.read,redactTextBetween))
      }
      return buildDocContext(`)
    change('()=>executeTool(', '()=>zxExecute(getEditor(),call,getPageSetup,()=>executeTool(')
    change('        getNotes?.(),\n      )),','        getNotes?.(),\n      ))),')
    return code+`
import {FORMAT_MARKS} from '../editor/caret-marks'
import {redactTextBetween} from './redact-view'
import {setAiScope} from 'zx:guard'
import {runScopedTool} from 'zx:scope'
import {auditWrite} from `+entry+`
import {selectionContext} from `+entry.replace('word-proof.tsx','word-selection.ts')+`
async function zxExecute(editor,call,setup,execute){
  const store=editor.storage.aiScopeGuard
  const only=store.only
  if(only){
    const {startBlockIndex:start,endBlockIndex:end}=call.input
    const permitted=call.name==='replace_selection'&&only.inline||
      call.name==='replace_blocks'&&!only.inline&&only.whole&&Number.isInteger(start)&&Number.isInteger(end)&&
      start>=only.start&&end<=only.end&&start<=end
    if(only.answer||!permitted||only.doc!==editor.state.doc||!only.selection.eq(editor.state.selection)||!store.range)
      return {isError:true,mutated:false,summary:'未修改选区外的内容',output:'选区已变化或操作超出范围，请重新选择。'}
  }
  store.auditHtml=''
  try{
    const result=await (only?runScopedTool(editor,call,execute):execute())
    if(!result.mutated)return result
    const html=store.auditHtml||call.input.html
    if(typeof html==='string')return auditWrite(result,html,setup,call.input.startBlockIndex??only?.start??0)
    return result
  }finally{store.auditHtml=''}
}
`
  }
  if(file.endsWith('/ai/AiPanel.tsx')){
    change("skill: composeSkills('docs+files+skills', '', [","skill: proofSkill(()=>editorRef.current,composeSkills,'docs+files+skills', '', [")
    const busy='const [busy, setBusy] = useState(false)'
    change('          const finalText = notice.current || (truncated',`          const target=editorRef.current.storage.aiScopeGuard.only
          const references=editorRef.current.storage.aiScopeGuard.writing?.references
          if(references&&!cancelled&&!notice.current){
            const checked=checkedReply(baseText,references)
            if(checked!==baseText)notice.current=checked
          }
          if(!target?.edit&&!cancelled&&safeReply(baseText)!==baseText)
            notice.current=lastMutation.current?'已修改，请核对正文。':safeReply(baseText)
          if(target?.edit&&!cancelled){
            const current=editorRef.current.state
            const changed=!!lastMutation.current&&lastMutation.current!==target.doc
            if(changed&&target.whole&&!target.inline&&target.read!=='selected'&&lastMutation.current===current.doc&&current.selection.empty){
              const end=target.end+current.doc.childCount-target.doc.childCount
              if(end>target.start)zxItems.current={doc:current.doc,selection:current.selection,binding:zxBound.current,start:target.start,end}
            }
            if(!changed&&(target.doc!==current.doc||!target.selection.eq(current.selection))){
              notice.current='原文或选区已变化，未修改正文。请重新选择后发送。'
              unsafeReplay.current=true
            }else if(!notice.current){
              notice.current=editReceipt(changed,target.reason,trackChangesRef.current)
            }
          }
          const finalText = notice.current || (truncated`)
    change(busy,busy+`
  const [zxReadScope,zxSetRead]=useState('nearby')
  const zxOnly=zxReadScope==='selected'
  const zxLastScope=useRef(null)
  const zxItems=useRef(null)
  const zxPreviousStrict=useRef(false)
  const [zxScopeNotice,zxScopeMessage]=useState('')
  const zxProof=useWordProof(editor,busy,zxScopeNotice,()=>zxScopeMessage(''),
    (from,to,value)=>zxAdoptText(editor,from,to,value,{author:'智询',zxTurn:crypto.randomUUID()},closeHistory))
  useEffect(()=>{
    const reset=()=>{zxSetRead('nearby');zxScopeMessage('')}
    reset()
    zxLastScope.current=null
    zxItems.current=null
    editor.on('selectionUpdate',reset)
    return ()=>{editor.off('selectionUpdate',reset)}
  },[editor,filePath])
  useEffect(()=>{
    if(!busy)clearSelectionRun(editor)
    return ()=>{if(busy)clearSelectionRun(editor)}
  },[busy,editor])`)
    const start='    if (!instruction || !loop || loop.busy || pendingSendRef.current) return'
    change(start,start+`
    if(busy||zxProof.active.current){zxScopeMessage('正在处理上一项任务，完成后请再次发送。');return}
    const prior=zxItems.current
    const state=editor.state
    const follow=prior&&retryScope===undefined&&state.selection.empty&&prior.binding===zxBound.current&&
      prior.doc===state.doc&&prior.selection.eq(state.selection)&&!zxOnly&&!zxCards.length&&!attachedSkills.length
      ?followItem(instruction,prior):undefined
    if(follow)editor.commands.setTextSelection({from:follow.from,to:follow.to})
    const {doc,selection}=editor.state
    const last=zxLastScope.current
    const resumed=resumeEdit(instruction,last,doc,selection,zxBound.current)
    if(resumed===null&&(last?.task||!selection.empty||requiresSelection(instruction))){
      zxScopeMessage('请重新选中原文并说明修改要求。')
      return
    }
    const request=resumed?.task??instruction
    const previous=retryScope===undefined?resumed:last
    if(retryScope!==undefined&&(!previous||previous.binding!==zxBound.current||previous.doc!==doc||!previous.selection.eq(selection))){
      zxScopeMessage('原文或选区已变化，请重新选择后发送。')
      return
    }
    const read=selectionReadScope(request,zxOnly?'selected':previous?.read??zxReadScope)
    const strict=read==='selected'
    const sourcesOnly=attachmentsOnly(displayInstruction,minutes.active)
    if(sourcesOnly&&(strict||!zxAssist.enabled)){
      zxScopeMessage('仅凭附件的请求需要启用写作附件并退出严格选区。')
      return
    }
    const intent=selection.empty?'':selectionIntent(request)
    if(!selection.empty&&!hasScopeSelection&&!follow){
      zxScopeMessage('请选中可处理的文字，或取消选区。')
      return
    }
    if(intent==='document'){
      zxScopeMessage('当前仅能修改选中文字。要修改全文，请先取消选区再发送。')
      return
    }
    if(!selection.empty&&read==='document'&&doc.textContent.length>64000){
      zxScopeMessage('正文过长，请改用「参考上下文」并移除全文引用要求。')
      return
    }
    if(selection.empty&&(strict||requiresSelection(instruction))){
      zxScopeMessage('请先选中要修改的文字。')
      return
    }
    if(zxAssist.enabled&&zxAssist.reading.current){zxScopeMessage('正在处理附件，请稍后发送。');return}
    zxScopeMessage('')`)
    change('    const zxOriginal=editorRef.current.state',`    const zxOriginal=editorRef.current.state
    const carry=intent==='edit'&&!zxEcho.length&&!zxAssist.cards.length&&!sourcesOnly&&!sentSkills.length
    zxItems.current=null
    zxLastScope.current={doc,selection,read,binding:zxBound.current,task:carry?request:''}
    zxSetRead('nearby')`)
    change('const sentAtts = attachmentsOverride ?? attachmentsRef.current',`const sentAtts = strict||sourcesOnly?[]:attachmentsOverride ?? attachmentsRef.current
    const zxMessageFiles=strict||attachmentsOverride?[]:zxAssist.cards
    const zxEcho=[...sentAtts,...zxMessageFiles]`)
    change('...(sentAtts.length > 0 ? { attachments: sentAtts } : {})','...(zxEcho.length ? {attachments:zxEcho} : {})')
    change('onAddFile={() => void pickAttachments()}','onAddFile={() => void pickAttachments()} fileActions={zxAssist.fileActions}')
    change('const sentSkills = minutes.skills(', 'const sentSkills = strict||sourcesOnly?[]:minutes.skills(')
    change('waitForFullContent(), refreshKbFiles()', 'waitForFullContent(), strict||sourcesOnly?undefined:refreshKbFiles()')
    change('const prompt=await withSkillBodies(instruction,sentSkills)', 'const prompt=sourcesOnly?displayInstruction:strict?request:await withSkillBodies(request,sentSkills)')
    change('        return loop.run(prompt, images)',`        const job=zxJob.current
        try{
          const run=!strict&&zxAssist.enabled
            ?await zxAssist.prepare(resumed?.task??displayInstruction,zxOriginal,trackChangesRef.current,zxSkillAccess.bound)
            :undefined
          if(zxJob.current!==job||generation!==currentDocGeneration())return
          if(doc!==editor.state.doc||!selection.eq(editor.state.selection))throw Error('正文或选区已变化，请重新发送。')
          if(!zxUnified&&zxPreviousStrict.current)loop.reset()
          zxPreviousStrict.current=strict
          if(strict){
            loop.reset()
            window.zxSelectionOnly=true
          }
          if(zxAssist.used.current||run?.mode==='assessment'||run?.sourcesOnly){
            if(!zxUnified&&!strict)loop.reset()
            window.zxNoHistory=true
          }
          if(job&&run?.mode==='assessment')window.zxAssessment={run:job.run,data:run.assessment}
          if(!selection.empty&&!sourcesOnly){
            const {from,to}=selection
            const runs=intent==='edit'&&selection.$from.sameParent(selection.$to)?doc.slice(from,to).content.content:[]
            const mixed=mixedFonts(runs)
            const protectedRun=mixed&&runs.some(node=>!node.isText||node.marks.some(m=>!FORMAT_MARKS.has(m.type.name)))
            const expand=expandsSelection(request)
            const polish=expand||/润色|压缩|精简|缩短|保持原意|保留原意|(?:再|更|变)(?:短|简洁|精炼)/.test(request)||selectionAction(request)!==request
            const unsafeBlock=expand&&!selection.$from.sameParent(selection.$to)
            editor.storage.aiScopeGuard.only={doc,selection,from,to,read,prefix:follow?.prefix,edit:intent==='edit',expand,polish,
              answer:intent==='answer'||protectedRun||unsafeBlock,mixed,reason:protectedRun?'选区含修订或特殊对象，请选取普通文字。':
                unsafeBlock?'请逐段选择需要展开的原文。':undefined}
          }
          if(run)editor.storage.aiScopeGuard.writing=run
          return loop.run(prompt+(run?.context??''),images)
        }catch(err){
          if(zxJob.current!==job)return
          const text='未发送。'+(err instanceof Error&&/^(?:正文|请指定|附件正文合计|附件内容过长|材料过长|请关闭修订|请核对模板|请先|附件已变化)/.test(err.message)?err.message:'请检查附件、选区和模板设置。')
          patchLastAssistant({text,streaming:false})
          if(zxUnified)zxEnd(text,true)
          setBusy(false)
          return
        }`)
    change('      {zxUnified&&zxControls()}',`      {zxUnified&&zxControls()}
      {zxAssist.view}
      {zxProof.view}`)
    change('    if (!preset) return',`    if (!preset) return
    if(preset.proof){
      if(zxOnly&&preset.proof.selection.empty)zxScopeMessage('请先选中要校对的文字。')
      else void zxProof.proof(preset.proof)
      return
    }`)
    change("              {t(docEmpty ? 'aiEmptyDraftTitle' : 'aiEmptyTitle')}",
      "              {hasScopeSelection?'处理选中文字':zxMinutesStart?'根据材料起草纪要':docEmpty?(zxCards.length?'根据材料起草':'起草新文稿'):t('aiEmptyTitle')}")
    change("              {t(docEmpty ? 'aiEmptyDraftBody1' : 'aiEmptyBody1')}",
      "              {hasScopeSelection?'提问不改正文，改写只限选区。':zxMinutesStart?'点＋添加上会报告和会议记录，再说要填写或核对的内容。':docEmpty?"+
      "(zxCards.length?'选择用途，再补充写给谁、重点写什么。':'选一项补充要求，或点＋添加材料。'):<>"+
      "{t('aiEmptyBody1')}")
    change("{t(docEmpty ? 'aiEmptyDraftBody2' : 'aiEmptyBody2')}", "{t('aiEmptyBody2')}</>}")
    change('{(docEmpty ? DRAFT_STARTER_PROMPTS : EDIT_STARTER_PROMPTS).map((p) => (',
      '{starters(hasScopeSelection,zxMinutesStart,docEmpty,zxCards.length>0,EDIT_STARTER_PROMPTS.map(p=>t(p))).map(({label,prompt}) => (')
    change('                  key={p}\n                  className="ai-starter"', '                  key={label} title={prompt}\n                  className="ai-starter"')
    change('                    setInput(t(p))',`                    setInput(applyStarter(input,prompt,zxStarter.current))
                    zxStarter.current=prompt`)
    change('                  {t(p)}','                  {label}')
    change("data-tip={t('aiScopeSelectionTip')}",'data-tip="只修改选中文字，点击预览原文"')
    change("{t('aiScopeSelection', { words: countWords(selectionText) })}",'只改选区 · {Array.from(selectionText).length} 字')
    change('onClick={clearScopeSelection}', 'disabled={busy} onClick={clearScopeSelection}')
    change('                    {scopePreviewOpen && (',`                    <select className="zx-read-scope" aria-label="本次参考范围" value={zxReadScope}
                      disabled={busy||zxProof.checking} onChange={e=>{zxSetRead(e.target.value);zxScopeMessage('')}}>
                      <option value="nearby">参考上下文</option>
                      <option value="document">参考全文</option>
                      <option value="selected">仅读选区</option>
                    </select>
                    {zxOnly&&<div className="zx-read-note">本次发送不使用附件、技能或历史对话</div>}
                    {scopePreviewOpen && (`)
    change('          onQueue={enqueueDraft}',"          onQueue={()=>zxScopeMessage('请等当前任务完成后再发送，输入内容已保留。')}")
    change('queuePlaceholder={AI_QUEUE_LABELS[lang].queuePlaceholder}', 'queuePlaceholder="正在处理，可以先写下一条要求"')
    change('  if (!open) {',`  const zxAssist=useWordAssist({editor,filePath,only:zxOnly,busy:busy||zxProof.checking,manual:attachedSkills,minutes,
    workspace:zxSpace?.workspace??'',session:zxId,tracking:trackChanges,
    commit:(from,to,value,zxTurn)=>zxAdoptText(editor,from,to,value,
      {author:'智询',zxTurn},closeHistory),
    draft:zxDraft,expandPanel:onExpand,enabled:zxUnified&&new URL(location.href).searchParams.get('zxEvidence')==='1'})
  const zxMinutesStart=zxAssist.enabled&&minutes.active&&minutes.enabled&&!zxOnly
  const zxCards=[...attachments,...zxAssist.cards]
  if (!open) {`)
    change('  const pickAttachments = async () => mergeAttachments(await window.desktop.pickAttachments())',`  const pickAttachments = async () => {
    if(zxOnly||busy||zxProof.active.current){zxScopeMessage(zxOnly?'仅读选区时不使用附件。':'请等当前任务完成后再添加。');return}
    const result=await window.desktop.pickAttachments()
    if(!result)return
    const accepted=result.accepted.filter(a=>!a.zxTicket)
    mergeAttachments({...result,accepted})
    if(zxAssist.enabled)await zxAssist.add(result.accepted.filter(a=>a.zxTicket))
  }`)
    change('  const onPasteFiles = async (files: File[]) => {',`  const onPasteFiles = async (files: File[]) => {
    if(zxAssist.enabled){
      const word=files.filter(f=>/\\.(docx|txt)$/i.test(f.name))
      await zxAssist.add(word)
      files=files.filter(f=>!word.includes(f))
    }`)
    change('  const removeAttachment = (path: string) =>','  const removeAttachment = (path: string) => zxAssist.remove(path)||')
    change('hasScopeSelection || attachments.length','hasScopeSelection || zxCards.length')
    change('                {attachments.length > 0 && (','                {zxCards.length > 0 && (')
    change('                    {attachments.map((a) =>','                    {zxCards.map((a) =>')
    for(const kind of ['thumb','card']){
      const span='className="ai-attachment-'+kind+'"'
      change(span+' data-tip={a.path}>',span+' data-tip={a.name}>{zxAssist.previewButton(a,attachmentPreviews[a.path])}')
    }
    const echo='<SentAttachments atts={entry.attachments} previews={attachmentPreviews} />'
    if(code.split(echo).length!==3)throw Error('Word attachment echo changed')
    code=code.replaceAll(echo,echo.replace(' />',' previewButton={zxAssist.previewButton} />'))
    change('{formatAttachmentSize(a.sizeBytes)}','{a.sizeBytes?formatAttachmentSize(a.sizeBytes):"写作附件"}')
    change('    if (hideRail) return null','    if (hideRail) return zxAssist.view')
    change('      <button\n        className="ai-rail"','      <>{zxAssist.view}<button\n        className="ai-rail"')
    change('        <GensparkMark size={22} />\n      </button>', '        <GensparkMark size={22} />\n      </button></>')
    return "import {closeHistory} from '@tiptap/pm/history'\nimport {zxAdoptText} from './protocol'\n"+
      "import {attachmentsOnly,requiresSelection,safeReply,checkedReply,interruptedWrite,selectionAction} from "+entry.replace('word-proof.tsx','word-draft.ts')+"\nimport {useWordAssist} from "+entry.replace('word-proof.tsx','word-assist.tsx')+"\n"+
      'import {FORMAT_MARKS} from "../editor/caret-marks"\nimport {followItem} from '+entry.replace('word-proof.tsx','word-structure.ts')+'\nimport {selectionIntent,selectionReadScope,resumeEdit,mixedFonts,editReceipt,expandsSelection} from '+entry.replace('word-proof.tsx','word-selection.ts')+'\n'+
      'import {useWordProof,proofSkill,clearSelectionRun} from '+entry+'\n'+code
  }
  return code
}
