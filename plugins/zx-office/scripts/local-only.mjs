import {readFileSync} from 'node:fs'
const provider=readFileSync(new URL('../src/provider.ts',import.meta.url),'utf8')

// All edits target the pinned upstream revision, never the reference tree.
function cut(code,start,end,insert=''){
  const first=code.indexOf(start),last=code.indexOf(end,first+start.length)
  if(first<0||last<0)throw Error('Missing offline hook '+start+' to '+end)
  return code.slice(0,first)+insert+code.slice(last)
}
export function localPreload(code,app){
  code=String.raw`window.addEventListener('click', zxLocalAnchor, true)
window.addEventListener('auxclick', zxLocalAnchor, true)
function zxLocalAnchor(event) {
  const a = event.target.closest?.('a[href]')
  if (a && !a.getAttribute('href').startsWith('#')) event.preventDefault()
}
`+code
  if(app==='slides'){
    code=cut(code,'    aiGskStatus:','    onAiStream:')
    return code.replace(/^    (setAiSettings|openAiModelSettings|fontDownload|saveStyleSidecar):.*\n/gm,'')
  }
  if(app==='docs'){
    code=cut(code,'    zoteroCommand:','    openDocx:')
    code=cut(code,'    aiGskStatus:','    pickAttachments:')
    return code.replace(/^    (openAiModelSettings|setAiSettings):.*\n/gm,'')
  }
  code=cut(code,'    async aiGskStatus(','    onAiStream(')
  code=cut(code,'    async openExternal(','    onMenuAction(')
  return code.replace(/^    \w+: "(ai:(gsk-|web-search|image-search|fetch-image)|shell:open-external|sheets:ai-generate-image).*\n/gm,'')
}

export function localOnly(file,code,replace){
  const remove=(a,b,c='')=>{code=cut(code,a,b,c)}
  const change=(a,b='')=>{code=replace(code,a,b)}
  if(file.endsWith('/apps/docs/src/main/docs-main.ts')){
    remove('const activeAiStreams =','// ── project-store IPC',provider+'\n')
    change('  registerZoteroIpc()\n')
    change('  teardownZoteroIpc(contents)\n')
    change('  setRescueFetch((url, init) => net.fetch(url, init))\n')
    change('    return saveImageFromUrl(dialogParent(event), src, {',
      "    if(!src.startsWith('data:image/')&&!src.startsWith('genoffice-docx-media:'))return {ok:false}\n    return saveImageFromUrl(dialogParent(event), src, {")
  }
  if(file.endsWith('/apps/sheets/src/main/sheets-main.ts')){
    remove('async function applyMainProcessProxy():','export function startSheetsStandalone()')
    change('  void applyMainProcessProxy()\n')
    remove('  // Registered here (not in registerSheetsAiIpc','  ipcMain.on(IPC_CHANNELS.recoveryPromptReply')
    code=code.replace(/  ipcMain\.handle\(IPC_CHANNELS\.openExternal,[^]*?\n  \}\)\n/,'')
    remove('export function registerSheetsAiIpc(): void {','// ── project-store IPC','export function registerSheetsAiIpc(): void {}\n')
  }
  // These modules share the same shell bundle even though the workbench has
  // no routes for them. Drop their media registrations so auth code is not linked.
  if(/\/apps\/(markdown|html|pdf)\/src\/main\/\w+-main\.ts$/.test(file)){
    const call=code.indexOf('generateImageTool(')
    const start=code.lastIndexOf('  ipcMain.handle(',call)
    const end=code.indexOf('\n  )',call)
    if(call<0||start<0||end<call)throw Error('Media hook changed: '+file)
    change(code.slice(start,end+4))
    if(file.endsWith('html-main.ts'))change('    registerHtmlAiSearchIpc()\n')
  }
  if(file.endsWith('/apps/shell/src/main/index.ts')){
    // The engine lives beside the plugin, even inside the desktop ASAR. Never migrate
    // another application's user directory or look under the shell's resources/modules.
    remove('if (!app.isPackaged) {\n  if (process.env.GENOFFICE_USER_DATA)', '/**\n * `--headless-export',
      "if (!process.env.GENOFFICE_USER_DATA) throw Error('Missing Office profile')\napp.setPath('userData',process.env.GENOFFICE_USER_DATA)\n")
    const cli=code.slice(code.indexOf('let cliRunner:'),code.indexOf('const MARKDOWN_OUT ='))
    if(!cli.includes('function bundledCliRunner'))throw Error('Missing shell CLI boundary')
    remove('if (app.isPackaged) {\n  const oldDir', 'configureDocsRuntime({', `
const APPS_ROOT = join(__dirname, '../../..')
const DOCS_OUT = join(APPS_ROOT, 'docs', 'out')
const SHEETS_OUT = join(APPS_ROOT, 'sheets', 'out')
const SLIDES_OUT = join(APPS_ROOT, 'slides', 'out')
const PDF_OUT = join(APPS_ROOT, 'pdf', 'out')
const MARKDOWN_OUT = join(APPS_ROOT, 'markdown', 'out')
const HTML_OUT = join(APPS_ROOT, 'html', 'out')
${cli}
const SIDECAR_BIN = join(APPS_ROOT, 'sheets', 'native', 'xlsx-engine', 'target', 'release', 'xlsx-sidecar.exe')
  .replace(/app[.]asar([\\\\/])/, 'app.asar.unpacked$1')
`)
    change('registerAiNamingIpc(() => currentLang())\n')
    remove('  // signed-in means GenOffice','  ipcMain.handle(HOME_CHANNELS.getAppVersion')
    remove('  ipcMain.handle(HOME_CHANNELS.openGenTeam','  // returning true also counts')
    remove('  const cloudProjectsStorePath =','\n}\n\nfunction stringPaths')
    // Do not swallow the two lifecycle declarations between the proxy helper
    // and revealShellWindow: lockData and shutdown read them after startup.
    remove('let proxyBootstrap:','function revealShellWindow',`let pendingLaunchPaths = collectLaunchPaths(process.argv)
let controlServer: ControlServer | null = null

`)
    remove('  stopAuthWatch = watchGskApiKey','  // a registry left')
    change('  proxyBootstrap = installMainProcessProxy()\n')
    change('  initAnalytics()\n')
    change('  setTimeout(() => installCliLinkBestEffort(APP_SETTINGS_PATH()), 3000)\n')
    change("  if (process.env.ELECTRON_RENDERER_URL) {\n    void win.loadURL(process.env.ELECTRON_RENDERER_URL)",
      "  if(webOnly) return\n  if (process.env.ELECTRON_RENDERER_URL) {\n    void win.loadURL(process.env.ELECTRON_RENDERER_URL)")
    change("ipcMain.handle('ai:open-model-settings', () => openHomeSettings('aiModel'))\n")
  }
  if(file.endsWith('/apps/shell/src/web/static.ts')){
    change("roots[name] = app.isPackaged\n      ? join(process.resourcesPath, 'modules', name, 'renderer')\n      : join(app.getAppPath(), '..', name, 'out', 'renderer')",
      "roots[name] = join(__dirname, '../../..', name, 'out', 'renderer')")
    change("options.roots[appName] ?? join(app.getAppPath(), '..', appName, 'out', 'renderer')",
      "options.roots[appName] ?? join(__dirname, '../../..', appName, 'out', 'renderer')")
    change("return app.isPackaged\n    ? join(process.resourcesPath, 'web-preloads')\n    : join(__dirname, '..', '..', 'web-preloads')",
      "return join(__dirname, '..', '..', 'web-preloads')")
  }
  if(file.endsWith('/apps/sheets/src/main/sheets-main.ts')){
    const start=code.indexOf("  if (app.isPackaged) return join(process.resourcesPath, 'native', 'win-clipboard-helper.exe')")
    const end=code.indexOf('\n}',start)
    if(start<0||end<0)throw Error('Missing clipboard helper hook')
    change(code.slice(start,end),`  return join(__dirname, '../../../sheets/native/win-clipboard-helper/target/release/win-clipboard-helper.exe')
      .replace(/app[.]asar([\\\\/])/, 'app.asar.unpacked$1')`)
  }
  if(file.endsWith('/apps/shell/src/web/bridge.ts')){
    change('      const override = invokeOverrides[channel]',`      if (channel.startsWith('slides:') && appOfTab(ctx.tab)!=='slides')throw Error('仅供演示文稿使用')
      if (/^(?:home:|mcp:|zotero:|slides:font-download|pdf:|shell:open-external|web-share:start)/i.test(channel) ||
          /^ai:/.test(channel) && !['ai:get-settings','ai:stream','ai:stream-cancel','ai:chat','ai:save-style-template','ai:list-style-templates','ai:load-style-template'].includes(channel))
        throw Error('此功能未开放')
      if (channel==='ai:stream'||channel==='ai:chat')args[0]={...args[0],zxEditor:appOfTab(ctx.tab)}
      const override = invokeOverrides[channel]`)
  }
  if(file.endsWith('/apps/slides/src/main/ai-ipc.ts')){
    const start=code.indexOf('export function registerAiIpc(): void {')
    if(start<0)throw Error('Slides registration changed')
    const local=code.indexOf('  const STYLE_TEMPLATES_DIR =',start)
    if(local<0)throw Error('Missing local templates')
    code=code.slice(0,start)+
      'export function registerAiIpc(): void {}\nexport function registerSlidesOnlyAiIpc(): void {\n'+code.slice(local)
  }
  if(file.endsWith('/apps/slides/src/main/slides-main.ts')){
    remove('async function applyMainProcessProxy():','export function startSlidesStandalone()')
    change('  void applyMainProcessProxy()\n')
    remove("  ipcMain.handle('slides:font-download',","  ipcMain.handle('slides:font-install-local',")
    change("  ipcMain.handle('slides:font-catalog', () => listFontCatalog())",
      "  ipcMain.handle('slides:font-catalog', async () => (await listFontCatalog()).filter(f=>f.installed))")
  }
  if(file.includes('/apps/slides/src/renderer/') && file.endsWith('.tsx')){
    code=code.replace(/window\.open\((target\.url|url), '_blank', 'noreferrer'\)/g,'return')
    if(file.endsWith('/App.tsx')){
      remove('              <button\n                className="fmb-download"', '              <button\n                className="fmb-dismiss"')
    }
    if(file.endsWith('/ai/AiPanel.tsx')){
      remove('  const gskLoggedInRef =','  const imagesRef')
      remove('          // Signed-out failures get','          void finishHistoryBatch().finally')
      remove('  const logRunFailure =','  // Resolved when the user submits')
      change("          if (cancelled && streamedTextRef.current) logRunFailure('stopped')\n")
      change("          logRunFailure('error', error)\n")
      code=code.replaceAll('gskLoggedInRef.current','false')
        .replace(/^ +\{entry\.loginRequired && \(\n[^]*?^ +\)\}\n/m,'')
    }
  }
  if(file.endsWith('/apps/sheets/src/renderer/op-executor.ts')){
    remove('      const fetched = await window.desktopApi.fetchImage(op.path)','    } else {',
      "      throw new Error('请使用本地图片文件。')\n")
  }
  if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    change('const compareWithFile = useCallback(() => compareWithFileImpl(reviewCtxRef.current), [])',
      'const compareWithFile = useCallback(() => { const current=reviewCtxRef.current; return compareWithFileImpl(current,()=>current.doc===reviewCtxRef.current.doc) }, [])')
    remove('  useEffect(\n    () =>\n      window.desktop.onZoteroRequest','  /** Pasted list items')
    remove('        // bitmap-less web image copy','        // text/plain-only Markdown',
      "        if (!imageFile && imageOnlyHtml) { setStatus('已阻止下载网络图片，请复制图片本身或插入本地文件。'); return true }\n")
    change("      if (target?.kind === 'external') window.open(target.url)\n      else if", "      if")
    code=code.replaceAll('setShowLinkModal(true)','setStatus("请使用插入菜单中的书签或交叉引用。")')
    change('      {showLinkModal && <LinkInsertModal editor={editor} onClose={() => setShowLinkModal(false)} />}\n')
  }
  if(file.endsWith('/apps/docs/src/renderer/i18n/ribbon/zh.ts')){
    change("ribbonCompareTip: '比较:选择另一个文档,按段落对比差异'", "ribbonCompareTip: '选择另一份 DOCX，逐段比较正文。不会修改任一文档。'")
  }
  if(file.endsWith('/apps/docs/src/renderer/review-actions.ts')){
    change('compareWithFile(ctx: ReviewContext)', 'compareWithFile(ctx: ReviewContext, isCurrent:()=>boolean)')
    remove('  const other = await window.desktop.openDocx()', '    const entries = compareParagraphs(',String.raw`  const picker=document.createElement('input')
  picker.type='file'
  picker.accept='.docx'
  ctx.setCompareResult(null)
  ctx.setStatus('请选择要与当前正文比较的 DOCX 文件。')
  try {
    const file=await new Promise<File|null>(resolve=>{
      picker.onchange=()=>resolve(picker.files?.item(0)??null)
      picker.oncancel=()=>resolve(null)
      picker.showPicker()
    })
    if(!file){ctx.setStatus('已取消比较。');return}
    if(!/\.docx$/i.test(file.name)||file.size>512*1024*1024)throw Error('请选择不超过 512 MB 的 DOCX 文件。')
    ctx.setStatus('正在比较正文…')
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(bytes[0]===208 && bytes[1]===207)throw Error('请先解密对照文档。')
    const otherParsed=await parseDocx(bytes)
    if(ctx.editor?.isDestroyed || !isCurrent())return
`)
    change('    ctx.setCompareResult({ otherName: other.name, entries })',
      "    ctx.setCompareResult({ otherName:file.name, entries })\n    ctx.setStatus('已完成段落比较，当前文档未修改。')")
  }
  if(file.endsWith('/apps/docs/src/renderer/components/ribbon-references-tab.tsx')){
    const start=code.indexOf('      <div className="ribbon-group">',code.indexOf('  const runZotero'))
    const last=code.indexOf('      <div className="ribbon-group">',code.indexOf("t('zoteroGroup')"))
    if(start<0||last<start)throw Error('Zotero group changed')
    change(code.slice(start,last))
    code=code.replace(/  const \[zoteroBusy,[^]*?\n  \}\n/,'')
  }
  if(file.endsWith('/apps/docs/src/renderer/components/ribbon-insert-tab.tsx')){
    const button=code.indexOf("data-tip={t('ribbonLinkTip')}")
    if(button<0)throw Error('Link button changed')
    change(code.slice(code.lastIndexOf('            <button',button),code.indexOf('            <button',button)))
  }
  if(file.endsWith('/apps/docs/src/renderer/components/ContextMenu.tsx')){
    remove('      {onLinkRun ? (',"      {item(t('appNewComment')",`      {onLinkRun && (linkTarget(linkHref)?.kind==='anchor'||menu.link?.toc) &&
        item(t('appOpenHyperlink'), {onClick:run(()=>onOpenLink?.(linkHref))})}
      {onLinkRun && linkEditable && item(t('appRemoveHyperlink'), {
        onClick:run(()=>linkRange && removeLink(editor,linkRange))
      })}
`)
  }
  if(file.endsWith('/apps/docs/src/renderer/shortcuts.ts'))code=code.replace(/^  \{ id: 'link',.*\n/m,'')
  if(file.endsWith('/apps/docs/src/renderer/ai/tools.ts')){
    remove("  {\n    name: 'web_search',","  {\n    name: 'insert_chart',")
    remove("    case 'web_search':","    case 'insert_picture':")
    remove("    case 'insert_image':","    default:")
    remove("    call.name === 'web_search' ||","  ) {\n    return executeAsyncTool","    call.name === 'insert_picture'\n")
    remove('/** download a direct image URL','export function executeTool(')
    code=code.replaceAll('await window.desktop.fetchImage(url)','null').replaceAll(' or web_search results','')
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/docs-skill.ts')){
    remove('  const mediaToolsOff =','  return {\n    id:',"  const mediaOffNote=()=>''\n  const mediaToolsOff=()=>new Set<string>()\n")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/protocol.ts')){
    code=code.replace(/^  '- (Web search|Illustrations):.*\n/gm,'').replace(/preview = .\(picture, no text — use analyze_media.*$/m,"preview = '(picture)'")
  }
  const docs=file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')
  if(docs||file.endsWith('/apps/sheets/src/renderer/App.tsx')){
    remove('  const gskLoggedInRef =',docs?'  const blocksRef':'  const [aiBusy,')
    remove('          // Signed-out failures get',docs?'          setBusy(false)':'          setAiRunScope(undefined)')
    if(!docs) {
      remove('        createSearchSkill(),','      ]),')
      change("          void window.desktopApi.openExternal(target)","          setMessage('已禁用外部链接。')")
    }
    code=code.replaceAll('gskLoggedInRef.current','false')
  }
  if(docs||file.endsWith('/apps/sheets/src/renderer/ai/AiChatPanel.tsx')){
    code=code.replace(/^ +\{entry\.loginRequired && \(\n[^]*?^ +\)\}\n/m,'')
  }
  return code
}
