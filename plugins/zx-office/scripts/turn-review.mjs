import { readFileSync } from 'node:fs'

const paneExtension = readFileSync(new URL('../src/turn-review.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/turn-review.css', import.meta.url), 'utf8')

// The token is local to this editor. It never goes into an author name, HTML or DOCX.
export function withTurnReview(file, code, replace) {
  if (!file.includes('/apps/docs/src/renderer/')) return code
  const change = (from, to) => { code = replace(code, from, to) }
  const after = (from, extra) => change(from, from + '\n' + extra)
  if (file.endsWith('/ai/inherit-formatting.ts')) {
    // The pinned converter now serializes these modeled attributes. Keep rawRPr
    // (which may carry revision IDs) on its original run only.
    change("  'fontAscii',\n  'csFont',","  'fontAscii',\n  'eastAsiaFont',\n  'themeRFonts',\n  'charSpacingTwips',\n  'csFont',")
  }
  if (file.endsWith('/file-actions.ts')) {
    const saveUi=readFileSync(new URL('../src/word-save.ts',import.meta.url),'utf8')
    code+='\n'+saveUi
    const failure=/t\('appSaveFailed', \{ error: (result\.error(?: \?\? '')?|String\(err\)) \}\)/g
    if(code.match(failure)?.length!==8)throw Error('Unexpected Word save failure paths')
    code=code.replace(failure,'saveFailure($1)')
    change("    if (!auto) showToast(t('appSaved'))",`    if (!auto) {
      let toc=false
      docSnapshot.forEach(node=>{if(node.attrs.fieldDisplay?.kind==='tocLine')toc=true})
      showToast(toc?tocReminder:t('appSaved'))
    }
    if(savedPath)window.dispatchEvent(new CustomEvent('zx-word:saved',{detail:savedPath}))`)
    // Creating a blank file must never record the old document as a deletion.
    change(`    ctx.editor.commands.setContent(
      blocksToPmDoc(parsed.blocks, readSections(parsed), pmDocOptions(parsed)) as never,
    )`, `    ctx.editor.chain().setMeta(TRACK_IGNORE, true).setMeta('addToHistory', false)
      .setContent(blocksToPmDoc(parsed.blocks, readSections(parsed), pmDocOptions(parsed)) as never).run()`)
    change('    const rebasedPm = blocksToPmDoc(', '    let rebasedPm = blocksToPmDoc(')
    change('      unchanged = editor.state.doc.eq(editor.schema.nodeFromJSON(rebasedPm))', `      const restored = zxRebaseTurns(docSnapshot, editor.schema.nodeFromJSON(rebasedPm))
      unchanged = editor.state.doc.eq(restored)
      if (!unchanged) rebasedPm = restored.toJSON()`)
    change('    setContentPhased(\n      phasedHostFor(ctx),\n      blocksToPmDoc(parsed.blocks, readSections(parsed), pmDocOptions(parsed)),\n    )', `    const incoming = blocksToPmDoc(parsed.blocks, readSections(parsed), pmDocOptions(parsed))
    const withTurns = result.path && !result.encrypted
      ? await zxLoadTurns(ctx.editor, incoming, result.path, result.hash) : incoming
    if (generation !== openGeneration) return 'superseded'
    setContentPhased(phasedHostFor(ctx), withTurns)`)
    change('    ctx.setDocCss(docStyleCss(reparsed))', `    if (savedPath && !doc.encrypted) zxRememberTurns(savedPath, editor.state.doc)
    ctx.setDocCss(docStyleCss(reparsed))`)
    return code + '\n' + readFileSync(new URL('../src/turn-save.ts', import.meta.url), 'utf8')
  }
  if (file.endsWith('/editor/marks.ts')) {
    for (const name of ['ins','del']) {
      after(`  name: '${name}',
  inclusive: false,
  addAttributes() {
    return {`, '      zxTurn: { default: null, rendered: false, parseHTML: () => null },')
    }
  }
  if (file.endsWith('/ai/protocol.ts')) {
    after('export interface AiTrack {', '  zxTurn?: string')
    const mark = '.create({ author: track.author, date })'
    if (code.split(mark).length !== 7) throw Error('Tracked AI text hooks changed')
    code = code.replaceAll(mark, '.create({ author: track.author, date, zxTurn: track.zxTurn ?? null })')
    // Word tracks a new paragraph at the preceding break. The document's
    // final paragraph mark is permanent, even after Accept All.
    after('    let offset = to\n    for (const node of pmNodes) {',
      '      if (track.zxTurn) zxTrackBreak(tr, offset, node, track, date)')
    after('      tr.addMark(from, to, del.create({ author: track.author, date, zxTurn: track.zxTurn ?? null }))',
      '      zxTrackReplacement(tr,from,to,tracked,track,date)')
    after('      tr.replaceWith(from, to, tracked)', `      zxTrackBlocks(tr, from, tracked, track, date,
        editor.state.doc.resolve(to).nodeBefore?.attrs.paraMarkIns)`)
    code += `
// One paragraph mark survives a replacement. Share it between the final
// deleted text and the first inserted text. Only internal breaks change.
function zxTrackReplacement(tr: Editor['state']['tr'], from:number, to:number,
  blocks:ProseMirrorNode[], track:AiTrack, date:string) {
  const original=tr.before.slice(from,to).content.content
  if(!track.zxTurn||blocks[0]?.type.name!=='docParagraph'||original.some(n=>
    n.type.name!=='docParagraph'||n.attrs.paraMarkIns||n.attrs.paraMarkDel||
    n.attrs.blockRevision||n.attrs.pPrChange||!n.content.size||
    n.content.content.some(r=>!r.isText||r.marks.some(m=>m.type.name==='del'||m.type.name==='ins')))){
    zxTrackBlocks(tr,to,blocks,track,date)
    return
  }
  const paraMarkDel=JSON.stringify({author:track.author,date})
  let pos=from
  for(const node of original.slice(0,-1)){
    tr.setNodeMarkup(pos,undefined,{...node.attrs,paraMarkDel})
    pos+=node.nodeSize
  }
  tr.join(to)
  zxTrackBlocks(tr,to+blocks[0].nodeSize-2,blocks.slice(1),track,date)
}

function zxTrackBlocks(tr: Editor['state']['tr'], offset: number, blocks: ProseMirrorNode[],
  track: AiTrack, date: string, tail?: string | null) {
  if (!track.zxTurn) return
  for (const block of blocks) {
    zxTrackBreak(tr, offset, block, track, date)
    offset += block.nodeSize
  }
  // Rewriting the middle of our draft must retain the following paragraph's break.
  const last = blocks.at(-1)
  if (tail && last) tr.setNodeMarkup(offset - last.nodeSize, undefined, { ...last.attrs, paraMarkIns: tail })
}

function zxTrackBreak(tr: Editor['state']['tr'], offset: number, node: ProseMirrorNode,
  track: AiTrack, date: string) {
  if (!TRACKABLE_TYPES.has(node.type.name) || !node.content.size) return
  const prev = tr.doc.resolve(offset).nodeBefore
  if (!prev || !TRACKABLE_TYPES.has(prev.type.name) || prev.attrs.paraMarkDel) return
  if (prev.attrs.paraMarkIns) {
    // Never overwrite another reviewer's break.
    const existing = JSON.parse(prev.attrs.paraMarkIns)
    if (existing.author !== track.author) return
  }
  tr.setNodeMarkup(offset - prev.nodeSize, undefined, { ...prev.attrs,
    paraMarkIns: JSON.stringify({ author: track.author, date }) })
}
`
    // Preserve the native structural rewrite for mixed formatting and embedded objects.
    after('    const inserted = tracked.reduce((size, n) => size + n.nodeSize, 0)',
      '    if (zxInlineEdits(editor, from, to, tracked, track, date, false)) return true')
    // A model can rewrite its own draft several times within one reply.
    // Keep only the final insertion, never consume another turn or reviewer.
    change("if (editor.state.doc.textBetween(from, to, '\\n').trim() === '') {",
      "if (zxOwnDraft(editor.state.doc, from, to, track) || editor.state.doc.textBetween(from, to, '\\n').trim() === '') {")
    change(`    tr.insert(to, nodes)
    if (inserted > 0) tr.addMark(to, to + inserted, ins.create({ author: track.author, date, zxTurn: track.zxTurn ?? null }))
    tr.addMark(from, to, del.create({ author: track.author, date, zxTurn: track.zxTurn ?? null }))
    tr.setSelection(TextSelection.create(tr.doc, to, to + inserted))`, `    if (zxInlineEdits(editor, from, to, nodes, track, date, true)) return
    const own = zxOwnDraft(tr.doc, from, to, track)
    const at = own ? from : to
    tr.replaceWith(at, to, nodes)
    if (inserted > 0) tr.addMark(at, at + inserted, ins.create({ author: track.author, date, zxTurn: track.zxTurn ?? null }))
    if (!own) tr.addMark(from, to, del.create({ author: track.author, date, zxTurn: track.zxTurn ?? null }))
    tr.setSelection(TextSelection.create(tr.doc, at, at + inserted))`)
    return code + '\n' + readFileSync(new URL('../src/turn-diff.ts', import.meta.url), 'utf8') + `
// Map replacements to their original runs. Keep untouched marks in the document,
// and apply the same offsets for tracked and direct edits in one transaction.
export function zxReplaceStyled(editor:Editor,from:number,to:number,text:string,track?:AiTrack) {
  const {doc,tr}=editor.state
  const edits=zxTextEdits(doc.textBetween(from,to),text)
  const attrs=track&&{author:track.author,date:revisionDate(),zxTurn:track.zxTurn??null}
  const ins=attrs&&editor.schema.marks.ins.create(attrs)
  const del=attrs&&editor.schema.marks.del.create(attrs)
  for(const edit of edits.reverse()){
    const start=from+edit.from,end=from+edit.to
    const anchor=doc.resolve(Math.min(start,to-1)).nodeAfter
    if(!anchor?.isText)throw Error('原文格式已变化。')
    if(del&&start<end)tr.addMark(start,end,del)
    if(!del&&start<end)tr.delete(start,end)
    if(edit.text)tr.insert(ins?end:start,editor.schema.text(edit.text,ins?[...anchor.marks,ins]:anchor.marks))
  }
  if(!tr.docChanged)return
  tr.setSelection(TextSelection.create(tr.doc,from,tr.mapping.map(to,1)))
  editor.view.dispatch(tr.setMeta(TRACK_IGNORE,true))
}

function zxInlineEdits(editor: Editor, from: number, to: number, nodes: ProseMirrorNode[],
  track: AiTrack, date: string, inline: boolean, tr = editor.state.tr) {
  if (!track.zxTurn || from >= to || !nodes.length) return false
  const old = editor.state.doc.slice(from, to).content
  if (old.childCount !== nodes.length || (inline && nodes.length !== 1)) return false
  const attrs = {author:track.author, date, zxTurn:track.zxTurn}
  const insertion = editor.schema.marks.ins.create(attrs)
  const deletion = editor.schema.marks.del.create(attrs)
  let pos = to
  for (let i = nodes.length - 1; i >= 0; i--) {
    const prev = old.child(i), next = nodes[i]
    pos -= prev.nodeSize
    if (!inline && (prev.type !== next.type || prev.type.name !== 'docParagraph' ||
        prev.childCount !== 1 || next.childCount !== 1 || prev.attrs.blockRevision ||
        prev.attrs.pPrChange || prev.attrs.paraMarkDel || prev.attrs.paraMarkIns)) return false
    const a = inline ? prev : prev.child(0)
    const b = inline ? next : next.child(0)
    if (!a.isText || !b.isText || !a.text || !b.text ||
        a.marks.some(m => m.type.name !== 'docTextStyle') ||
        b.marks.some(m => m.type.name !== 'docTextStyle')) return false
    const base = inline ? pos : pos + 1
    for (const edit of zxTextEdits(a.text,b.text).reverse()) {
      const start = base + edit.from, end = base + edit.to
      if (end > start) tr.addMark(start,end,deletion)
      if (edit.text) tr.insert(end,editor.schema.text(edit.text,[...a.marks,insertion]))
    }
  }
  if (!tr.docChanged) return true
  if (inline) tr.setSelection(TextSelection.create(tr.doc,from,tr.mapping.map(to,1)))
  editor.view.dispatch(tr.setMeta(TRACK_IGNORE,true))
  return true
}

// Manual adoption shares the native inline diff and revision marks with the chat writer.
export function zxAdoptText(editor:Editor,from:number,to:number,value:string,track:AiTrack|undefined,closeHistory){
  const prev=editor.state.doc.slice(from,to).content.firstChild
  if(!prev?.isText||prev.nodeSize!==to-from||prev.text===value)return false
  const before=editor.state.doc
  const node=editor.schema.text(value,prev.marks)
  const tr=closeHistory(editor.state.tr)
  if(track){
    if(!zxInlineEdits(editor,from,to,[node],track,revisionDate(),true,tr))return false
  }else{
    tr.replaceWith(from,to,node)
    if(tr.steps.length!==1||tr.mapping.maps.length!==1)return false
    editor.view.dispatch(tr.setMeta(TRACK_IGNORE,true))
  }
  if(editor.state.doc===before||!editor.state.doc.eq(tr.doc))return false
  editor.view.dispatch(closeHistory(editor.state.tr))
  return true
}

function zxOwnDraft(doc: ProseMirrorNode, from: number, to: number, track: AiTrack) {
  if (!track.zxTurn || to <= from) return false
  let valid = true, found = false
  doc.nodesBetween(from, to, node => {
    if (!valid) return false
    if (node.isText) {
      found = true
      valid = node.marks.some(m => m.type.name === 'ins' && m.attrs.zxTurn === track.zxTurn &&
        m.attrs.author === track.author) &&
        !node.marks.some(m => ['del', 'comment', 'rprChange'].includes(m.type.name))
    } else if (!TRACKABLE_TYPES.has(node.type.name) || !node.content.size ||
        node.attrs.blockRevision || node.attrs.pPrChange || node.attrs.paraMarkDel ||
        node.attrs.numberingChange || node.attrs.sectPrChange) valid = false
    return valid
  })
  return valid && found
}`
  }
  if (file.endsWith('/ai/ops.ts')) {
    change('track?: { author: string } | null', 'track?: { author: string; zxTurn?: string } | null')
    after('      storage.author = ctx.track.author', "      if (ctx.track.zxTurn) tr.setMeta('zxTurn', ctx.track.zxTurn)")
  }
  if (file.endsWith('/editor/margin-annotations.ts')) {
    after('export interface MarginHandlers {', '  zxDecorate?: (bubble: HTMLElement, item: RevItem, doc: PmNode) => void')
    change('        make: () => makeRevBubble(g),', `        make: () => {
          const bubble = makeRevBubble(g)
          handlers?.zxDecorate?.(bubble, g, view.state.doc)
          return bubble
        },`)
    // Don't conflate two contiguous deletions from different AI turns.
    after('export type RevItem = {', '  zxTurn?: string')
    after('        ...revMeta(del.attrs),', '        zxTurn: del.attrs.zxTurn ?? undefined,')
    after('      last.kind === it.kind &&', '      last.zxTurn === it.zxTurn &&')
    // Stack balloons inside the text area, but paint their background across
    // the whole paper, including margins and pages split within a paragraph.
    change("import { PAGE_TURN_SEL } from './pagination-gaps'",
      "import { PAGE_TURN_SEL, pageFramesFromGaps } from './pagination-gaps'")
    change(`  if (revColumn) {
    for (const b of bands) {`, `  if (revColumn) {
    for (const b of pageFramesFromGaps(wrap, f, undefined, cuts)) {`)
    // The selection-only refresh runs outside the pagination pass.
    after("      layer.appendChild(strip)\n    }", "    if (!cuts) zxAlignMarkupPaper(wrap, f)")
    code += `
export function zxAlignMarkupPaper(wrap: HTMLElement, zoom: number) {
  const strips = wrap.querySelectorAll<HTMLElement>(':scope > .page-margin-annotations > .markup-strip')
  if (!strips.length) return
  // The engine paginates at 100%. Read the painted gaps only after it restores
  // display zoom: Blink can wrap a line differently at fractional font sizes.
  const frames = pageFramesFromGaps(wrap, zoom)
  if (frames.length !== strips.length) return
  strips.forEach((strip, i) => {
    const { top, bottom } = frames[i]
    strip.style.top = top + 'px'
    strip.style.height = Math.max(0, bottom - top) + 'px'
    strip.style.setProperty('--zx-strip-gap', (i ? Math.max(0, top - frames[i - 1].bottom) : 0) + 'px')
  })
}
`
    return code
  }
  if (file.endsWith('/editor/revisions.ts')) {
    // apply_ops uses the editor's own TrackChanges transaction. A simultaneous
    // keyboard transaction has no token even if the author names coincide.
    change('const insMark = insType.create({ author, date: now, move: moveId })',
      `const zxTurn = tracked.find(t => t.getMeta('zxTurn'))?.getMeta('zxTurn') ?? null
          const insMark = insType.create({ author, date: now, move: moveId, zxTurn })`)
    after('          const delMark = delType.create({', '            zxTurn,')
    code = code.replaceAll('m.type === insType && m.attrs.author === author',
      'm.type === insType && m.attrs.author === author && (m.attrs.zxTurn ?? null) === zxTurn')
    after('export interface RevisionRange {', '  zxTurn?: string\n  zxInsertedParagraph?: boolean\n  zxDeletedParagraph?: boolean')
    // Keep the Word paragraph mark and its complete insertion one decision
    // after reopening, even when the local conversation has been cleared.
    change('  return out.sort((a, b) => a.from - b.from)', `  const inserted = new Map(out.filter(r => r.kind === 'ins' && r.author === '智询' && !r.overlapped)
      .map(r => [r.from, r] as const))
  const deleted = new Map(out.filter(r => r.kind === 'del' && r.author === '智询' && !r.overlapped)
    .map(r => [r.from, r] as const))
  return out.filter(r => {
    if (r.author !== '智询' || !r.date) return true
    if (r.kind === 'paraMarkDel') {
      const text = deleted.get(r.from + 1)
      if (!text || text.to !== r.to - 1 || text.date !== r.date) return true
      text.zxDeletedParagraph = true
      return false
    }
    if (r.kind !== 'paraMarkIns') return true
    const text = inserted.get(r.to + 1)
    const next = text && doc.nodeAt(r.to)
    if (!text || !next || text.to !== r.to + next.nodeSize - 1 || text.date !== r.date) return true
    text.zxInsertedParagraph = true
    return false
  }).sort((a, b) => a.from - b.from)`)
    after("    const removeText = mode === 'accept' ? textKind !== 'ins' : textKind !== 'del'", `    if (r.zxDeletedParagraph && !removeText) {
      const start = tr.doc.resolve(from)
      if (from === start.start() && to === start.end())
        tr.setNodeMarkup(start.before(), undefined, {...start.parent.attrs, paraMarkDel:null})
    }
    if (r.zxInsertedParagraph) {
      const start = tr.doc.resolve(from)
      const left = tr.doc.resolve(start.before()).nodeBefore
      if (left && from === start.start() && to === start.end())
        tr.setNodeMarkup(start.before() - left.nodeSize, undefined, { ...left.attrs,
          paraMarkIns: removeText ? start.parent.attrs.paraMarkIns : null })
    }`)
    after("      const author = String(src.attrs.author ?? '')", '      const zxTurn = src.attrs.zxTurn ?? undefined')
    after('            r.kind === kind &&', '            r.zxTurn === zxTurn &&')
    after('          ...(src.attrs.date ? { date: String(src.attrs.date) } : {}),','          ...(zxTurn ? { zxTurn } : {}),')
  }
  // Keep aiChanged in the document model for old snapshots. A pending format
  // change still needs its mark for the review pane, navigation and DOCX export.
  if (file.endsWith('/editor/para-layout-spec.ts')) {
    change("  if (node.attrs.aiChanged) classes.push('ai-changed')\n", '')
  }
  if (file.endsWith('/styles.css')) {
    change(`/* AI diff highlight */
.doc-page .ai-changed {
  background: var(--ai-highlight);
  box-shadow: -3px 0 0 var(--ai-highlight-border);
}
`, '')
    change(`/* run-level format revision (w:rPrChange): amber underline hint */
.has-rpr-change {
  text-decoration: underline wavy var(--docs-paper-rpr);
  text-decoration-skip-ink: none;
  text-underline-offset: 3px;
}
`, '')
    return code.replace(/^ +--(?:ai-highlight(?:-border)?|docs-paper-rpr):[^;]+;\n/gm, '') + '\n' + css
  }
  if (file.endsWith('/ai/AiPanel.tsx')) {
    after("  const instructionRef = useRef('')", "  const zxTurn = useRef('')")
    after('    runToolsRef.current = []', '    zxTurn.current = crypto.randomUUID()')
    change('trackChangesRef.current ? { author: aiRevisionAuthor() } : undefined',
      "trackChangesRef.current || editorRef.current.storage.aiScopeGuard.review ? { author:'智询', zxTurn: zxTurn.current } : undefined")
  }
  if (file.endsWith('/editor/revision-filters.ts')) {
    code+= '\n'+readFileSync(new URL('../src/review-format.ts',import.meta.url),'utf8')
    after('  excerpt: string','  formatChange?: string')
    after('    index,', "    formatChange: rev.kind === 'rPrChange' && !rev.story ? formatSummary(doc.nodeAt(rev.from)?.marks ?? []) : undefined,")
  }
  if (file.endsWith('/components/ReviewingPane.tsx')) {
    change('      {e.excerpt && <div className="review-row-text">{e.excerpt}</div>}',`      {e.formatChange && <div className="review-row-text">{e.formatChange}</div>}
      {e.excerpt && <div className="review-row-text">{e.excerpt}</div>}`)
    // Keep the upstream summary, author legend, ReviewRow and keyboard controls.
    after('export function ReviewingPane({', '  zxDoc, onZxReview,')
    after('  entries: ReviewEntry[]', '  zxDoc: ZxDoc | null\n  onZxReview: ZxReview')
    after('  const listRef = useRef<HTMLDivElement>(null)', '  const writing = useZxWriting()')
    change('        {entries.map((e) => (', `        <ZxReviewList entries={entries} activeIndex={activeIndex} doc={zxDoc}
          disabled={!canEdit || writing} decide={onZxReview} select={onSelect} row={e => (`)
    change('            canEdit={canEdit}', '            canEdit={canEdit && !writing && (!e.rev.zxTurn || !!zxDoc)}')
    change('            onAccept={onAccept}', "            onAccept={e.rev.zxTurn ? r => onZxReview([r], 'accept') : onAccept}")
    change('            onReject={onReject}', "            onReject={e.rev.zxTurn ? r => onZxReview([r], 'reject') : onReject}")
    change('        ))}\n      </div>\n    </aside>', '        )} />\n      </div>\n    </aside>')
    return code + '\n' + paneExtension
  }
  if (file.endsWith('/App.tsx')) {
    after('  syncMarginAnnotations,', '  zxAlignMarkupPaper,')
    change('        locate()', `        const zxPm = pmEl()
        const paperWrap = zxPm?.closest<HTMLElement>('.page-wrap.has-markup-area')
        if (paperWrap) {
          // A one-line edit can keep pagination while changing revision marks.
          // Refresh those balloons even when the engine reuses page slices.
          if (fast && editor && doc && zxPm && paperWrap.querySelector('.rev-bubble'))
            syncMarginAnnotations(paperWrap, zxPm, comments, liveZoom, doc.parsed.blocks, editor.view, marginHandlersRef.current)
          else zxAlignMarkupPaper(paperWrap, liveZoom)
        }
        locate()`)
    change('  const showRevision = useCallback(', `  const zxFocus = useZxReviewFocus(editor, aiPanelKey, showReviewPane)
  const showRevision = useCallback(`)
    change('            selectRevision(editor, target)', `            if (editor.isDestroyed || target.from < 0 || target.to > editor.state.doc.content.size) return
            selectRevision(editor, target)
            zxFocus(target)`)
    change('    [editor],\n  )\n  /** the change outside the body', '    [editor, zxFocus],\n  )\n  /** the change outside the body')
    change('              revisionCount={revisionCount}', '              revisionCount={0}')
    after('  const ctxSeq = useRef(0)', '  const zxMenu = useRef<{seq:number; action:ZxAction} | null>(null)')
    after('      const seq = ++ctxSeq.current', `      const zxAction = bubble && zxBalloonActions.get(bubble)
      zxMenu.current = zxAction ? {seq, action:zxAction} : null`)
    change('                  onRange: handleRevisionRange,', `                  onRange: (mode, rev) => {
                    const current = zxMenu.current
                    if (current && current.seq === ctxMenu.seq) current.action(mode)
                    else handleRevisionRange(mode, rev)
                  },`)
    change('  marginHandlersRef.current = {', `  const zxDecide = (ranges: RevisionRange[], action: ZxDecision) => {
    if (!editor || editor.isDestroyed || !editor.isEditable || isProtected || trackChangesForced ||
        readMode || document.documentElement.hasAttribute('data-zx-writing')) return
    const live = revisionsOfDoc(editor.state.doc)
    if (!ranges.length || ranges.some(r => !live.includes(r))) return
    editor.view.dispatch(zxCloseHistory(editor.state.tr))
    zxApply(editor, ranges, action)
    editor.view.dispatch(zxCloseHistory(editor.state.tr))
    dirtyRef.current = true
    setRevisionRanges(revisionsOfDoc(editor.state.doc))
  }
  const zxHandlers = useRef({showRevision, zxDecide})
  zxHandlers.current = {showRevision, zxDecide}
  marginHandlersRef.current = {
    zxDecorate: (bubble, item, snapshot) => {
      zxDecorateBalloon(bubble, item, snapshot, target => {
        if (editor && !editor.isDestroyed && editor.state.doc === snapshot)
          zxHandlers.current.showRevision(target)
      }, (ranges,mode) => zxHandlers.current.zxDecide(ranges,mode))
    },`)
    after('      data-balloons={balloonsActive ? balloonMode : undefined}', `      data-zx-review-locked={isProtected || trackChangesForced || readMode || !editor?.isEditable ? '' : undefined}`)
    after('              <ReviewingPane', `                key={aiPanelKey}
                zxDoc={editor && revisionsOfDoc(editor.state.doc) === revisionRanges ? editor.state.doc : null}
                onZxReview={zxDecide}`)
    code += '\n' + readFileSync(new URL('../src/balloon-targets.ts',import.meta.url),'utf8')
    code += '\n' + readFileSync(new URL('../src/balloon-review.ts',import.meta.url),'utf8')
    return code + '\n' + readFileSync(new URL('../src/review-focus.ts', import.meta.url),'utf8') + "\nimport { applyRevisions as zxApply } from './editor/revisions'\nimport { closeHistory as zxCloseHistory } from '@tiptap/pm/history'\n"
  }
  return code
}
