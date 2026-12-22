import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = file => resolve(import.meta.dirname,'../src',file).replaceAll('\\','/')
const guard = JSON.stringify(source('write-guard.ts'))
const store = JSON.stringify(source('history-store.ts'))
const protection = JSON.stringify(source('history-protection.ts'))
const main = readFileSync(source('history-main.ts'),'utf8')

/** Connect the local version store and protect the native editor's own save commands. */
export function withHistory(file,code,replace) {
  const change = (from,to) => {code=replace(code,from,to)}
  if (file.endsWith('/apps/docs/src/main/docs-main.ts')) {
    change('    return collectAttachments(result.filePaths)',`    const files=collectAttachments(result.filePaths)
    return process.env.ZX_WORD_EVIDENCE==='1'?zxIssueSources(event.sender.id,files):files`)
    change('export function registerDocsIpc(): void {','export function registerDocsIpc(): void {\n  zxRegisterHistory()')
    change('async function rememberDiskState(wcId: number, filePath: string, hash: string)', 'async function rememberDiskState(wcId: number, filePath: string, hash: string, opening=false)')
    change('await rememberDiskState(wcId, filePath, hash)','await rememberDiskState(wcId, filePath, hash,true)')
    change('    docDiskStates.set(wcId, states)','    docDiskStates.set(wcId, states)\n    await zxTrackFile(filePath,hash,wcId,!opening)')
    // A same-size rewrite can preserve mtime. Check the original digest again after serialization.
    const start=code.indexOf('  let current:',code.indexOf('async function diskChangedExternally('))
    const end=code.indexOf('\n}',start)
    if (start<0 || end<start || !code.slice(start,end).includes('isExternallyModified')) throw Error('Disk guard changed')
    change(code.slice(start,end),`  const previous = docDiskStates.get(wcId)?.get(filePath)
  if (!previous) return true
  try { return previous.hash !== sha256Hex(await readFile(filePath)) }
  catch { return true }`)
    const collision = `return {ok:false,error:'磁盘文件已被修改、移动或删除。当前修改仍在，请另存为新文件。'}`
    const check = `if (await diskChangedExternally(event.sender.id, filePath))`
    const warning = code.slice(code.indexOf(check),code.indexOf('// The tab may have been closed while the external-change'))
    if (!warning.includes('btnOverwrite')) throw Error('Native external change prompt changed')
    change(warning,check+' '+collision+'\n        ')
    change('        await atomicWriteFile(filePath, bytes)\n        // Teardown',`        ${check} ${collision}
        await atomicWriteFile(filePath, bytes)
        // Teardown`)
    change('        await atomicWriteFile(result.filePath, bytes)',`        if (typeof sourcePath==='string' && result.filePath.toLowerCase()===sourcePath.toLowerCase() &&
            await diskChangedExternally(event.sender.id, sourcePath)) ${collision}
        await atomicWriteFile(result.filePath, bytes)`)
    change('        const savedPath = notifyFileSaved(event.sender, result.filePath)',`        const savedPath = notifyFileSaved(event.sender, result.filePath)
        try { zxForkChat(event.sender.id,sourcePath,savedPath) }
        catch { console.warn('Word conversation was not copied to the new file') }`)
    return code+"\nimport ZxMapZip from 'jszip'\nimport {mapFile as zxMapFile} from "+JSON.stringify(source('mind-map-file.ts'))+
      '\nimport { checkFiles as zxCheckFiles, limits as zxLimits } from '+JSON.stringify(source('word-material-limits.ts'))+
      '\nimport { readSourceBytes as zxSourceBytes } from '+JSON.stringify(source('attachment-source.ts'))+
      '\nimport { WordHistory } from '+store+
      '\nimport { historyProtection } from '+protection+
      "\nimport { app as zxApp } from 'electron'\n" +
      "const zxDesktopManifest=zxApp.isPackaged ? zxApp.getAppPath()+'/dsh/package.json' : process.env.ZX_TEST_DESKTOP_MANIFEST\n"+main
  }
  if (file.endsWith('/apps/docs/src/renderer/mcp-bridge.ts'))
    return code+'\nimport { bindWriteCheck } from '+guard+"\nimport { isPhasedContentPending as zxLoading } from './phased-content'\n"
  if (file.endsWith('/apps/docs/src/renderer/ai/docs-skill.ts')) {
    change('executeTool: (call, signal) =>\n      executeTool(', 'executeTool: (call, signal) =>\n      guardDocumentTool(getEditor(),call,signal,()=>executeTool(')
    change('        getNotes?.(),\n      ),','        getNotes?.(),\n      )),')
    return code+'\nimport { guardDocumentTool } from '+guard+'\n'
  }
  if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
    change('      void writeRecoveryCopyImpl(fileCtxRef.current)',`      if (fileCtxRef.current.doc?.filePath) void writeRecoveryCopyImpl(fileCtxRef.current)`)
    // An untitled draft must not silently acquire a path or overwrite an existing file.
    change("    window.addEventListener('ai-docs-run-done', handler)", "    if (autoSave) window.addEventListener('ai-docs-run-done', handler)")
    change('  }, [editor, save])\n\n  // Save runs ahead','  }, [editor, save, autoSave])\n\n  // Save runs ahead')
  }
  if (file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')) {
    change("    if (!api || !ids || !filePath || !ids.chatId.startsWith('unsaved-')) return",`    if (!api || !ids || !filePath) return
    if (!ids.chatId.startsWith('unsaved-')) {
      let stale=false
      void api.resolveChat({filePath}).then(next=>{ if(!stale) chatRefIds.current=next }).catch(()=>{})
      return ()=>{stale=true}
    }`)
  }
  return code
}
