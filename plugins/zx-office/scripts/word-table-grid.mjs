// Word only. Keep the pinned engine intact and fail the build on hook drift.
const grid = `
import { Step as ZxStep, StepResult as ZxResult, type Mappable } from '@tiptap/pm/transform'
import { Fragment as ZxFragment, Slice as ZxSlice } from '@tiptap/pm/model'

type ZxGridPatch = {
  table: Record<string, unknown>
  rows: [number, number, number[] | null][][]
}
const zxGridKeys = ['widthPx', 'widthPct', 'colWidthsPct', 'tblAutoFit', 'tblAutoFitEdited']

// Store geometry only. In particular undo must never restore a snapshot of cell text.
function zxReadGrid(table: PmNode, widths?: number[], map?: TableMap): ZxGridPatch {
  const attrs = Object.fromEntries(zxGridKeys.map(key => [key, table.attrs[key]]))
  if (widths) {
    const total = widths.reduce((sum, w) => sum + w, 0)
    if (attrs.tblAutoFit !== 'fixed') attrs.tblAutoFitEdited = true
    Object.assign(attrs, { tblAutoFit: 'fixed', widthPx: total, widthPct: null,
      colWidthsPct: widths.map(w => w / total * 100) })
  }
  const rows: ZxGridPatch['rows'] = []
  // TableMap.colCount scans from the beginning. Index first occurrences once.
  const starts = new Map<number, number>()
  if (map) map.map.forEach((pos, i) => {
    if (!starts.has(pos)) starts.set(pos, i % map.width)
  })
  table.forEach((row, offset) => {
    const cells: ZxGridPatch['rows'][number] = []
    row.forEach((cell, inner) => {
      const { colspan, rowspan, colwidth } = cell.attrs
      // Offsets skip the row's opening token. A rowspan can occupy slots in later rows.
      const left = map ? starts.get(offset + 1 + inner)! : 0
      cells.push([colspan, rowspan, widths ? widths.slice(left, left + colspan) : colwidth])
    })
    rows.push(cells)
  })
  return { table: attrs, rows }
}

// Like AttrStep the default empty StepMap preserves positions, selections and
// decorations. A ReplaceStep would mark every character as deleted in revisions.
class ZxGridStep extends ZxStep {
  readonly pos: number
  readonly patch: ZxGridPatch
  constructor(pos: number, patch: ZxGridPatch) {
    super()
    this.pos = pos
    this.patch = patch
  }
  apply(doc: PmNode) {
    const { pos, patch } = this
    const table = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null
    if (!table || table.type.spec.tableRole !== 'table' || table.childCount !== patch.rows.length)
      return ZxResult.fail('Missing or changed table')
    const rows: PmNode[] = []
    for (let r = 0; r < table.childCount; r++) {
      const row = table.child(r)
      const data = patch.rows[r]
      if (row.childCount !== data.length) return ZxResult.fail('Changed row')
      const cells: PmNode[] = []
      let changed = false
      for (let c = 0; c < row.childCount; c++) {
        const cell = row.child(c)
        const [span, down, colwidth] = data[c]
        if (span !== cell.attrs.colspan || down !== cell.attrs.rowspan)
          return ZxResult.fail('Changed merged cell')
        const old = cell.attrs.colwidth
        if (old === colwidth || (colwidth && old?.length === colwidth.length &&
            colwidth.every((w, i) => w === old[i]))) cells.push(cell)
        else {
          changed = true
          cells.push(cell.type.create({ ...cell.attrs, colwidth }, cell.content, cell.marks))
        }
      }
      rows.push(changed ? row.copy(ZxFragment.fromArray(cells)) : row)
    }
    const attrs = { ...table.attrs }
    for (const key of zxGridKeys) attrs[key] = patch.table[key]
    const next = table.type.create(attrs, rows, table.marks)
    return ZxResult.fromReplace(doc, pos, pos + table.nodeSize, new ZxSlice(ZxFragment.from(next), 0, 0))
  }
  invert(doc: PmNode) {
    return new ZxGridStep(this.pos, zxReadGrid(doc.nodeAt(this.pos)!))
  }
  map(mapping: Mappable) {
    const mapped = mapping.mapResult(this.pos, 1)
    return mapped.deleted ? null : new ZxGridStep(mapped.pos, this.patch)
  }
  toJSON() { return { stepType: 'zxWordGridV1', pos: this.pos, patch: this.patch } }
  static fromJSON(_schema: unknown, json: ReturnType<ZxGridStep['toJSON']>) {
    const p = json.patch
    if (!Number.isInteger(json.pos) || json.pos < 0 || !p?.table || !Array.isArray(p.rows) ||
        !p.rows.every(row => Array.isArray(row) && row.every(cell => Array.isArray(cell) &&
          cell.length === 3 && Number.isInteger(cell[0]) && Number.isInteger(cell[1]) &&
          (cell[2] === null || (Array.isArray(cell[2]) && cell[2].every(Number.isFinite))))))
      throw new RangeError('Invalid Word grid step')
    return new ZxGridStep(json.pos, p)
  }
}
ZxStep.jsonID('zxWordGridV1', ZxGridStep)
`

const cellView = `function zxGridCell({ node }: { node: PmNode }) {
  let current = node
  const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM!(node))
  const cell = dom as HTMLElement
  return { dom, contentDOM, update(next: PmNode) {
    if (!current.sameMarkup(next)) {
      if (!current.hasMarkup(next.type, { ...next.attrs, colwidth: current.attrs.colwidth }, next.marks))
        return false
      // The two colwidth outputs of tableCellHtml. Keep all nested content and decorations.
      const widths = next.attrs.colwidth as number[] | null
      if (widths) {
        cell.setAttribute('data-colwidth', widths.join(','))
        cell.style.width = widths.reduce((sum, w) => sum + w, 0) + 'px'
      } else {
        cell.removeAttribute('data-colwidth')
        cell.style.removeProperty('width')
      }
    }
    current = next
    return true
  } }
}
`

const tableUpdate = `          if (!next.sameMarkup(current)) {
            const attrs = { ...next.attrs }
            for (const key of ['widthPx', 'widthPct', 'colWidthsPct', 'tblAutoFit', 'tblAutoFitEdited'])
              attrs[key] = current.attrs[key]
            if (!current.hasMarkup(next.type, attrs, next.marks)) return false
            // Render only the shell. Diff model-owned attributes so plugin classes,
            // transient pagination styles and the live tbody survive.
            const shell = (n: PmNode) =>
              DOMSerializer.renderSpec(document, n.type.spec.toDOM!(n)).dom as HTMLElement
            const before = shell(current)
            const after = shell(next)
            const group = table.firstElementChild
            const cols = after.firstElementChild
            if (group?.tagName !== 'COLGROUP' || cols?.tagName !== 'COLGROUP') return false
            for (const name of new Set([...before.getAttributeNames(), ...after.getAttributeNames()])) {
              if (name === 'style' || name === 'class') continue
              const value = after.getAttribute(name)
              if (value === before.getAttribute(name)) continue
              if (value == null) table.removeAttribute(name)
              else table.setAttribute(name, value)
            }
            before.classList.forEach(name => { if (!after.classList.contains(name)) table.classList.remove(name) })
            after.classList.forEach(name => { if (!before.classList.contains(name)) table.classList.add(name) })
            for (const key of new Set([...Array.from(before.style), ...Array.from(after.style)])) {
              const value = after.style.getPropertyValue(key)
              if (before.style.getPropertyValue(key) !== value)
                table.style.setProperty(key, value, after.style.getPropertyPriority(key))
            }
            group.replaceChildren(...Array.from(cols.children))
          }`

export function withWordTableGrid(file, source, replace) {
  if (file.endsWith('/apps/docs/src/renderer/editor/table-sizing.ts')) {
    return replace(source, 'dispatch?.(writeGridWidths(state, state.tr, target, rounded))',
      `if (dispatch) {
      const { table, map, tableStart } = target
      if (map.problems?.length) dispatch(writeGridWidths(state, state.tr, target, rounded))
      else dispatch(state.tr.step(new ZxGridStep(tableStart - 1, zxReadGrid(table, rounded, map))))
    }`) + '\n' + grid
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/table-column-drag.ts')) {
    const reset = '    view.dispatch(view.state.tr.setMeta(columnResizingPluginKey, { setDragging: null }))'
    source = replace(source, reset, '')
    source = replace(source, '    cleanup()\n    restorePreview(preview)',
      '    cleanup()\n    restorePreview(preview)\n' + reset)
    // End preview even when the constrained result equals the original model.
    return replace(source, `    // the commit re-renders the table from the model (same grid as the preview)
    if (!changed || !setTableGridAtCell(cellPos, fitColumnWidths(current, new Map(), maxWidth))(view.state, view.dispatch)) {
      restorePreview(preview)
    }`, `    restorePreview(preview)
    // End the drag in the same transaction as the grid change.
    if (changed && setTableGridAtCell(cellPos, fitColumnWidths(current, new Map(), maxWidth))(
      view.state, tr => view.dispatch(tr.setMeta(columnResizingPluginKey, { setDragging: null })),
    )) return
${reset}`)
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/table-row-drag.ts')) {
    source = replace(source, 'function rowChromePx(tr: HTMLElement, heightTwips: number)',
      "function rowChromePx(tr: HTMLElement, heightTwips: number, authored = tr.getAttribute('style') ?? '')")
    source = replace(source, ".exec(tr.getAttribute('style') ?? '')", '.exec(authored)')
    return replace(source, '    commit(twips, false)', `    // Use the same authored height rule and the live cell's CSS variables.
    const candidate = row.type.create({ ...row.attrs, heightTwips: twips, heightRule }, row.content, row.marks)
    const spec = candidate.type.spec.toDOM?.(candidate)
    if (Array.isArray(spec) && spec[0] === 'tr' && typeof spec[1]?.style === 'string') {
      const chrome = rowChromePx(tr, twips, spec[1].style)
      commit(chrome > 0.5 ? Math.max(15, twips - Math.round(chrome * 15)) : twips, false)
      return
    }
    commit(twips, false)`)
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/extensions.ts')) {
    // Native handles allocate one DOM widget per visible border segment. The
    // pagination passes after a drag only change decorations, not this grid.
    source = replace(source, '  const handles = plugin.props.decorations!',
      `  const handles = plugin.props.decorations!
  let lastDoc: PmNode | null = null
  let lastHandle = -1
  let lastDrag = false
  let lastSet: DecorationSet | null = null`)
    source = replace(source, '    const source = handles.call(plugin, state)',
      `    const resize = columnResizingPluginKey.getState(state)
    const handle = resize?.activeHandle ?? -1
    const drag = !!resize?.dragging
    if (lastSet && lastDoc === state.doc && lastHandle === handle && lastDrag === drag)
      return lastSet
    lastDoc = null
    lastSet = null
    const source = handles.call(plugin, state)`)
    source = replace(source, '    return source.add(state.doc, anchors)',
      `    lastDoc = state.doc
    lastHandle = handle
    lastDrag = drag
    lastSet = source.add(state.doc, anchors)
    return lastSet`)
    source = replace(source, '          if (!next.sameMarkup(current)) return false\n          current = next',
      tableUpdate + '\n          current = next')
    source = replace(source, 'export const DocTableCell =', cellView + '\nexport const DocTableCell =')
    for (const tag of ['td', 'th']) {
      const end = "    return tableCellSpec('" + tag + "', node)\n  },"
      source = replace(source, end, end + '\n  addNodeView() { return zxGridCell },')
    }
  }
  return source
}
