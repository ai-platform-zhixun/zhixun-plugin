import {fileURLToPath} from 'node:url'

const anchor=JSON.stringify(fileURLToPath(new URL('../src/word-anchor.ts',import.meta.url)).replaceAll('\\','/'))

// P07 K210 K212. Apply against pristine GenOffice, failing the build on drift.
export function withWordContinuation(file,source,replace){
  if(!file.includes('/apps/docs/src/renderer/'))return source
  const change=(before,after)=>{source=replace(source,before,after)}
  if(file.endsWith('/editor/convert.ts')){
    source='import {anchorModel as zxModel,applyAnchor as zxApply,hostedWord as zxHosted} from '+anchor+'\n'+source
    change('          strayRuns: block.strayRuns ?? null,',`          strayRuns: block.strayRuns ?? null,
          zxAnchor: zxHosted && block.type==='passthrough' && block.textboxes?.length &&
            !block.blockRevision && !block.sectPrChange && !block.strayList
            ? zxModel(block.originalXml,block.strayRuns) : null,`)
    change('        const textboxTexts = textboxParasPatch(node, original)',`        const zxLine = zxHosted && node.attrs?.zxAnchor
        const zxChanged = zxLine && zxLine.parts.some((s:string,i:number)=>s!==zxLine.source[i])
        const textboxTexts = textboxParasPatch(node, original)`)
    change('          (textboxTexts ||','          (zxChanged || textboxTexts ||')
    change('          let xml = original.originalXml\n          if (textboxTexts)',`          let xml = zxChanged ? zxApply(original.originalXml,zxLine) : original.originalXml
          if (textboxTexts)`)
    change("          pushBlock({ kind: 'xml', xml: stripAnchorMarkers(original.originalXml) })",`          const line = zxHosted && node.attrs?.zxAnchor
          pushBlock({ kind: 'xml', xml: stripAnchorMarkers(line ? zxApply(original.originalXml,line) : original.originalXml) })`)
  }
  if(file.endsWith('/editor/extensions.ts')){
    source='import {wireAnchor as zxWireAnchor,hostedWord as zxHosted} from '+anchor+'\n'+source
    change('      strayRuns: { default: null as Run[] | null },',`      strayRuns: { default: null as Run[] | null },
      zxAnchor: { default: null, rendered: false },`)
    change('    const strayRuns = node.attrs.strayRuns as Run[] | null',
      '    const strayRuns = (node.attrs.zxAnchor?.runs ?? node.attrs.strayRuns) as Run[] | null')
    change('      const textboxes = mountTextboxEditors(dom, getNode, pos, editor.view)',`      const textboxes = mountTextboxEditors(dom, getNode, pos, editor.view)
      const zxLine = zxHosted && currentNode.attrs.zxAnchor ? zxWireAnchor(dom,
        ()=>currentNode.attrs.zxAnchor,
        ()=>editor.isEditable && !editor.storage.trackChanges?.enabled,
        next=>{
          const at=pos()
          if(typeof at!=='number'||editor.state.doc.nodeAt(at)!==currentNode)return
          editor.view.dispatch(editor.state.tr.setNodeMarkup(at,undefined,{...currentNode.attrs,zxAnchor:next}))
        },
        redo=>redo?editor.commands.redo():editor.commands.undo()
      ):null
      const zxIslands = zxLine ? {
        setEditable(on:boolean){zxLine.setEditable(on);textboxes?.setEditable(on)},
        commit(){zxLine.commit();textboxes?.commit()}
      }:textboxes`)
    change('          textboxes ?? table ?? field ?? formula ?? chart,','          zxIslands ?? table ?? field ?? formula ?? chart,')
    change('        textboxes?.cleanup,','        textboxes?.cleanup,\n        zxLine?.cleanup,')
    change('          // textbox commits only swap the textboxes attr;',`          if(zxLine && n.attrs.zxAnchor && attrsEqualExcept(n.attrs,currentNode.attrs,'zxAnchor') &&
              zxLine.matches(n.attrs.zxAnchor)){
            currentNode=n
            return true
          }
          // textbox commits only swap the textboxes attr;`)
    change("  'td, .doc-textbox, .doc-toc-title, .doc-toc-page, .doc-field-text, .doc-formula-token, ' +",
      "  '[data-zx-anchor], td, .doc-textbox, .doc-toc-title, .doc-toc-page, .doc-field-text, .doc-formula-token, ' +")
    change('    if (content && dom.contains(content)) {',`    if (content && dom.contains(content)) {
      if(content.hasAttribute('data-zx-anchor') && view.editable){
        setEditing(true)
        if(content.isContentEditable)return
      }`)
  }
  if(file.endsWith('/ai/protocol.ts')){
    source='import {hostedWord as zxHosted} from '+anchor+'\n'+source
    // The transaction owns the selection. Do not focus the editor or install
    // a delayed callback that could overrule a user's next click.
    source+=`
function zxBodyCaret(tr: import('@tiptap/pm/state').Transaction, end: number){
  if(!zxHosted||end<2)return
  const pos=end-1
  if(tr.doc.resolve(pos).parent.isTextblock)
    tr.setSelection(TextSelection.create(tr.doc,pos)).setStoredMarks(null)
}
/* zx-caret-end */
`
    change('  } else tr.setMeta(TRACK_AUTHOR, aiRevisionAuthor())\n  editor.view.dispatch(tr)',`  } else tr.setMeta(TRACK_AUTHOR, aiRevisionAuthor())
  zxBodyCaret(tr,tr.mapping.map(to,1))
  editor.view.dispatch(tr)`)
    change('    editor.view.dispatch(tr)\n    return true\n  }\n  if (track) {\n    const date = revisionDate()',`    zxBodyCaret(tr,tr.mapping.map(to,1))
    editor.view.dispatch(tr)
    return true
  }
  if (track) {
    const date = revisionDate()`)
    change('    const tr = editor.state.tr.replaceWith(from, to, [...oldNodes, ...inserted])',`    const tr = editor.state.tr.replaceWith(from, to, [...oldNodes, ...inserted])
    zxBodyCaret(tr,tr.mapping.map(to,1))`)
    change(`  editor.view.dispatch(
    editor.state.tr.replaceWith(from, to, pmNodes).setMeta(TRACK_AUTHOR, aiRevisionAuthor()),
  )`,`  const tr = editor.state.tr.replaceWith(from, to, pmNodes).setMeta(TRACK_AUTHOR, aiRevisionAuthor())
  zxBodyCaret(tr,tr.mapping.map(to,1))
  editor.view.dispatch(tr)`)
  }
  return source
}
