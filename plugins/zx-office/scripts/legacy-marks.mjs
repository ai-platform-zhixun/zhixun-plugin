import assert from 'node:assert/strict'

// Compile out authoring actions only. Legacy marks still belong to the document,
// including their model view, edit guards, coordinate tracking and save codecs.
export function legacyMarks(file,source,replace){
  const match=file.match(/\/apps\/(docs|sheets|slides)\/src\/renderer\/(.+)$/)
  if(!match)return source
  const [,app,path]=match
  const change=(from,to='')=>{source=replace(source,from,to)}
  const cut=(start,after,to='')=>{
    const first=source.indexOf(start)
    const end=source.indexOf(after,first+start.length)
    assert.ok(first>=0&&end>first,'Unexpected '+app+'/'+path+' at '+start)
    change(source.slice(first,end),to)
  }
  if(/^i18n\/app\/[^/]+\.ts$/.test(path)){
    // Keep the notice for workbooks recovered from defined names.
    return source.replace(/^  redact(?:MenuLabel|ShowLabel|DialogDesc|DialogScope|DialogPlaceholder|Cancel|Insert|Enable|NeedsSavedRow):.*(?:\n    .*)*\n/gm,'')
  }
  if(path==='styles.css'){
    if(app==='docs')cut('.redact-desc {','/* ---- Mailings:')
    if(app==='sheets')cut('/* ── Withholding cells from the model',"/* A note's picture")
    if(app==='slides')cut('/* The `{{label}}` the model will read','/* A withheld run while editing')
  }
  if(path==='App.tsx'){
    change("import { RedactDialog } from './"+(app==='docs'?'editor':'components')+"/RedactDialog'\n")
    if(app==='docs'){
      cut('  /** label the reader gives a span',"  /** Word's table dialogs")
      cut('  /**\n   * Capture the range now,','  const submitNewComment =')
      change('          onRedact={startRedaction}\n          onUnredact={clearRedaction}\n')
      cut('      {doc && redactTarget && (','      {doc && tableDialog ===')
    }else if(app==='sheets'){
      change('NO_REDACTIONS, sanitizeLabel, type RedactionIndex','NO_REDACTIONS, type RedactionIndex')
      cut('import { installRedactMenu,'," from './redact-actions'","import { hasPendingRedactionChange, indexFor }")
      change('  hideFromAiLocale,\n')
      cut('  /**\n   * The pending "what does this stand for?"','  /**\n   * True when the reader')
      cut('  /** Turn a grid right-click into','  function sheetsSkillDeps()')
      cut('          hideFromAiLocale(', '        ),\n      },\n      presets:', '          insertRowsBelowLocale(numberAsTextAlertLocale(UniverPresetSheetsCoreEnUS)),\n')
      cut("    // The grid's right-click item that withholds",'    // A context-menu submenu')
      change('      redactMenuDisposable.dispose()\n')
      cut('      {redactDialog && (','      {findReplaceService && (')
    }else{
      change('  RedactDialogState,\n')
      change("import * as redactActions from './redact-actions'\n")
      change('  const [redactDialog, setRedactDialog] = useState<RedactDialogState | null>(null)\n')
      cut('  const applyRedaction = useCallback(', '  const insertZooms =')
      change('    redactDialog,\n    setRedactDialog,\n')
      cut('      {redactDialog && (','      {hfDialog && (')
    }
  }
  if(app==='docs'&&path==='components/ContextMenu.tsx'){
    cut('  /** Ask for a label, then withhold',"  /** Word's table dialogs")
    change('  onRedact,\n  onUnredact,\n')
    cut('          {/* Withholding a span.', '        </>\n      )}\n      {(isFloating || runPicture)')
  }
  if(app==='docs'&&path==='editor/redaction.ts'){
    change("import { REDACT_EL } from '@genoffice/docx-engine'\n")
    cut("declare module '@tiptap/core'",'/**\n * A mark over the real words')
    cut('  addCommands() {','export function hasRedactionIn(', '})\n\n')
    change(source.match(/function escapeXmlAttr\([^]*?\n}/)?.[0]??'')
  }
  if(app==='sheets'&&path==='univer-locales.ts'){
    change("import { translateFor } from './i18n/locale'\n")
    cut('/**\n * The right-click item that withholds','export function univerLocaleFor(')
    change('  Object.assign(merged, hideFromAiLocale(merged, lang))\n')
  }
  if(app==='slides'&&path==='context-menu-items.ts'){
    change("import * as redactActions from './redact-actions'\n")
    cut('      {\n        // Withhold the selection from the model.',"      {\n        label: t('appCtxSelectAll')")
    cut('          // A picture, a video or an audio clip has no runs','        ]\n      : []),\n    ...(defaultStyle')
  }
  if(app==='slides'&&path==='action-context.ts'){
    cut('/**\n * Withholding a span from the model.', '/**\n * Former members of an ungrouped group')
    change('  redactDialog: RedactDialogState | null\n  setRedactDialog: Set<RedactDialogState | null>\n')
  }
  return source
}
