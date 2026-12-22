import {fileURLToPath} from 'node:url'
const start=JSON.stringify(fileURLToPath(new URL('../src/word-start.ts',import.meta.url)).replaceAll('\\','/'))

export function withWordStart(file,code,replace){
  const change=(from,to)=>{code=replace(code,from,to)}
  if(file.endsWith('/packages/docx-engine/src/blank.ts')){
    change('export interface BlankDocxOptions {','export interface BlankDocxOptions {\n  formatStyles?: (xml:string)=>string')
    change("  zip.file('word/styles.xml', stylesXml(options?.eastAsiaFont))",
      "  const styles=stylesXml(options?.eastAsiaFont)\n  zip.file('word/styles.xml', options?.formatStyles?.(styles)??styles)")
  }
  if(file.endsWith('/apps/docs/src/renderer/file-actions.ts')){
    code='import {writingStyles,newWritingStyles} from '+start+'\n'+code
    change('async function blankDocxBytes(): Promise<Uint8Array> {\n  return buildBlankDocx({',
      `async function blankDocxBytes(ordinary=false): Promise<Uint8Array> {
  const fonts=ordinary?await loadSystemFontFamilies():null
  return buildBlankDocx({
    formatStyles:fonts?xml=>writingStyles(xml,fonts):undefined,`)
    change('c=>c.charCodeAt(0)) : await blankDocxBytes()', 'c=>c.charCodeAt(0)) : await blankDocxBytes(true)')
    change('    resetEditorHistory(ctx.editor)\n    let firstField', '    resetEditorHistory(ctx.editor)\n    if(!template)newWritingStyles.add(parsed.styles)\n    let firstField')
    change("    if (node.type !== 'docHeading') continue", "    if (node.type !== 'docHeading' && node.attrs?.styleId !== 'Title') continue")
    // Keep the ordinary save serializer and password handling. Only the host picks a draft location.
    change('  explicitTarget?: ExplicitSaveTarget,\n): Promise<boolean> {',
      '  explicitTarget?: ExplicitSaveTarget,\n  localDraft = false,\n): Promise<boolean> {')
    change('return saveOnce(settled, saveAs, auto, newDocName, explicitTarget, exportRequest)',
      'return saveOnce(settled, saveAs, auto, newDocName, explicitTarget, exportRequest, localDraft)')
    change('  exportRequest?: SaveAsExportRequest,','  exportRequest?: SaveAsExportRequest,\n  localDraft = false,')
    change('    let savedPath = doc.filePath ?? pathlessDocSavedPath',
      '    let savedPath = doc.filePath ?? pathlessDocSavedPath\n    if(localDraft&&savedPath)return false')
    const saveNew='await window.desktop.saveDocxNew(\n            dialogNameFor(newDocName, autoName, doc.fileName),\n            buffer,'
    change(saveNew,saveNew+'\n            localDraft,')
  }
  if(file.endsWith('/apps/docs/src/main/docs-main.ts')){
    change("ipcMain.handle('docs:save-new', async (event, defaultName: string, data: ArrayBuffer) => {",
      "ipcMain.handle('docs:save-new', async (event, defaultName: string, data: ArrayBuffer, localDraft=false) => {")
    change('      const filePath = uniquePathIn(defaultSaveDir(), defaultName)',
      String.raw`      const folder=localDraft===true?userDataPath('Word草稿'):defaultSaveDir()
      if(localDraft===true)await mkdir(folder,{recursive:true})
      const draftName=localDraft===true?'草稿-'+bareFileName(defaultName).replace(/\.docx$/i,'').slice(0,72)+'.docx':defaultName
      const filePath=uniquePathIn(folder,draftName)`)
  }
  if(file.endsWith('/apps/docs/src/renderer/mcp-bridge.ts'))code='import {formatDraft} from '+start+'\n'+code
  if(file.endsWith('/apps/docs/src/renderer/ai/tools.ts')){
    code='import {formatDraft,newWritingStyles} from '+start+'\n'+code
    change('  const draft = new DraftLanding(editor, numIds, position)',
      '  const zxOrdinary=isBlankDocument(editor)&&newWritingStyles.has(editor.storage.listNumbering.styles)\n  const draft = new DraftLanding(editor, numIds, position)')
    change('  nodes = resolveImageRefs(editor, nodes).nodes\n  if (nodes.length === 0)',
      '  nodes = formatDraft(resolveImageRefs(editor, nodes).nodes,zxOrdinary)\n  if (nodes.length === 0)')
    change("        // the blank template's single empty paragraph gets replaced",
      "        nodes=formatDraft(nodes,newWritingStyles.has(editor.storage.listNumbering.styles))")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/doc-writer.ts')){
    code="import {isBlankDocument as zxBlank} from './protocol'\nimport {formatDraft,newWritingStyles} from "+start+'\n'+code
    change('  private follow = true','  private follow = true\n  private readonly zxOrdinary:boolean')
    change('    this.from =\n      position.kind', '    this.zxOrdinary=zxBlank(editor)&&newWritingStyles.has(editor.storage.listNumbering.styles)\n    this.from =\n      position.kind')
    change('next = parseHtmlFragment(html, this.numIds).map(', 'next = formatDraft(parseHtmlFragment(html, this.numIds),this.zxOrdinary).map(')
    change("  '- Real data only:", "  '- When a document needs a title put it in the only h1, then use h2 and h3 for sections. Do not add a title to a paragraph or a selection.',\n  '- Real data only:")
  }
  if(file.endsWith('/apps/docs/src/renderer/ai/AiPanel.tsx')){
    code='import {starters,applyStarter} from '+start+'\n'+code
    const prompts=code.slice(code.indexOf('const DRAFT_STARTER_PROMPTS:'),code.indexOf('const EDIT_STARTER_PROMPTS:'))
    if(!prompts.includes('aiStarterWeeklyReport'))throw Error('Word starters changed')
    change(prompts,'')
    change("  const [input, setInput] = useState('')","  const [input, setInput] = useState('')\n  const zxStarter=useRef<string>()")
  }
  return code
}
