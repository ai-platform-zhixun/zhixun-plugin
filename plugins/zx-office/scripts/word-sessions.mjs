import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const waitEntry=JSON.stringify(resolve(import.meta.dirname,'../src/generation-wait.tsx').replaceAll('\\','/'))
const panel=readFileSync(new URL('../src/word-panel.tsx',import.meta.url),'utf8')

/** Keep the native runner, selection, revision handling and undo. Bind its lifetime to one host turn. */
export function withWordSessions(source,replace){
  const change=(from,to)=>{source=replace(source,from,to)}
  const after=(needle,body)=>change(needle,needle+'\n'+body)
  const persistence='  // ── Chat-history persistence'
  change(persistence,panel+'\n'+persistence)
  change('    const tempChatId = ', '    if(zxUnified)return\n    const tempChatId = ')
  change('    if (!api || !ids || !filePath) return','    if (zxUnified || !api || !ids || !filePath) return')
  change('    if (!ids || !api) return','    if (zxUnified || !ids || !api) return')
  change("    if (!instruction || !loop || loop.busy || pendingSendRef.current) return",`    if (!instruction || !loop || loop.busy || pendingSendRef.current) return
    if(zxUnified&&(zxLoadingList||!zxBound.current)){
      zxReport(zxLoadingList&&location.protocol==='https:'
        ?'会话还在连接，本次没有发送。连接后请再次发送。'
        :'请先选择本文会话或新对话。')
      return
    }`)
  after('    const pending = { aborted: false }','    const zxOriginal=editorRef.current.state')
  after('        await Promise.all([waitForFullContent(), refreshKbFiles()])',`        if(zxUnified&&pendingSendRef.current===pending&&!pending.aborted){
          try{
            await zxBegin(displayInstruction,pending,generation,zxOriginal.doc,zxOriginal.selection,zxMessageFiles)
            if(zxJob.current&&zxMessageFiles.length)await zxAssist.accepted(zxMessageFiles)
          }
          catch(e){
            if(pendingSendRef.current!==pending)return
            pendingSendRef.current=null
            setBusy(false)
            setChat(prev=>prev.slice(0,-2))
            setInput(displayInstruction)
            zxError(e)
            return
          }
        }`)
  change('        return loop.run(await withSkillBodies(instruction, sentSkills), images)',`        const prompt=await withSkillBodies(instruction,sentSkills)
        if(zxUnified&&(!zxJob.current||generation!==currentDocGeneration())){
          zxEnd('',true)
          setBusy(false)
          return
        }
        return loop.run(prompt, images)`)
  after("          if (!cancelled) window.dispatchEvent(new Event('ai-docs-run-done'))",`          if(zxUnified){
            const complete=!!lastMutation.current&&editorRef.current.storage.aiScopeGuard.writing?.paragraph&&!cancelled
            const receipt=!complete&&lastMutation.current&&!editorRef.current.storage.aiScopeGuard.only?.edit?'已应用，未保存。':''
            const failed=!complete&&runToolsRef.current.some(tool=>tool.isError)?'部分操作未完成，请核对文档。':''
            zxEnd([finalText,failed,receipt].filter(Boolean).join('\\n\\n'),cancelled&&!notice.current&&!receipt)
          }`)
  change('        onText: (text) => patchLastAssistant({ text }),',
    '        onText: (text) => { if(safeReply(text)!==text||editorRef.current.storage.aiScopeGuard.only?.edit||editorRef.current.storage.aiScopeGuard.writing?.references)return; patchLastAssistant({ text }); if(zxUnified)zxStream(text) },')
  after('        onError: (error) => {',`          const outcome=editorRef.current.storage.aiScopeGuard.writing?.turn?.end('failed')||
            interruptedWrite(lastMutation.current,editorRef.current.state.doc,runSnapshotRef.current)
          if(zxUnified)zxEnd(outcome||writingFailure(error))
          if(outcome){
            patchLastAssistant(last=>({text:outcome,streaming:false,tools:last.tools?.filter(t=>!t.running),snapshot:runSnapshotRef.current??undefined}))
            setBusy(false)
            return
          }`)
  change('import { IconNewChat, IconSidebarCollapse }','import { IconClock, IconNewChat, IconSidebarCollapse }')
  change('          {(chat.length > 0 || historicChat.length > 0) && (',`          {zxUnified&&zxHistoryButton()}
          {(zxUnified || chat.length > 0 || historicChat.length > 0) && (`)
  change('              onClick={newChat}',`              disabled={zxUnified&&(busy||zxLoadingList)}
              onClick={zxUnified?()=>void zxLoad(''):newChat}`)
  change('      <div ref={logRef} className="ai-chat"', '      {zxUnified&&zxControls()}\n      <div ref={logRef} className="ai-chat"')
  change(`<AiTypingIndicator
                    label={entry.tools?.length ? t('aiWorking') : t('aiThinking')}
                  />`, '<GenerationWait/>')
  return 'import {GenerationWait} from '+waitEntry+'\n'+source
}
