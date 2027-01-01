// The KW source tree stays pinned. Capture raw boxes before margin folding.
// Only a sizing transaction may read them. Every regular pass replaces them.
const prefix = `
// zx prefix start
type ZxKey = {
  heading: HTMLElement
  epoch: number
  width: number
  top: number
  items: { el: HTMLElement; node: unknown; style: string }[]
}
function zxCanReuse(prev: ZxKey, next: ZxKey) {
  return prev.heading === next.heading && prev.epoch === next.epoch &&
    prev.width === next.width && prev.top === next.top && prev.items.length === next.items.length &&
    prev.items.every(({ el, node, style }, i) => {
      const cur = next.items[i]
      return el === cur.el && node === cur.node && style === cur.style
    })
}
function zxCopy(b: BlockBox): BlockBox {
  return { ...b, shadowScrape: b.shadowScrape && { ...b.shadowScrape } }
}
// zx prefix end
type ZxSnapshot = { key: ZxKey; boxes: BlockBox[]; height: number }
const zxSnapshots = new WeakMap<HTMLElement, ZxSnapshot>()
type ZxRequest = {
  doc: { childCount: number; child: (index: number) => unknown }
  epoch: number
  table?: HTMLElement
  skipped: number
}

function zxBoundary(pm: HTMLElement, origin: number, req: ZxRequest) {
  const table = req.table ?? pm.querySelector<HTMLElement>('table.doc-table')
  const heading = table?.previousElementSibling
  if (!table || table.parentElement !== pm || !(heading instanceof HTMLElement) ||
      !heading.matches('.page-break-before') || pm.closest('.rev-display-original')) return
  const items: ZxKey['items'] = []
  for (const el of Array.from(pm.children) as HTMLElement[]) {
    if (el === heading) break
    if (el.classList.contains('page-gap')) continue
    if (items.length >= req.doc.childCount || el.tagName !== 'P' ||
        el.matches('.doc-para-join-tail, .doc-para-join-head') ||
        el.querySelector('img, svg, canvas, br, table, .page-gap, .doc-field-pagebreak, .doc-page-br, .doc-col-br, .doc-del, .doc-jshrink, [contenteditable=false]')) return
    items.push({el, node: req.doc.child(items.length), style: el.className + '|' + el.style.cssText})
  }
  if (!items.length || items.length + 1 >= req.doc.childCount) return
  return { heading, items, epoch: req.epoch, width: pm.getBoundingClientRect().width,
    top: heading.getBoundingClientRect().top - origin }
}
`

const start = `  const blockEls = new Set<HTMLElement>()
  const saved = zxPrefix?.table ? zxSnapshots.get(pm) : undefined
  zxSnapshots.delete(pm)
  const key = zxPrefix && zoomFactor === 1 ? zxBoundary(pm, origin, zxPrefix) : undefined
  const reuse = key && saved && zxCanReuse(saved.key, key) ? saved : undefined`

const loop = `  let skipping = !!reuse
  if (reuse && zxPrefix) {
    for (const box of reuse.boxes) {
      blocks.push(zxCopy(box))
      blockEls.add(box.el)
    }
    totalHeight = reuse.height
    zxPrefix.skipped = blocks.length
  }
  for (const el of Array.from(pm.children) as HTMLElement[]) {
    if (el === key?.heading) {
      skipping = false
      if (blocks.length === key.items.length && !floats.length && !sectBreaks.size &&
          !unsavedSectBreaks && !gapAccum && !carryApplied && lastZeroTop === -Infinity &&
          blocks.every((b,i) => b.el === key.items[i].el && b.height > 0 && !b.floated)) {
        zxSnapshots.set(pm, reuse ?? { key, boxes: blocks.map(zxCopy), height: totalHeight })
      }
    }
    if (skipping) continue
    const rect = el.getBoundingClientRect()`

export function withWordPageIsolation(file, source, replace) {
  if (file.endsWith('/apps/docs/src/renderer/pagination-measure.ts')) {
    source = replace(source, '): MeasuredContent {', '  zxPrefix?: ZxRequest,\n): MeasuredContent {')
    source = replace(source, '  const blockEls = new Set<HTMLElement>()', start)
    return replace(source, `  for (const el of Array.from(pm.children) as HTMLElement[]) {
    const rect = el.getBoundingClientRect()`, loop) + prefix
  }
  if (!file.endsWith('/apps/docs/src/renderer/App.tsx')) return source
  // The normal 100% calibration invalidates styles twice. Consume at most one
  // already approved correction while calibrated. Leave slower runs paced by KW.
  source = replace(source, '            remeasurePass(dirty)', `            const zxTry = zxPending
            remeasurePass(dirty)
            if (swapZoom && zxTry && zxPending === zxTry && zxPublished?.run === zxTry &&
                zxTry.stats.corrections === 1 && zxBoundaryIndex && selfScheduled &&
                timer !== null && dirty !== null && dirtyFrom === dirty &&
                performance.now() - lastPassAt < 40) {
              window.clearTimeout(timer)
              timer = null
              dirtyFrom = Infinity
              fastEdits = new Set()
              remeasurePass(dirty)
            }
            // zx correction end`)
  source = replace(source, '    let lastOut: SliceOutputs | null = null',
    `    let lastOut: SliceOutputs | null = null
    type ZxLayout = {
      doc: Transaction['doc']; table: HTMLElement; blocks: BlockBox[]
      gaps?: PageGapSpec[]
      width: number; epoch: number; out: SliceOutputs; pre: PageSlice[]; sig: string; measured: unknown
    }
    // zx restore start
    function zxCanRestore(snap: ZxLayout, pm: HTMLElement, doc: Transaction['doc'], epoch: number) {
      return snap.epoch === epoch && snap.doc.eq(doc) && pm.contains(snap.table) &&
        !!snap.gaps && snap.gaps.every(g => !('el' in g) || pm.contains(g.el)) &&
        snap.blocks.every(b => pm.contains(b.el)) && pm.getBoundingClientRect().width === snap.width
    }
    // zx restore end
    let zxLatest: ZxLayout | null = null
    let zxUndo: ZxLayout | null = null
    let zxRestore: ZxLayout | null = null
    let zxBoundaryIndex = 0
    let zxPublished: { run: ReturnType<typeof zxTableScope>; out: SliceOutputs; pre: PageSlice[]; sig: string } | null = null`)
  source = replace(source, '      const measureFlow = () => measureSingleFlow(pm, () => {',
    `      const prefixReuse = { skipped: 0, pages: 0, restored: false }
      const measureFlow = () => measureSingleFlow(pm, () => {
        const zxPrefix = { doc: editor.state.doc, epoch: zxTableScopeEpoch(),
          table: local ? run.table : undefined, skipped: 0 }`)
  source = replace(source, `          floatCarriesOf(editor.state),
        )
        planDiff`, `          floatCarriesOf(editor.state),
          zxPrefix,
        )
        prefixReuse.skipped = zxBoundaryIndex = zxPrefix.skipped
        if (!zxBoundaryIndex) zxPublished = null
        if (local && zxBoundaryIndex && zxPublished?.run === run) {
          lastOut = zxPublished.out
          lastPre = zxPublished.pre
          lastSecSig = zxPublished.sig
        }
        planDiff`)
  // A hard page start ahead of the changed block prevents content pulling
  // back. Keep KW's section, sameBox, page-start and resume validity checks.
  source = replace(source, `      const dirtyPage = pageOfY(lastPre, blocks[d].top)
      for (let p = dirtyPage - 1; p > 0; p--) {`,
    `      const dirtyPage = pageOfY(lastPre, blocks[d].top)
      const hard = zxBoundaryIndex > 0 && zxBoundaryIndex < d && blocks[zxBoundaryIndex]?.breakBefore &&
        !blocks[zxBoundaryIndex].breakBeforeBr && lastPre[dirtyPage] &&
        Math.abs(lastPre[dirtyPage].start - blocks[zxBoundaryIndex].top) < 0.01
      for (let p = hard ? dirtyPage : dirtyPage - 1; p > 0; p--) {`)
  source = replace(source, '      const tableReuse = local ? run.stats : undefined',
    `      const tableReuse = local ? run.stats : undefined
      if (!local || zxPublished?.run !== run) {
        zxPublished = local && lastOut ? {run, out: lastOut, pre: lastPre, sig: lastSecSig} : null
      }`)
  source = replace(source, '        if (resumed) resumePasses++',
    '        if (resumed) { resumePasses++; prefixReuse.pages = resumePage }')
  // Split-row fills can converge to different cuts after the inverse grid step.
  // Keep one published layout for the immediately preceding, isolated resize.
  // Always let KW rebuild gap widgets against the current document.
  source = replace(source, '      const measured = local ? zxWithRows(run, measureFlow) : measureFlow()',
    `      const prior = zxRestore
      zxRestore = null
      let measured: ReturnType<typeof measureFlow>
      if (prior && !local && !obstaclesChanged && !isPhasedContentPending() && !retrigger.length &&
          zxCanRestore(prior, pm, editor.state.doc, zxTableScopeEpoch())) {
        measured = prior.measured as ReturnType<typeof measureFlow>
        lastOut = prior.out
        lastPre = prior.pre
        lastSecSig = prior.sig
        lastSecListRef.current = measured.secList
        rowFillSig = rowFillsSig(measured.rowFills)
        prefixReuse.restored = true
      } else {
        measured = local ? zxWithRows(run, measureFlow) : measureFlow()
      }`)
  source = replace(source, '      lastBlocks = blocks', `      zxPublished = null
      lastBlocks = blocks
      zxLatest = null
      if (lastOut && viewMode === 'print' && !readMode && colMode === 'none' && !hasVertical &&
          !hasVAlign && !mirrorMargins && !mixedPaper && !floats.length && !oversizeClips.length &&
          !obstaclesChanged && !isPhasedContentPending() && !retrigger.length && lastPre.length >= 2) {
        const table = pm.querySelector<HTMLElement>('table.doc-table')
        if (table && table.parentElement === pm && table.previousElementSibling?.matches('.page-break-before') &&
            pm.querySelectorAll('table.doc-table').length === 1 && table.querySelectorAll('tr').length >= 32 &&
            !pm.querySelector('table table, img:not(.ProseMirror-separator), svg, canvas, .doc-jshrink, .cell-vert, .cell-clip')) {
          zxLatest = {doc: editor.state.doc, table, blocks, measured, out: lastOut, pre: lastPre, sig: lastSecSig,
            width: pm.getBoundingClientRect().width, epoch: zxTableScopeEpoch()}
        }
      }`)
  source = replace(source, '      if (fastIndex === null) fastEdits = null',
    `      zxRestore = null
      if (!isFollowUp) zxUndo = zxLatest = null
      if (fastIndex === null) fastEdits = null`)
  source = replace(source, '    flushPaginationRef.current = (fresh = false) => {',
    `    flushPaginationRef.current = (fresh = false) => {
      zxRestore = zxUndo = null`)
  source = replace(source, '      const resize = transaction.getMeta(\'zxTableResize\')',
    `      const previous = zxLatest
      const inverse = zxUndo
      const resize = transaction.getMeta('zxTableResize')`)
  source = replace(source, "        if (el instanceof HTMLElement && el.matches('table.doc-table')) zxPending = zxTableScope(el)\n      }",
    `        if (el instanceof HTMLElement && el.matches('table.doc-table')) {
          zxPending = zxTableScope(el)
          if (previous?.table === el && previous.doc === transaction.before) zxUndo = previous
        }
      } else if (inverse && resize == null && transaction.steps.length === 1 && inverse.doc.eq(transaction.doc)) {
        zxRestore = inverse
      }`)
  // A cell split also owns an inline gap. Re-deriving it against the resized
  // DOM can add a second page margin even when all logical cuts are identical.
  source = replace(source, '        setPageGaps(editor.view, gaps, firstPageFloats, layoutBatch)',
    `        if (prefixReuse.restored && prior?.gaps) {
          gaps.length = 0
          for (const gap of prior.gaps) gaps.push(gap)
        }
        if (zxLatest) zxLatest.gaps = gaps.slice()
        setPageGaps(editor.view, gaps, firstPageFloats, layoutBatch)`)
  return replace(source, '          tableReuse,\n          remeasureMs:', '          tableReuse, prefixReuse,\n          remeasureMs:')
}
