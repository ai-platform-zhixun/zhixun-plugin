import {fileURLToPath} from 'node:url'
const modulePath=JSON.stringify(fileURLToPath(new URL('../src/catalog.ts',import.meta.url)).replaceAll('\\','/'))
export function withCatalog(file,source,replace){
  const change=(a,b)=>{source=replace(source,a,b)}
  if(file.endsWith('/apps/shell/src/web/web-dialogs.ts')){
    // Reuse the existing per-tab channel. A disconnected tab resolves as cancelled.
    change('function webDispatchTab():','export function webDispatchTab():')
  }
  if(file.endsWith('/apps/docs/src/main/docs-main.ts')){
    const open='  return showOpenDialogWithMemory(dialog, dialogParent(event), options)'
    change(open,`  const parent = dialogParent(event)
  if (process.platform !== 'win32' || process.env.ZX_DESKTOP_PICKER !== '1' || parent?.isVisible())
    return showOpenDialogWithMemory(dialog, parent, options)
  // The web-only shell is hidden. Give the native modal a foreground owner
  // without exposing the engine shell or pinning the desktop above other apps.
  const owner = new BrowserWindow({
    width: 1, height: 1, frame: false, show: false, opacity: 0,
    skipTaskbar: true, focusable: true, alwaysOnTop: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  // Drop the temporary topmost flag once the system has created its dialog.
  const release = setTimeout(() => {
    if (!owner.isDestroyed()) owner.setAlwaysOnTop(false)
  }, 2500)
  try {
    owner.show()
    owner.moveTop()
    owner.focus()
    await new Promise<void>(resolve => setImmediate(resolve))
    return await showOpenDialogWithMemory(dialog, owner, options)
  } finally {
    clearTimeout(release)
    if (!owner.isDestroyed()) owner.destroy()
  }`)
    const startAsk=source.indexOf('  const options = {',source.indexOf('async function maybeRecoverDocBytes('))
    const endAsk=source.indexOf('  if (r.response === 0)',startAsk)
    if(startAsk<0||endAsk<0)throw Error('Missing Word recovery dialog hook')
    change(source.slice(startAsk,endAsk),`  // No native parent exists in a web-only engine. Ask the initiating host.
  const tab = webDispatchTab()
  if (!tab) return null
  const snapshot = statSync(asPath)
  const disk = statSync(filePath)
  const r = await serveWebDialog(tab, {
    kind:'message', title:'zx-word-recovery', message:basename(filePath),
    detail:diskNewer?'newer':'',
  })
  if (r.canceled || !('response' in r) || (r.response !== 0 && r.response !== 1)) return null
  const current = statSync(asPath)
  const live = statSync(filePath)
  if (current.mtimeMs!==snapshot.mtimeMs || current.size!==snapshot.size ||
      disk.mtimeMs!==live.mtimeMs || disk.size!==live.size) return null
`)
    change('): Promise<MaybeRecoveredDocBytes> {','): Promise<MaybeRecoveredDocBytes | null> {')
    change('  const recovery = await maybeRecoverDocBytes(filePath, plainBytes)',
      '  const recovery = await maybeRecoverDocBytes(filePath, plainBytes)\n  if (!recovery) return null')
    source="import {webDispatchTab,serveWebDialog} from '../../../shell/src/web/web-dialogs'\n"+source
    source='import {chooseFile as zxPick,resolveFile as zxResolve,noteRecent as zxNote} from '+modulePath+'\n'+source
    const start='function pushRecent(filePath: string): void {'
    change(start,start+"\n  zxNote(app.getPath('userData'),filePath)")
    const hook="  ipcMain.handle('docs:recent', () => readJson<string[]>(RECENT_PATH(), []))"
    change(hook,hook+`
  ipcMain.handle('docs:zx-discard-recovery',(event,path:string)=>{
    if(typeof path==='string'&&canDocWrite(event.sender.id,path))clearRecoveryCopy(path)
  })
  ipcMain.handle('docs:zx-resolve',(_,key:string)=>zxResolve(app.getPath('userData'),'docs',key))
  ipcMain.handle('docs:zx-pick',async event=>{
    const picked=await openDialog(event,{
      title:'打开本地文件', properties:['openFile'],
      filters:[{name:'办公文档',extensions:['docx','xlsx','pptx']}]
    })
    return picked.canceled||!picked.filePaths.length?null:zxPick(picked.filePaths[0],app.getPath('userData'))
  })`)
  }
  if(file.endsWith('/apps/slides/src/main/slides-main.ts')){
    const recovery=JSON.stringify(fileURLToPath(new URL('../src/slides-recovery.ts',import.meta.url)).replaceAll('\\','/'))
    source="import {webDispatchTab,serveWebDialog} from '../../../shell/src/web/web-dialogs'\n"+
      "import {chooseSlideDraft} from "+recovery+"\n"+source
    change('): Promise<OpenResult> {\n  // Same file already open','): Promise<OpenResult|null> {\n  // Same file already open')
    change('): Promise<{ bytes: Uint8Array; recovered: boolean }> {','): Promise<{ bytes: Uint8Array; recovered: boolean }|null> {')
    const start=source.indexOf('  const parent = dialogParent()',source.indexOf('async function maybeRecoverBytes('))
    const end=source.indexOf('\n}',start)
    if(start<0||!source.slice(start,end).includes("tm('autosaveDiscard')"))throw Error('Missing slide recovery hook')
    change(source.slice(start,end),`  const tab = webDispatchTab()
  if (!tab) return null
  return chooseSlideDraft(path,asPath,original,diskNewer,question=>serveWebDialog(tab,question))`)
    change('  const { bytes, recovered } = await maybeRecoverBytes(\n    path,\n    raw.length === 0 ? await createBlankPptx() : new Uint8Array(raw),\n  )',
      `  const choice = await maybeRecoverBytes(path,raw)
  if (!choice) return null
  const {recovered} = choice
  const bytes = choice.bytes.length ? choice.bytes : await createBlankPptx()`)
    change('    defaultFont: deckDefaultFont(opened),\n  }\n}\n\n/** Directory where AI-generated',
      '    defaultFont: deckDefaultFont(opened), recovered,\n  }\n}\n\n/** Directory where AI-generated')
    source='import {resolveFile as zxResolve,noteRecent as zxNote} from '+modulePath+'\n'+source
    const write="    await writeFile(RECENT_PATH(), JSON.stringify(next), 'utf8')"
    change(write,write+"\n    zxNote(app.getPath('userData'),path)")
    const hook="  ipcMain.handle('slides:recent', () => readRecent())"
    change(hook,hook+"\n  ipcMain.handle('slides:zx-resolve',(_,key:string)=>zxResolve(app.getPath('userData'),'slides',key))")
  }
  if(file.endsWith('/apps/sheets/src/main/sheets-main.ts')){
    source='import {resolveFile as zxResolve,noteRecent as zxNote} from '+modulePath+'\n'+source
  }
  return source
}
