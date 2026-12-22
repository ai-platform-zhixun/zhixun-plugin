import {fileURLToPath} from 'node:url'
import { readFileSync } from 'node:fs'
import { slideGeneration } from './slides-generation.mjs'
import { groupMain,groupPanel } from './group-report.mjs'

const editor = readFileSync(new URL('../src/slides-editor.ts', import.meta.url), 'utf8')
const reviewPrompt = '审校整份演示文稿，逐页检查错别字、语句、数据计算、逻辑和前后表述是否一致。按页码列出原文、问题和建议改法。只依据文稿，需外部资料确认的内容标为待核实，不联网，不修改原文。'

/** Adapt only the pinned Slides renderer. The shell owns AI, document IPC and storage. */
export function withSlides(file, code, replace, brand, ribbonEntry, ribbonStyles) {
  if (file.endsWith('/packages/pptx-engine/src/notes.ts')) {
    // Desktop PowerPoint rejects a theme part shared by slide and notes masters.
    // A sibling theme can keep the same relative media relationships.
    return replace(code, '  if (theme) appendRelationship(archive, path, THEME_REL, `../${theme.slice(4)}`)', `  if (theme) {
      let i = 1
      while (archive.entries.has('ppt/theme/theme'+i+'.xml') ||
             archive.entries.has('ppt/theme/_rels/theme'+i+'.xml.rels')) i++
      const name = 'theme'+i+'.xml'
      const sibling = 'ppt/theme/'+name
      archive.entries.set(sibling,Buffer.from(archive.entries.get(theme)!))
      const rels = archive.entries.get('ppt/theme/_rels/'+theme.slice('ppt/theme/'.length)+'.rels')
      if (rels) archive.entries.set('ppt/theme/_rels/'+name+'.rels', Buffer.from(rels))
      addContentTypeOverride(archive,sibling,'application/vnd.openxmlformats-officedocument.theme+xml')
      appendRelationship(archive,path,THEME_REL,'../theme/'+name)
    }`)
  }
  if (!file.includes('/apps/slides/src/')) return code
  const change = (from, to) => { code = replace(code, from, to) }
  if (file.endsWith('/main/slides-main.ts')) {
    // A generated deck stays in memory until an explicit save. Never overwrite
    // the source when the native generator appends, replaces or inserts pages.
    const autoSave = /          const bytes = await savePptx\(opened\)\n          await saveDraftAfterGenerate\(e.sender, existing, bytes, 'append', deckName\)[\s\S]*?          if \(existing\.path\) \{\n            existing.opened = await openPptx\(bytes\)\n            existing.metaDirty = false\n          \}/g
    if (code.match(autoSave)?.length !== 3) throw Error('Unknown generated slide save policy')
    code=code.replace(autoSave,'          existing.metaDirty = true')
    change("        await saveDraftAfterGenerate(e.sender, replaceSession, bytes, 'replace', deckName)",
      "        replaceSession.metaDirty = true")
    change('        carryHistoryForReplacement(old, replaceSession)', `        if (old && sessionDirty(old)) return { error: '请先保存当前修改再重新生成整份演示文稿。' }
        replaceSession.path = old?.path ?? ''
        carryHistoryForReplacement(old, replaceSession)`)
    change('      session.path = r.filePath', `      if(session.path && session.path !== r.filePath) {
        try {
          const store = getSlidesProjectStore()
          const from = store.resolveChatForFile(session.path)
          const to = store.resolveChatForFile(r.filePath)
          if (!store.loadChat(to.projectId,to.chatId,1).length)
            for (const msg of store.loadChat(from.projectId,from.chatId,200))
              store.appendChatMessage(to.projectId,to.chatId,msg)
        } catch { console.warn('PPT history not copied') }
      }
      session.path = r.filePath`)
    const fetchStart=code.indexOf('          fetchImage: async (url) => {')
    const fetchEnd=code.indexOf('          imageDims: (bytes) => {',fetchStart)
    if(fetchStart<0||fetchEnd<fetchStart)throw Error('Unknown Slides image loader')
    change(code.slice(fetchStart,fetchEnd),'          fetchImage: async () => null,\n')
    // A marker can be retried, so retain its bytes briefly without writing temporary decks.
    change('const issuedGeneratedPages = new Set<string>()',
      'const issuedGeneratedPages = new Map<string,Uint8Array>()')
    const start=code.indexOf("        const dir = join(app.getPath('temp'), 'genoffice-local-pages')")
    const end=code.indexOf('        issuedGeneratedPages.add(path)',start)
    if(start<0 || end<start)throw Error('Unknown Slides generation cache')
    change(code.slice(start,end)+'        issuedGeneratedPages.add(path)',`        const path = randomUUID()
        let size=bytes.byteLength
        for (const data of issuedGeneratedPages.values()) size+=data.byteLength
        if (size>128*1024*1024) throw Error('生成缓存已满，请稍后重试。')
        issuedGeneratedPages.set(path,bytes)
        setTimeout(()=>issuedGeneratedPages.delete(path),600000).unref()`)
    change('        return { bytes: new Uint8Array(await readFile(path)) }',
      '        return { bytes: issuedGeneratedPages.get(path)!.slice() }')
    return groupMain(code,replace)
  }
  if (!file.includes('/renderer/')) return code
  if (file.endsWith('/App.tsx') || file.endsWith('/components/RibbonHomeTab.tsx')) {
    code=code.replaceAll('Genspark AI','智询')
    const imageTip = code.indexOf("data-tip={t('aiImageBtn')}")
    const start = code.lastIndexOf('<button',imageTip)
    const end = code.indexOf('</button>',imageTip)
    if(start<0 || end<0 || !code.slice(start,end).includes("t('aiImagePrompt')"))
      throw Error('Unknown Slides image action')
    change(code.slice(start,end+'</button>'.length),'')
  }
  if (file.endsWith('/i18n/ai/zh.ts')) {
    change("aiBeautifyPrompt: '美化这一页幻灯片:优化排版、配色和字体层级,使页面更专业美观'",
      "aiBeautifyPrompt: '请直接美化当前页。先读取本页元素，根据位置、尺寸和样式调整对齐、留白、配色和字号层级。保留原文及所有数字，不纠错，不改其他页，不生成新页。'")
    change("aiFactCheckBtn: 'AI 事实核查'", "aiFactCheckBtn: 'AI 内容审校'")
    change("aiFactCheckPrompt: '核查这份幻灯片的内容:检查数据、日期、名称和论断是否属实,指出并纠正错误'",
      'aiFactCheckPrompt: '+JSON.stringify(reviewPrompt))
  }
  if (file.endsWith('/App.tsx')) {
    change('      setDirty(false)\n      setInkTool', '      setDirty(!!result.recovered)\n      setInkTool')
    change('slides: RenderSlide[]; defaultFont?: string } | null)', 'slides: RenderSlide[]; defaultFont?: string; recovered?:boolean } | null)')
    change('(quiet = false): Promise<boolean> => fileActions.save(() => ctxRef.current, quiet)',
      '(quiet = false): Promise<boolean> => !quiet && !ctxRef.current.path ? fileActions.saveAsWithName(()=>ctxRef.current,null) : fileActions.save(() => ctxRef.current, quiet)')
    change('      setAiPanelKey((k) => k + 1)', '      setAiPreset(null)\n      setAiPanelKey((k) => k + 1)')
    change("aiPanelInitiallyOpen('ai-slides-show-ai')", 'true')
    change(`    const r = await window.slidesApi.openPptx(FIT_WIDTH)
    applyOpen(r)
  }, [applyOpen])`, `    try { await zxAction.current('open') }
    catch (error) { showToast(error instanceof Error ? error.message : '打开失败', 'error') }
  }, [])`)
    change('  // Files are pushed open by the main process', editor + '\n  // Files are pushed open by the main process')
    change('                onBeforeRun={flushNotes}', '                onBeforeRun={flushNotes}\n                zxRunning={zxRunning}')
  }
  if (file.endsWith('/file-actions.ts')) {
    change('export async function saveAsWithName(getCtx: () => ActionCtx, name: string | null): Promise<void> {',
      'export async function saveAsWithName(getCtx: () => ActionCtx, name: string | null): Promise<boolean> {')
    change('  await runSerialized(async () => {', '  return runSerialized(async () => {')
    change('  })\n}\n\n/** Export base name:', '    return r.ok\n  })\n}\n\n/** Export base name:')
  }
  if (file.endsWith('/ai/slide-qc.ts')) {
    // The desktop model bridge rejects images even for vision-capable providers.
    change('  return endpointSupportsVision(settings)', '  return false')
    change('    executeTool: full.executeTool,',`    executeTool: (call,signal) => QC_TOOL_ALLOWLIST.has(call.name)
      ? full.executeTool(call,signal)
      : Promise.resolve({output:'Only read_slide and execute_slide_script are available during review.',isError:true,mutated:false}),`)
  }
  if (file.endsWith('/ai/slides-skill.ts')) {
    change('export interface DeckAccess {','export interface DeckAccess {\n  zxReviewOnly?: () => boolean')
    change('      const hidden = hiddenMediaTools(access)', `      if(access.zxReviewOnly?.()) return TOOLS.filter(t=>t.name==='read_slide')
      const hidden = hiddenMediaTools(access)`)
    change('const styleTemplateName = String(call.input.style_template', 'const styleTemplateName = access.zxBrief?.()?.template || String(call.input.style_template')
    change("const context = String(call.input.context ?? '').trim() || undefined", "const context = access.zxBrief?.()?.context || String(call.input.context ?? '').trim() || undefined")
    change('    executeTool: (call, signal) => executeTool(access, call, state, signal),',`    executeTool: (call, signal) => access.zxReviewOnly?.() && call.name!=='read_slide'
      ? Promise.resolve({output:'内容审校仅可读取幻灯片。',isError:true,mutated:false})
      : hiddenMediaTools(access).has(call.name)
      ? Promise.resolve({output:'Media search and external downloads are unavailable.',isError:true,mutated:false})
      : executeTool(access, call, state, signal),`)
    change('  const hidden = new Set<string>()', "  const hidden = new Set(['web_search','image_search','generate_image','insert_web_image','replace_image','analyze_media'])")
    change('return systemPrompt + mediaToolsOffNote(hiddenMediaTools(access)) + redact',
      String.raw`return systemPrompt + '\n\nLocal editor: do not search, download or generate images. Use native text and shapes. Leave image_queries empty. A new deck can be created directly from a complete user brief. Do not overwrite a deck when the user requests additional slides: use insert_mode append.' + redact`)
  }
  if(file.endsWith('/ai/files-skill.ts')){
    change('  onTextRead?: (path: string) => void,',
      '  onTextRead?: (path: string) => void,\n  readLocal?: typeof window.desktop.readAttachment,')
    change('await window.desktop.readAttachment(att.path, offset, READ_CHUNK_CHARS)',
      'await (readLocal ?? window.desktop.readAttachment)(att.path, offset, READ_CHUNK_CHARS)')
  }
  if (file.endsWith('/ai/AiPanel.tsx')) {
    const module=fileURLToPath(new URL('../src/use-slide-materials.tsx',import.meta.url)).replaceAll('\\','/')
    code='import {useSlideMaterials} from '+JSON.stringify(module)+'\n'+code
    const sent='  const sentAttachmentsRef = useRef<AttachmentMeta[]>([])'
    change(sent,sent+'\n  const localFiles=useSlideMaterials(batch=>mergeAttachments(batch),sentAttachmentsRef,setAttachNotice)')
    change('  const availableAttachments = (): AttachmentMeta[] => {',
      '  const availableAttachments = (): AttachmentMeta[] => {\n    if(localFiles.browser)return sentAttachmentsRef.current.slice()')
    change('createFilesSkill(availableAttachments, (path) => readAttachmentPathsRef.current.add(path))',
      'createFilesSkill(availableAttachments, (path) => readAttachmentPathsRef.current.add(path),localFiles.browser?localFiles.read:undefined)')
    change('    sentAttachmentsRef.current = []',`    sentAttachmentsRef.current = []
    if(localFiles.browser){
      localFiles.session.clear()
      attachmentsRef.current=[]
      lastAttachmentsRef.current=[]
    }`)
    change('  const pickAttachments = async () => mergeAttachments(await window.desktop.pickAttachments())',
      '  const pickAttachments = async () => localFiles.browser?localFiles.pick():mergeAttachments(await window.desktop.pickAttachments())')
    change('    const paths = Array.from(e.dataTransfer.files)',
      '    if(localFiles.browser)return localFiles.add(Array.from(e.dataTransfer.files))\n    const paths = Array.from(e.dataTransfer.files)')
    change('  const onPasteFiles = async (files: File[]) => {',
      '  const onPasteFiles = async (files: File[]) => {\n    if(localFiles.browser)return localFiles.add(files)')
    change('  const removeAttachment = (path: string) =>\n    setAttachments((prev) => prev.filter((a) => a.path !== path))',
      `  const removeAttachment = (path: string) => {
    if(localFiles.browser){
      localFiles.session.remove(path)
      attachmentsRef.current=attachmentsRef.current.filter(a=>a.path!==path)
    }
    setAttachments((prev) => prev.filter((a) => a.path !== path))
  }`)
    change('className="ai-attachment-card" data-tip={a.path}',
      'className="ai-attachment-card" data-tip={localFiles.browser?a.name:a.path}')
    change('          {attachNotice &&',`          {localFiles.input}
          {localFiles.active&&attachments.some(a=>a.ext==='pptx')&&
            <div className="ai-attach-notice" role="status">发送后，模型可读取演示文稿正文和备注。</div>}
          {attachNotice &&`)
    change('  const chatRefIds = useRef<{ projectId: string; chatId: string } | null>(null)',
      '  const chatRefIds = useRef<{ projectId: string; chatId: string } | null>(null)\n  zxRunning.chat=()=>chatRefIds.current')
    change('    const access: DeckAccess = {',`    const access: DeckAccess = {
      zxReviewOnly:()=>instructionRef.current===${JSON.stringify(reviewPrompt)},`)
    const start=code.indexOf('      searchImages: async (query: string, maxResults: number) => {')
    const end=code.indexOf('      saveStyleTemplate: async (name, data) => {', start)
    if(start<0||end<start)throw Error('Unknown Slides image or sidecar hooks')
    change(code.slice(start,end),'')
    if (code.split('if (res.path) onPathChangeRef.current?.(res.path)').length!==3)throw Error('Unknown Slides draft notification')
    code=code.replaceAll('if (res.path) onPathChangeRef.current?.(res.path)','')
    change("    if (!api || !ids || !currentFilePath || !ids.chatId.startsWith('unsaved-')) return",`    if (!api || !ids || !currentFilePath) return
    if(!ids.chatId.startsWith('unsaved-')){
      let stale=false
      void api.resolveChat({filePath:currentFilePath}).then(next=>{ if(!stale) chatRefIds.current=next }).catch(()=>{})
      return ()=>{stale=true}
    }`)
    change('  onBeforeRun?: () => Promise<void> | void', '  zxRunning: { current: () => boolean }\n  onBeforeRun?: () => Promise<void> | void')
    change('  onBeforeRun,', '  zxRunning,\n  onBeforeRun,')
    change('  const loopRef = useRef<AgentLoop | null>(null)', `  const loopRef = useRef<AgentLoop | null>(null)
  zxRunning.current = () => busy || runStartingRef.current || qcRunningRef.current || !!loopRef.current?.busy`)
    change('  openModelSettings: () => window.slidesApi.openAiModelSettings().catch(() => {}),', '')
    change('const tempChatId = `unsaved-${Date.now()}`', "const tempChatId = 'unsaved-slides-' + crypto.randomUUID()")
  }
  if (file.endsWith('/components/icons.tsx')) {
    const start=code.indexOf('export function GensparkMark(')
    const end=code.indexOf('\n}',start)
    if(start<0||end<start)throw Error('Unknown Slides assistant mark')
    change(code.slice(start,end+2), `export function GensparkMark({size=30}:{size?:number}){
      return <img src="${brand}" width={size} height={size} alt="" draggable={false}/>
    }`)
  }
  if(file.includes('/i18n/ribbon/')){
    code=code.replace(/^  ribbon(?:AiCreditNote|AiRewriteConfirm|SetUpShow|NotSupported):.*(?:\n    .*)*\n/gm,'')
    if(file.endsWith('/zh.ts')){
      change("ribbonSpellCheck: '拼写检查'", "ribbonSpellCheck: '检查并修正'")
      change("ribbonTranslate: '翻译'", "ribbonTranslate: '翻译本页'")
    }
  }
  if (file.endsWith('/components/Ribbon.tsx')) {
    // The local assistant has no consumer billing flow. Keep the existing
    // action scopes in the buttons and tips, without persisting blanket consent.
    const omit=(from,to)=>{
      const start=code.indexOf(from)
      const end=code.indexOf(to,start+from.length)
      if(start<0||end<0)throw Error('Unexpected presentation ribbon at '+from)
      change(code.slice(start,end),'')
    }
    change('  hostOwnsAi,\n','')
    change('  IconSetupShow,\n','')
    omit('/** One-time "AI rewrites','const TRANSITIONS:')
    omit('function DisabledBig(', '/** per-tab priority')
    omit('  // One-time acknowledgement before whole-document','  // Format buttons use onMouseDown')
    change(`              <DisabledBig icon={<IconSetupShow size={BIG} />} label={t('ribbonSetUpShow')} />\n`,'')
    for(const key of ['ribbonSpellCheckTip','ribbonTranslateTip']){
      change("data-tip={`${t('"+key+"')}${aiCreditNote(t)}`}","data-tip={t('"+key+"')}")
    }
    change("if (confirmAiRewrite()) onAiPreset(t('ribbonSpellCheckPrompt'))","onAiPreset(t('ribbonSpellCheckPrompt'))")
    change(`                          if (confirmAiRewrite()) {
                            onAiPreset(t('ribbonTranslatePrompt', { lang: t(lang) }))
                          }`, "                          onAiPreset(t('ribbonTranslatePrompt', { lang: t(lang) }))")
    const body = '      <div className="ribbon-body" data-ribbon-body="" ref={bodyRef}>'
    change(body, '      <RibbonEdgeScroll />\n'+body)
    code='import { RibbonEdgeScroll } from '+ribbonEntry+'\n'+code
  }
  if (file.endsWith('/styles.css')) code += '\n'+ribbonStyles+'\n.ribbon-edge{--toolbar-ink:var(--text-primary);--toolbar-field-border:var(--border-strong);--ribbon-edge-bg:var(--surface)}'
  if(file.includes('/i18n/ai/')) code=code.replace("aiPanelTitle: 'Genspark'", "aiPanelTitle: '智询'")
    .replace("aiGskLoginBtn: '登录 Genspark'", "aiGskLoginBtn: '智询'")
    .replace(/aiCreditsExhausted: '[^']*'/, "aiCreditsExhausted: '模型额度不足，请检查智询的模型配置'")
  const result=slideGeneration(file,code,replace)
  return file.endsWith('/ai/AiPanel.tsx')?groupPanel(result,replace):result
}
