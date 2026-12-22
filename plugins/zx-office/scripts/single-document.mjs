// The web editor is embedded in a single, persistent Word frame. The shell's
// tab manager and its standalone window commands do not exist in this host.
export function singleDocument(file,source,replace) {
  const change=(from,to='')=>{source=replace(source,from,to)}
  function omit(start,following) {
    const begin=source.indexOf(start)
    const end=source.indexOf(following,begin+start.length)
    if(begin<0||end<0)throw Error('Missing single-document hook in '+file+': '+start)
    change(source.slice(begin,end))
  }
  if(file.endsWith('/apps/docs/src/renderer/components/Ribbon.tsx')){
    change("import type { MergeDataSource } from '../../shared/ipc'\n")
    change("import type { MailMergeRequest, MailMergeResponse } from '../mail-merge/output'\n")
    change('  MailingsTab,\n')
    omit('  /** Mailings: the data source','  viewMode: ViewMode')
    change("'references', 'mailings', 'review'","'references', 'review'")
    change("        'mailings',\n")
    change("  mailings: 'ribbonTabMailings',\n")
    change('  mergeSource,\n  onPickMergeDataSource,\n  onMergeMailings,\n')
    change('  filePath,\n')
    change('            filePath={filePath}\n')
    omit("        ) : tab === 'mailings' ? (","        ) : tab === 'review' ? (")
  }
  if(file.endsWith('/apps/docs/src/renderer/components/ribbon-tabs.tsx')){
    change("export { MailingsTab } from './ribbon-mailings-tab'\n")
    change("import type { DocsTabInfo } from '../../shared/ipc'\n")
    change('  useDismissablePopover,\n')
    change('  IconNewWindow,\n')
    change('  IconSwitchWindows,\n')
    omit('  /** current document path, so New Window','  zoom: number')
    change('  filePath,\n')
    omit('  const [winMenuOpen, setWinMenuOpen]', '  return (\n    <>')
    omit('          <button\n            className="rb-big"\n            data-tip={t(\'ribbonNewTabTip\')}', '          <button\n            className={`rb-big ${splitView')
    omit('          <div className="rb-split-wrap" ref={winMenuRef}>','        </div>\n        <div className="ribbon-group-label">{t(\'ribbonGroupWindow\')}')
  }
  if(file.endsWith('/apps/docs/src/renderer/App.tsx')){
    change('  MergeDataSource,\n')
    omit('import {\n  buildMailMergeFiles,','import { ZoteroDocumentController }')
    omit('  // ---- Mailings: the data source','  /**\n   * The reader asked the model')
    change('    onPickMergeDataSource: () => void pickMergeDataSource(),\n    onMergeMailings: mergeMailings,\n')
    change('        mergeSource={mergeSource}\n')
    change('\n        filePath={doc?.filePath ?? null}\n','\n')
  }
  if(file.endsWith('/apps/docs/src/renderer/editor/margin-annotations.ts')){
    // The ruler and the padded page wrapper share the same zoomed parent.
    // Use half the actual combined column width, including comments.
    const hook="  wrap.classList.toggle('has-markup-area', column)"
    change(hook,hook+"\n  wrap.parentElement?.style.setProperty('--zx-ruler-offset', ((leftSide ? 1 : -1) * (revW + commentW) / 2) + 'px')")
  }
  if(file.endsWith('/apps/docs/src/renderer/shortcuts.ts')){
    change("  { id: 'new-window', group: 'file', labelKey: 'appScNewWindow', keys: '⇧⌘N' },\n")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/protocol.ts')){
    const instruction=source.split('\n').find(line=>line.includes('use create_document'))
    if(!instruction)throw Error('Missing create_document instruction')
    change(instruction,"  '- Only the current document is open. For a separate document, ask the user to save and choose New. Do not overwrite this document.',")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/tools.ts')){
    omit("  {\n    name: 'create_document',",'  MIND_MAP_TOOL,')
    omit("    case 'create_document': {",'    default:')
    change("    call.name === 'analyze_media' ||\n    call.name === 'create_document'","    call.name === 'analyze_media'")
  }
  if(file.endsWith('/apps/docs/src/main/docs-main.ts')){
    omit('  // Mailings tab: pick a local recipient list',"  ipcMain.handle('files:pick'")
    change("  ipcMain.handle(\n    'docs:create-document',\n    (_event, request: CreateDocumentRequest): Promise<CreateDocumentResult> =>\n      createAiDocument(request),\n  )\n")
  }
  if(file.endsWith('/apps/shell/src/web/bridge.ts')){
    // Leave Sheets and other modules alone.
    const hook="  'win:new': (ctx, args) => {\n    const app = appOfTab(ctx.tab)"
    change(hook,hook+"\n    if (app === 'docs') return undefined")
  }
  return source
}

export function singleDocumentPreload(source,replace){
  for(const name of ['openNewTab','listDocsTabs','focusDocsTab','createDocument','pickMergeDataSource','writeMergeOutput']){
    const line=source.split('\n').find(s=>s.startsWith('    '+name+': '))
    if(!line||!line.includes('ipcRenderer.invoke('))throw Error('Missing preload hook: '+name)
    source=replace(source,line+'\n','')
  }
  return source
}
