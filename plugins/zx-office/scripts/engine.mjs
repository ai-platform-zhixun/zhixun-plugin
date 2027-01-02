import {rawPrelude,rawLicense} from './raw-stream.mjs'
import {brandPage,brandWordTitle} from './office-brand.mjs'
import {suiteWeb} from './suite-web.mjs'
import {sheetBrowserHooks} from './sheet-browser.mjs'
import {kw, upstream} from './dev-paths.mjs'
import { execFileSync } from 'node:child_process'
import { appendFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { version } from './version.mjs'
import { singleDocument, singleDocumentPreload } from './single-document.mjs'
import { withMindMap } from './mind-map.mjs'
import { withWordSessions } from './word-sessions.mjs'
import {withWordStart} from './word-start.mjs'
import { withHistory } from './history.mjs'
import {withDisk} from './disk.mjs'
import { withProofing } from './proofing.mjs'
import { withWordFont } from './word-font.mjs'
import { protectWriting } from './writing.mjs'
import {withOfficeRun} from './office-run.mjs'
import {formatOps} from '../src/office-intent.ts'
import { withOfficeSkills } from './office-skills.mjs'
import {withCommittee,bytes as minutesMaster,reviewMaster} from './committee.mjs'
import { legacyMarks } from './legacy-marks.mjs'
import { withComposer } from './composer.mjs'
import { withCatalog } from './catalog.mjs'
import { withSlides } from './slides.mjs'
import { withSlideReview } from './slide-review.mjs'
import { withSheets } from './sheets.mjs'
import { withSheetReview } from './sheet-review.mjs'
import { withTurnReview } from './turn-review.mjs'
import { withWordPagination } from './word-pagination.mjs'
import { withWordTableCursors } from './word-table-cursors.mjs'
import { withWordTableGrid } from './word-table-grid.mjs'
import { withWordTableLayout } from './word-table-layout.mjs'
import { withWordPageIsolation } from './word-page-isolation.mjs'
import { withWordLayoutMetrics } from './word-layout-metrics.mjs'
import {withWordFiles} from './word-web-files.mjs'
import {withWordOutput} from './word-output.mjs'
import {withWordContinuation} from './word-continuation.mjs'
import {upstreamModules} from './upstream.mjs'
import {canvasDraft} from './canvas-draft.mjs'
import {parseBuildTarget, resolveBuildLayout} from './build-target.mjs'

const plugin = resolve(import.meta.dirname, '..')
const fontEntry=JSON.stringify(join(plugin,'src/office-fonts.ts').replaceAll('\\','/'))
const buildTarget = parseBuildTarget(process.argv)
const buildLayout = resolveBuildLayout(buildTarget, {pluginRoot: plugin, version})
if (buildTarget === 'linux-x64') throw Error('Linux 构建入口由 T03 实现；T02 只验证独立目标路径')
const runtime = buildLayout.engineRoot
import {sources,verifySources} from './engine-sources.mjs'
verifySources()
const {engine:commit,genoffice:ribbonRevision}=sources
const ui = join(upstream,'packages/ui/src')
const ribbonEntry = JSON.stringify(join(ui,'ribbon-edge-scroll.tsx').replaceAll('\\','/'))
const ribbonStyles = (await readFile(join(ui,'ribbon-edge-scroll.css'),'utf8'))+'\n'+
  await readFile(join(plugin,'src/ribbon-menu.css'),'utf8')
const menuEntry = JSON.stringify(join(plugin,'src/ribbon-menu.tsx').replaceAll('\\','/'))
const bandStyles = await readFile(join(plugin,'src/ribbon.css'),'utf8')
const waitStyles = await readFile(join(plugin,'src/generation-wait.css'),'utf8')
const { build } = await import(pathToFileURL(join(kw,'node_modules/electron-vite/dist/index.js')))
// The editor is on a separate loopback origin. Embed the same local desktop
// resource there so the browser never needs access to the parent scheme.
const brand = 'data:image/png;base64,' + (await readFile(resolve(plugin,'src/assets/brand.png'))).toString('base64')
import {localOnly,localPreload} from './local-only.mjs'
const switchChoice = await readFile(join(plugin,'src/switch-choice.ts'),'utf8')
const chatSelection = await readFile(join(plugin,'src/chat-selection.ts'),'utf8')
const bridge = switchChoice + chatSelection + await readFile(join(plugin,'src/editor.ts'), 'utf8')
function replace(text, original, substitution) {
  assert.equal(text.split(original).length, 2, 'GenOffice hook changed: ' + original)
  return text.replace(original, () => substitution)
}
// Transform only our local preview build. Never edit the reference checkout.
const adapter = {
  ...upstreamModules(upstream,kw),
  name: 'zx-office-preview', enforce: 'pre',
  // All embedded editors share the engine's React.
  config() { return { resolve: { dedupe: ['react','react-dom'],
    alias:{'@zx-build/dsh':join(plugin,'third-party/dsh'),
      'zustand/vanilla':join(plugin,'third-party/zustand/vanilla.mjs'),
      'zustand/middleware':join(plugin,'third-party/zustand/middleware.mjs'),
      'zustand/shallow':join(plugin,'third-party/zustand/shallow.mjs'),
      immer:join(plugin,'third-party/immer/immer.mjs'),'@deepseek-ai/dsh-client-ui-primitives':join(plugin,'src/model-primitives.ts')} } } },
  transform(source, id) {
    const file = id.replaceAll('\\','/')
    const initialSource = source
    const menuHook = file.endsWith('/apps/docs/src/renderer/components/Ribbon.tsx') ? '        {trailingActions}' :
      file.endsWith('/apps/sheets/src/renderer/ExcelShell.tsx') ? '            {statusMessage}\n          </span>' :
      file.endsWith('/apps/slides/src/renderer/components/Ribbon.tsx') ? '        <span className="ribbon-tabs-spacer" />' : ''
    if (menuHook) {
      const start='onDoubleClick={collapse.onTabsDoubleClick}'
      const end=source.indexOf('>',source.indexOf(start)+start.length)
      assert.equal(source.split(start).length,2)
      source=source.slice(0,end+1)+'\n        <ZxBack />'+source.slice(end+1)
      source='import { ZxBack,ZxRibbonMenu } from '+menuEntry+'\n'+
        replace(source,menuHook,menuHook+'\n        <ZxRibbonMenu ribbon={collapse} />')
    }
    source = legacyMarks(file,source,replace)
    source = withOfficeRun(file,source,replace)
    if(file.endsWith('/apps/docs/src/renderer/ai/tools.ts')){
      // The model-facing transcript contains user text. Bind comment edits to
      // native, unresolved anchors instead of parsing that transcript.
      source=replace(source,'  buildCommentsContext,','  buildCommentsContext, commentAnchors,')
      const result='      return {\n        output: buildCommentsContext(editor, comments.list(), true),'
      source=replace(source,result,`      const anchors = commentAnchors(editor)
      const roots = comments.list().filter(c=>!c.parentId && !c.done)
      return {
        zxThreads: roots.map(c=>({id:c.id,block:anchors.get(c.id)?.blockIndex,
          question:/[?？]|能否|是否|为何|如何|为什么|请问/.test(c.text)})),
        output: buildCommentsContext(editor, comments.list(), true),`)
    }
    source = withSlides(file,source,replace,brand,ribbonEntry,ribbonStyles)
    source = withSlideReview(file,source,replace)
    source = canvasDraft(file,source,replace)
    source = withSheets(file,source,replace,brand)
    source = suiteWeb(file,source,replace)
    source = sheetBrowserHooks(file,source,replace)
    if(/\/apps\/(sheets|slides)\/src\/renderer\/App\.tsx$/.test(file))source+='\n'+switchChoice
    source = withSheetReview(file,source,replace)
    source = withCatalog(file,source,replace)
    source = withComposer(file,source,replace)
    if (file.endsWith('/apps/sheets/src/renderer/ExcelShell.tsx')) {
      const hook='      </header>\n\n      {/* AI panel docks on the left'
      return 'import { RibbonEdgeScroll } from '+ribbonEntry+'\n'+replace(source,hook,'        <RibbonEdgeScroll />\n'+hook)
    }
    if (file.endsWith('/apps/sheets/src/renderer/styles.css')) {
      return [source,ribbonStyles,`
        .excel-header .workbook-status{flex:1 1 0;min-width:0;text-align:end}
        .excel-header .ribbon-tabs-spacer{flex:1 1 0;min-width:0}
        .ribbon[data-ribbon-body]{anchor-name:--ribbon-body;padding-bottom:6px}
        .ribbon[data-ribbon-body]::-webkit-scrollbar{display:none}
        .ribbon-edge{--toolbar-ink:var(--text-primary);--toolbar-field-border:var(--border-strong);--ribbon-edge-bg:var(--surface)}
      `].join('\n')
    }
    if (file.endsWith('/packages/ai-search/src/index.ts')) {
      // No implicit remote MCP when the search provider has no API key.
      const offlineMcp = replace(source, "import { parallelMcpSearch } from './parallel-mcp'\n", '')
      return replace(offlineMcp,'data = asRecord(await parallelMcpSearch(query))','return null')
    }
    source = singleDocument(file,source,replace)
    source = withCommittee(file,source,replace)
    source = withWordStart(file,source,replace)
    source = withHistory(file,source,replace)
    source = withDisk(file,source,replace)
    if(!file.endsWith('/AiPanel.tsx'))source=withProofing(file,source,replace)
    source = localOnly(file,source,replace)
    if(!file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx'))source=withOfficeSkills(file,source,replace)
    const protectedSource = protectWriting(file, source, replace)
    if (protectedSource !== undefined) {
      if (!file.endsWith('/AiPanel.tsx')) return protectedSource
      source = protectedSource
    }
    source = withTurnReview(file, source, replace)
    source = withWordPagination(file, source, replace)
    source = withWordTableCursors(file, source, replace)
    source = withWordTableGrid(file, source, replace)
    source = withWordTableLayout(file, source, replace)
    source = withWordPageIsolation(file, source, replace)
    source = withWordLayoutMetrics(file, source, replace)
    source = withWordFiles(file,source,replace)
    source = withWordOutput(file,source,replace)
    source = withWordContinuation(file,source,replace)
    if(file.endsWith('/apps/docs/src/renderer/ai/ops.ts')){
      // Match Ribbon.setFont for mixed CJK and Latin text. Ordinary model ops
      // still patch only their own script slot.
      const patch='  const matched = matchTarget(tr.doc, targetOf(op), sel)\n  const boolKeys = present(op, Object.keys(BOOL_MARK_TYPES))\n  const markPatch = buildTextMarkPatch(op)'
      source=replace(source,patch,patch+'\n  if (ctx.zxRibbonFont && markPatch.eastAsiaFont) markPatch.fontAscii = markPatch.eastAsiaFont')
      const commit='  if (tr.steps.length > 0) {\n    // intent record'
      return replace(source,commit,`  // A formatting-only batch must not change the text of any block.
  if (planned.every(([op]) => ${JSON.stringify([...formatOps])}.includes(op.op))) {
    const before=editor.state.doc
    if (tr.doc.childCount!==before.childCount || tr.doc.content.content.some((node,i)=>node.textContent!==before.child(i).textContent))
      return failure('排版操作会改变文字，整批未执行。')
  }
`+commit)
    }
    if (file.endsWith('/apps/docs/src/renderer/components/ribbon-tabs.tsx'))return source.replaceAll('GenOffice Docs','智询文档')
    if (file.endsWith('/apps/docs/src/renderer/i18n/app/zh.ts'))return source.replaceAll('Genspark 账号','智询账号').replaceAll('登录 Genspark','登录智询')
    if (file.endsWith('/apps/docs/src/renderer/ai/revision-author.ts')) {
      return replace(source, 'return override ?? authorName()', "return override ?? '智询'")
    }
    if (/\/apps\/docs\/src\/renderer\/i18n\/ai\/[^/]+\.ts$/.test(file)&&!file.endsWith('/zh.ts'))return source.replace(/(aiPanelTitle:\s*)['"]Genspark['"]/, "$1'智询'")
    if (file.endsWith('/apps/docs/src/renderer/i18n/ai/zh.ts')) {
      return source.replace("aiPanelTitle: 'Genspark'", "aiPanelTitle: '智询'")
        .replace("aiWorkedSteps: '已完成 · {n} 个步骤'", "aiWorkedSteps: '操作记录 · {n} 个步骤'")
        .replace("aiGskLoginBtn: '登录 Genspark'", "aiGskLoginBtn: '智询'")
        .replace(/aiCreditsExhausted: '[^']*'/, "aiCreditsExhausted: '模型额度不足，请检查智询的模型配置'")
    }
    if (file.endsWith('/apps/docs/src/renderer/components/icons.tsx')) {
      const at=source.indexOf('export function GensparkMark(')
      const end=source.indexOf('\n}',at)
      assert.ok(at>=0&&end>at)
      return source.slice(0,at) + `export function GensparkMark({size=30}:{size?:number}){
        return <img src="${brand}" width={size} height={size} style={{display:'block',objectFit:'contain'}} alt="" aria-hidden="true" draggable={false}/>
      }` + source.slice(end+2)
    }
    if (file.endsWith('/apps/docs/src/renderer/text-layout/font-rules/css-chains.ts')) {
      const marker='  const byFace = standInFontFamily(font) ?? substituteFontFamily(font)'
      return 'import {officeFallback} from '+fontEntry+'\n'+replace(source,marker,`
  const fallback=typeof document!=='undefined'&&officeFallback(declared,document.getElementById('zx-office-fonts')?.dataset.faces??'')
  if(fallback&&!isFontAvailable(declared))return cssChain(font,...fallback,CJK_SERIF)+',serif'
`+marker)
    }
    // Word uses separate predicates for rFonts selection and East Asian layout.
    if (file.endsWith('/apps/docs/src/renderer/font-list.ts') || file.endsWith('/apps/docs/src/renderer/text-layout/face-info.ts')) {
      const predicate=file.endsWith('/font-list.ts')?'EAST_ASIAN_FONT_RE.test':'CJK_FAMILY_RE.test'
      return 'import {isOfficeCjkFont} from '+fontEntry+'\n'+replace(source,'return '+predicate,'return isOfficeCjkFont(name) || '+predicate)
    }
    if (file.endsWith('/apps/docs/src/renderer/components/Ribbon.tsx')) {
      const cutout = "      {pictureDialog === 'cutout' && imageDataUrl && ("
      const ribbon = replace(source,cutout,'      <RibbonEdgeScroll />\n'+cutout)
      return 'import { RibbonEdgeScroll } from '+ribbonEntry+'\n'+ribbon.replaceAll('Genspark AI','智询')
    }
    if (file.endsWith('/apps/docs/src/renderer/styles.css')) {
      return [source,ribbonStyles,bandStyles,waitStyles].join('\n')
    }
    if (file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')) {
      source=withOfficeSkills(file,withWordSessions(withMindMap(source,replace),replace),replace)
      source=withProofing(file,source,replace)
      source=withWordFont(source,replace)
      const pick='    const result=await window.desktop.pickAttachments()'
      source=replace(source,pick,`    if(zxAssist.browser){
      if(zxAssist.enabled)zxAssist.pickLocal()
      else zxScopeMessage('当前环境未启用写作附件。')
      return
    }
`+pick)
      const paste='  const onPasteFiles = async (files: File[]) => {'
      source=replace(source,paste,paste+`
    if(zxAssist.browser){
      if(zxAssist.enabled)await zxAssist.add(files)
      else zxScopeMessage('当前环境未启用写作附件。')
      return
    }`)
      const busy = 'const [busy, setBusy] = useState(false)'
      return replace(source,busy,busy+`\n  useEffect(()=>{document.documentElement.toggleAttribute('data-zx-writing',busy);return ()=>document.documentElement.removeAttribute('data-zx-writing')},[busy])`)
    }
    if (file.endsWith('/apps/docs/src/renderer/components/ContextMenu.tsx')) {
      // Measure before the first paint, including when the selection spans several lines.
      const measure='  useEffect(() => {\n    const el = ref.current\n    if (!el) return\n    const rect = el.getBoundingClientRect()\n    let left = menu.x'
      const positioned=replace(source,measure,measure.replace('useEffect','useLayoutEffect'))
      return replace(positioned, '    setPos({ left, top })\n  }, [menu])', `    if (hasSelection && !menu.balloon && editor.state.selection instanceof TextSelection &&
        menu.pos != null && menu.pos >= from && menu.pos <= to) {
      const selection = window.getSelection()
      const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null
      const area = range && editor.view.dom.contains(range.commonAncestorContainer)
        ? range.getBoundingClientRect() : editor.view.coordsAtPos(menu.pos)
      // Keep the original viewport clamp when the selection fills the whole page.
      if (area.bottom + 6 + rect.height <= window.innerHeight - 8) top = area.bottom + 6
      else if (area.top - 6 - rect.height >= 8) top = area.top - 6 - rect.height
      else if (area.right + 6 + rect.width <= window.innerWidth - 8) left = area.right + 6
      else if (area.left - 6 - rect.width >= 8) left = area.left - 6 - rect.width
    }
    setPos({ left, top })
  }, [menu, editor, hasSelection, from, to])`)
    }
    if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
      source=brandWordTitle(source)
      // The embedded frame has no native GenOffice menu interceptor. Only
      // consume requests that passed the editor's own target and access checks.
      source=replace(source,`      // no preventDefault: Blink must still request a context menu so the main
      // process receives the misspelling data it relays to this menu
      const seq = ++ctxSeq.current`, `      e.preventDefault()
      const seq = ++ctxSeq.current`)
      source=replace(source,'      window.desktop.claimContextMenu?.(seq)\n','')
      // Hidden iframes start at 0 or the browser default 300 × 150. Measuring
      // them would anchor the first real zoom far below the beginning of page 1.
      const measured=replace(source,"if (!scroller) return null\n    return ((scroller.clientWidth - 48)",
        "if (!scroller || scroller.clientWidth < 200 || window.innerHeight <= 150) return null\n    return ((scroller.clientWidth - 48)")
      const anchored=replace(measured,"const vy = anchor ? anchor.vy : container.clientHeight / 2",
        "const vy = anchor ? anchor.vy : scrollPosRef.current.top === 0 ? 0 : container.clientHeight / 2")
      // Document switches reuse the scroller. Reset on the document identity
      // change, never on focus, edits, save, or a round trip to the home tab.
      const scroll = 'const scrollPosRef = useRef({ left: 0, top: 0 })'
      const top=replace(anchored,scroll,scroll+`
        useLayoutEffect(()=>{
          const element=scrollContainerRef.current
          if(!element)return
          scrollPosRef.current={left:0,top:0}
          element.scrollTo(0,0)
          const frame=requestAnimationFrame(()=>{element.scrollTo(0,0);scrollPosRef.current={left:0,top:0}})
          return ()=>cancelAnimationFrame(frame)
        },[aiPanelKey])
      `)
      const withReset=replace(top,'    setAiPanelKey,','    setAiPanelKey: (next) => { setAiPresetRaw(null); setAiPanelKey(next) },')
      return replace(withReset, 'return installMcpBridge({', `return installZxOffice({ create: () => newFile(), open: async (path,confirm) => {
          if(!confirm)return openRecent(path)
          const candidate=await (path?window.desktop.openDocxPath(path):window.desktop.openDocx())
          if(!candidate)return false
          if(replacesDocument(candidate)&&!await confirm(candidate.path))return false
          const outcome=await loadFile(candidate)
          if(outcome!=='ok'&&outcome!=='password')throw Error('未能打开文档，当前稿件已保留。')
          return true
        },
        fromMaster: async id=>await window.desktop.confirmDocumentReplace() && !!await newFileImpl(fileCtxRef.current,id),`) +
        '\nimport { installZxOffice } from "./mcp-bridge"\n'
    }
    if (file.endsWith('/apps/docs/src/renderer/mcp-bridge.ts')) return source + '\n' + bridge
    if (/\/apps\/(docs|sheets|slides)\/src\/renderer\/system-fonts\.ts$/.test(file)) {
      const code=replace(source,'queryFamilies().then((families) => {',
        `queryFamilies().then((available) => {
    const families=editorFonts(available,document.getElementById('zx-office-fonts')?.dataset.faces??'')`)
      // A denied local-font query can be retried on a later user gesture.
      return 'import {editorFonts} from '+fontEntry+'\n'+(file.includes('/apps/docs/')?
        replace(code,'    if (families) {','    if (available) {'):code)
    }
    if (file.endsWith('/apps/shell/src/web/static.ts')) {
      source='import {fontAsset,fontStyle} from '+fontEntry+'\n'+source
      source=replace(source,'body = injectIntoHtml(body as string, injectionFor(app), reqHost)',
        'body = injectIntoHtml(body as string, fontStyle(file=>!!process.env.DSH_OFFICE_FONT_DIR&&existsSync(join(process.env.DSH_OFFICE_FONT_DIR,file))) + injectionFor(app), reqHost)')
      const pathname='  const pathname = decodeURIComponent(url.pathname)'
      source=replace(source,pathname,pathname+`
  const font=fontAsset(pathname)
  if (font && process.env.DSH_OFFICE_FONT_DIR) {
    serveFile(res,join(process.env.DSH_OFFICE_FONT_DIR,font),'fonts','',req.headers['if-none-match'])
    return true
  }`)
      // DSH uses a secure custom scheme. Scope the local session to its top-level site.
      return replace(source, 'HttpOnly; SameSite=Strict', 'HttpOnly; SameSite=None; Secure; Partitioned')
    }
    if (file.endsWith('/apps/shell/src/web/index.ts')) {
      // The editor and user are on the same Windows desktop. Keep native pickers.
      let code = replace(source, '  installWebDialogPatch()', '  // zx-office: native desktop dialogs')
      code = replace(code, 'served || serveWebApi(req, res, { token, runner: apiRunner, port: config.port })', 'served')
      return replace(code, '  const server = createServer((req, res) => {',
        '  const server = createServer((req, res) => {\n' +
        '    res.setHeader("Referrer-Policy", "no-referrer")\n' +
        '    res.setHeader("Content-Security-Policy", "frame-ancestors " + process.env.ZX_PARENT_ORIGIN + "; default-src \'self\' blob: data:; script-src \'self\' \'unsafe-inline\' \'unsafe-eval\' blob:; style-src \'self\' \'unsafe-inline\'; connect-src \'self\' ws://127.0.0.1:" + config.port + " blob: data:; object-src \'none\'; form-action \'none\'; base-uri \'none\'")\n')
    }
    if (file.endsWith('/apps/shell/src/main/index.ts')) {
      return replace(source, 'enabled: saved.mcpEnabled === true,',
        'enabled: process.env.ZX_ALLOW_MCP === "1" && saved.mcpEnabled === true,') +
        '\nconst ownerPid = Number(process.env.ZX_OWNER_PID)\n' +
        'if (ownerPid > 0) setInterval(() => { try { process.kill(ownerPid, 0) } catch { app.exit(0) } }, 2500).unref()\n'
    }
    if (source !== initialSource) return source
  }
}
async function buildEditor(app,root,outDir){
  await build({root,plugins:[adapter],logLevel:'error',
    build:{outDir,emptyOutDir:true,...(app==='shell'?{externalizeDeps:false}:{})}})
  const entry=join(outDir,'renderer','index.html')
  await writeFile(entry,brandPage(app,await readFile(entry,'utf8')))
}
if (process.argv.includes('--preview-page')) {
  const app = process.argv[2]
  const { refreshPage } = await import('./preview-docs.mjs')
  await refreshPage(runtime, app, async stage => {
    const root = join(kw,'apps',app)
    process.chdir(root)
    await buildEditor(app,root,join(stage,'out'))
  })
} else await buildRuntime()

async function buildRuntime() {
await mkdir(runtime, { recursive: true })
for (const app of ['docs','sheets','slides','shell']) {
  // The Slides panel and shell both bundle the report compositor. They must agree on geometry.
  const includeSlidesHost=process.argv[2]==='slides'&&app==='shell'&&!process.argv.includes('--assets-only')
  if (process.argv[2] && process.argv[2] !== app && !includeSlidesHost) continue
  const root = join(kw,'apps',app)
  const destination = join(runtime,app)
  process.chdir(root)
  if(!process.argv.includes('--assets-only'))await buildEditor(app,root,join(destination,'out'))
  await cp(join(root,'package.json'),join(destination,'package.json'))
  if (app === 'shell') {
    const manifest=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
    manifest.main='out/main/local-only.cjs'
    await writeFile(join(destination,'package.json'),JSON.stringify(manifest))
    await cp(join(plugin,'src/local-only.cjs'),join(destination,manifest.main))
    execFileSync(process.execPath,[join(kw,'tools/build-web-preloads.mjs')],{cwd:root,stdio:'inherit'})
    await mkdir(join(destination,'web-preloads'),{recursive:true})
    for (const file of ['client.js','preload-docs.js','preload-sheets.js','preload-slides.js']) {
      const input=join(root,'web-preloads',file)
      const output=join(destination,'web-preloads',file)
      if(file==='client.js'){
        let code=replace(await readFile(input,'utf8'),'.get("host")','.get("zxHost")').replace('window.open(frame.url, "_blank");','return;')
        const hook='        if (req) showDialogOverlay(req);'
        code=replace(code,hook,`        if (req?.options?.title === 'zx-word-recovery' || req?.options?.title === 'zx-slides-recovery') {
          const host = new URLSearchParams(location.search).get('zxHost');
          const answer = response => answerDialog(req.id, {kind:'message',response});
          if (!host || parent===window) {answer(2);return;}
          const channel = new MessageChannel();
          const timer = setTimeout(()=>finish(2), 240000);
          function finish(choice) {
            clearTimeout(timer);
            channel.port1.close();
            dialogResolver = null;
            if (choice===2) window.dispatchEvent(new Event('zx-recovery-cancel'));
            answer(choice);
          }
          dialogResolver = ()=>finish(2);
          channel.port1.onmessage = e=>finish(e.data===0||e.data===1?e.data:2);
          parent.postMessage({type:'zx-office:recover',name:req.options.message,newer:req.options.detail==='newer'},host,[channel.port2]);
          return;
        }
`+hook)
        await writeFile(output,rawPrelude()+code)
      }
      else if(file==='preload-slides.js')await writeFile(output,replace(localPreload(await readFile(input,'utf8'),'slides'),
        '    openPptxPath:', '    localPageDraft: op => ipcRenderer.invoke("slides:local-page-draft",op),\n    zxResolve: key => ipcRenderer.invoke("slides:zx-resolve",key),\n    openPptxPath:'))
      else if(file==='preload-sheets.js'){
        let code=replace(await readFile(input,'utf8'),'    async selectWorkbook() {',`    zxList: () => ipcRenderer.invoke("zx-sheets:list"),
    zxAttachment: (op, id) => ipcRenderer.invoke("zx-sheets:attachment", op, id),
    async selectWorkbook(choice) {`)
        code=replace(code,'ipcRenderer.invoke(IPC_CHANNELS.selectWorkbook);','ipcRenderer.invoke(IPC_CHANNELS.selectWorkbook, choice);')
        // The pinned preload omits fields from the WorkbookFile schema. Without
        // unsavedNew, recovery treats a new workbook as a converted import.
        const recovery='      ...restoredFromRecovery === void 0 ? {} : { restoredFromRecovery },'
        code=replace(code,recovery,recovery+`
      ...typeof input.unsavedNew === "boolean" ? { unsavedNew:input.unsavedNew } : {},
      ...typeof input.automaticRecoveryDisabled === "boolean" ? { automaticRecoveryDisabled:input.automaticRecoveryDisabled } : {},
      ...typeof input.passwordProtected === "boolean" ? { passwordProtected:input.passwordProtected } : {},`)
        code=replace(code,'return { path: meta.path, name: meta.name, ext: meta.ext, sizeBytes: meta.sizeBytes };',
          'return { path: meta.path, name: meta.name, ext: meta.ext, sizeBytes: meta.sizeBytes, ...(typeof meta.zxPreviewTicket==="string"?{zxPreviewTicket:meta.zxPreviewTicket}:{}) };')
        await writeFile(output,localPreload(code,'sheets'))
      }
      else {
        const hook='    writeRecoveryCopy: (path, data) => ipcRenderer.invoke("docs:write-recovery", path, data),'
        const code=replace(await readFile(input,'utf8'),'saveDocxNew: (defaultName, data) => ipcRenderer.invoke("docs:save-new", defaultName, data)',
          'saveDocxNew: (defaultName, data, draft) => ipcRenderer.invoke("docs:save-new", defaultName, data, draft)')
        await writeFile(output,replace(localPreload(singleDocumentPreload(code,replace),'docs'),hook,hook+`
    zxDisk: path => ipcRenderer.invoke("docs:zx-disk",path),
    zxPick: () => ipcRenderer.invoke("docs:zx-pick"),
    zxResolve: key => ipcRenderer.invoke("docs:zx-resolve",key),
    zxDiscardRecovery: path => ipcRenderer.invoke("docs:zx-discard-recovery",path),
    zxSaveMap: request => ipcRenderer.invoke("docs:zx-save-map", request),
    zxHistory: request => ipcRenderer.invoke("docs:zx-history", request),`))
      }
    }
  }
  console.log('Built',app)
  if(app==='docs'&&!process.argv.includes('--assets-only')){
    await writeFile(join(destination,'committee-minutes.docx'),minutesMaster)
    await writeFile(join(destination,'open-source-review.docx'),reviewMaster)
  }
}
await writeFile(join(runtime,'baseline.txt'),commit+'\n')
await writeFile(join(runtime,'ribbon-baseline.txt'),ribbonRevision+'\n')
for (const file of ['LICENSE','NOTICE','LICENSE-UNICODE.txt']) await cp(join(kw,file),join(runtime,file))
const sheetLicense=await readFile(new URL('../third-party/sheetjs/LICENSE',import.meta.url),'utf8')
await appendFile(join(runtime,'NOTICE'),'\nSheetJS Community Edition 0.20.3 © SheetJS LLC\nhttps://sheetjs.com/\n'+sheetLicense+'\n'+rawLicense())
for(const name of ['dsh','immer','zustand','knowwork']){
  await appendFile(join(runtime,'NOTICE'),'\n'+name+'\n'+await readFile(join(plugin,'third-party',name,'LICENSE'),'utf8'))
}
execFileSync(process.execPath,['tools/gen-third-party-notices.mjs'],{cwd:kw,stdio:'inherit',env:{...process.env,CARGO_NET_OFFLINE:'true'}})
await appendFile(join(runtime,'NOTICE'),'\n'+await readFile(join(kw,'apps/shell/build/THIRD-PARTY-NOTICES.txt'),'utf8'))
await appendFile(join(runtime,'NOTICE'),'\n'+await readFile(join(plugin,'third-party/NOTICE'),'utf8'))
}
