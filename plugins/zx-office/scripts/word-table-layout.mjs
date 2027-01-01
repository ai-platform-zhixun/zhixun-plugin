// Limit reuse to one Word sizing operation. Outside it KW owns all sampling.
const sampling = `
// zx row sampling start
type ZxRowInfo = {
  height: number
  widths: number[]
  text: string | null
  value: ReturnType<typeof rowCutYs>
}
type ZxRows = {
  table: HTMLElement
  stats: { hits: number; reads: number }
  cache: WeakMap<Element, ZxRowInfo>
}
let zxRows: ZxRows | null = null

export function zxTableScopeEpoch() { return lineSampleFontEpoch }

export function zxTableScope(table: HTMLElement) {
  return { table, stats: { reads: 0, hits: 0, corrections: 0 }, cache: new WeakMap<Element, ZxRowInfo>(),
    epoch: lineSampleFontEpoch }
}

export function zxWithRows<T>(run: ReturnType<typeof zxTableScope>, fn: () => T): T {
  const outer = zxRows
  zxRows = run
  try { return fn() } finally { zxRows = outer }
}

function zxRowCuts(...args: Parameters<typeof rowCutYs>) {
  const [tr, , height] = args
  const scope = zxRows
  if (!scope || tr.closest('table') !== scope.table) return rowCutYs(...args)
  // A vertically merged cell can change its alignment when a later row grows.
  // Its originating row and rows containing non-text objects are always sampled.
  if (tr.querySelector('[rowspan], img, svg, canvas, table, .cell-clip, .cell-vert, .doc-jshrink, .page-gap')) {
    scope.stats.reads++
    return rowCutYs(...args)
  }
  const prev = scope.cache.get(tr)
  const text = tr.textContent
  const cells = tr.children
  if (prev && prev.height === height && prev.text === text && prev.widths.length === cells.length &&
      prev.widths.every((w, i) => w === cells[i].getBoundingClientRect().width)) {
    scope.stats.hits++
    return prev.value
  }
  scope.stats.reads++
  const value = rowCutYs(...args)
  scope.cache.set(tr, { height, text, widths: Array.from(cells, c => c.getBoundingClientRect().width), value })
  return value
}
// zx row sampling end
`

const settle = `      })
      const run = zxPending
      zxPending = null
      const local = run && dirty !== null && !obstaclesChanged && !isPhasedContentPending() &&
        viewMode === 'print' && !readMode && colMode === 'none' && !hasVertical && !hasVAlign &&
        !mirrorMargins && !mixedPaper && pm.contains(run.table) && !run.table.querySelector(
          'table, img, svg, canvas, .doc-jshrink, .cell-vert, .cell-clip') &&
        run.table.querySelectorAll('tr').length >= 32 && run.epoch === zxTableScopeEpoch()
      const tableReuse = local ? run.stats : undefined
      const measured = local ? zxWithRows(run, measureFlow) : measureFlow()
      // A row-fill change invalidates this trial's page breaks. Keep the last
      // published pages until KW's normal follow-up has measured the new rows.
      // Synchronous flushes, unrelated changes and a refused follow-up must
      // always reach the native publish path.
      if (local && tableReuse && tableReuse.corrections < 2 && !retrigger.length &&
          !measured.floats.length && !measured.oversizeClips.length &&
          pm.querySelectorAll('table.doc-table').length === 1) {
        const sig = rowFillsSig(measured.rowFills)
        if (sig !== rowFillSig) {
          const index = new BlockIndex(measured.blocks)
          const rows = outerTableRows(run.table)
          const next = []
          for (const f of measured.rowFills) {
            const block = measured.blocks[index.firstAtTop(f.blockTop, b => !!b.tableRows)]
            if (block?.el !== run.table || !rows[f.row]) break
            next.push({ el: rows[f.row], targetPx: f.targetPx, extraPx: f.extraPx })
          }
          if (next.length === measured.rowFills.length) {
            followUpAt('rowFills', dirty)
            if (selfScheduled && timer !== null) {
              rowFillSig = sig
              tableReuse.corrections++
              zxPending = run
              setRowFills(editor.view, next, undefined, factor)
              // A partial result must never seed a later page resume.
              lastOut = null
              pm.classList.remove('measuring-natural')
              return
            }
          }
        }
      }
      const {
        blocks,
        secList,
        hfHs,
        floats,
        rowFills,`

export function withWordTableLayout(file, source, replace) {
  if (file.endsWith('/apps/docs/src/renderer/editor/table-sizing.ts')) {
    return replace(source, 'dispatch(state.tr.step(new ZxGridStep(tableStart - 1, zxReadGrid(table, rounded, map))))',
      "dispatch(state.tr.step(new ZxGridStep(tableStart - 1, zxReadGrid(table, rounded, map))).setMeta('zxTableResize', tableStart - 1))")
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/table-row-drag.ts')) {
    return replace(source, ".setMeta('addToHistory', !correction)",
      ".setMeta('zxTableResize', pos).setMeta('addToHistory', !correction)")
  }
  if (file.endsWith('/apps/docs/src/renderer/pagination-lines.ts')) {
    source = replace(source, 'const { cuts, contentBottom, cells, forcedCuts } = rowCutYs(',
      'const { cuts, contentBottom, cells, forcedCuts } = zxRowCuts(')
    // A fixed outer width does not identify a changed column grid.
    source = replace(source, 'const hit = cached?.sig === sig ? cached : null',
      'const hit = cached?.sig === sig && zxRows?.table !== block.el ? cached : null')
    return source + sampling
  }
  if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
    source = "import { zxWithRows, zxTableScope, zxTableScopeEpoch } from './pagination-lines'\n" + source
    source = replace(source, "    let rowFillSig = ''",
      "    let rowFillSig = ''\n    let zxPending: ReturnType<typeof zxTableScope> | null = null")
    source = replace(source, '      const measured = measureSingleFlow(pm, () => {',
      '      const measureFlow = () => measureSingleFlow(pm, () => {')
    source = replace(source, `      })
      const {
        blocks,
        secList,
        hfHs,
        floats,
        rowFills,`, settle)
    source = replace(source, '          remeasureMs: performance.now() - tStart,',
      '          tableReuse,\n          remeasureMs: performance.now() - tStart,')
    source = replace(source, '      if (fastIndex === null) fastEdits = null',
      '      zxPending = null\n      if (fastIndex === null) fastEdits = null')
    source = replace(source, '    flushPaginationRef.current = (fresh = false) => {',
      '    flushPaginationRef.current = (fresh = false) => {\n      zxPending = null')
    return replace(source, '      onUpdate(singleInlineEditIndex(transaction), firstChangedTopLevelIndex(transaction))',
      `      const resize = transaction.getMeta('zxTableResize')
      const isolated = timer === null && transaction.steps.length === 1
      onUpdate(singleInlineEditIndex(transaction), firstChangedTopLevelIndex(transaction))
      if (isolated && editor && typeof resize === 'number' && !isPhasedContentPending()) {
        const at = transaction.doc.resolve(resize)
        const pos = at.depth === 1 ? at.before(1) : resize
        const el = editor.view.nodeDOM(pos)
        if (el instanceof HTMLElement && el.matches('table.doc-table')) zxPending = zxTableScope(el)
      }`)
  }
  return source
}
