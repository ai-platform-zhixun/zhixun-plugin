// Keep KW's drag handlers and prosemirror-tables' own handle mapping. The
// cursor and positioning hints belong to the live view, never the DOCX model.
const oldStyles = `.doc-page.resize-cursor {
  cursor: col-resize;
}

.doc-page.row-resize-cursor,
.row-resize-cursor .doc-table td,
.row-resize-cursor .doc-table th {
  cursor: row-resize;
}

/* the handle is an absolute child of its cell; cells are positioned only while a
   handle is live (prosemirror-tables sets resize-cursor), never in the export clone */
.resize-cursor .doc-table td,
.resize-cursor .doc-table th {
  position: relative;
}`
const localStyles = `.doc-table .zx-row-cursor {
  cursor: row-resize;
}

/* Only cells containing a native resize widget need a positioning context. */
.doc-table .zx-column-anchor {
  position: relative;
}

.doc-table .zx-column-anchor:hover,
.doc-table .zx-column-anchor + td:hover,
.doc-table .zx-column-anchor + th:hover {
  cursor: col-resize;
}`

const oldHover = `    view(view) {
      const onMouseMove = (event: MouseEvent) => {
        const armed = view.editable && !columnHandleLive(view) && rowBorderAt(view, event) !== null
        view.dom.classList.toggle(CURSOR_CLASS, armed)
      }
      const disarm = () => view.dom.classList.remove(CURSOR_CLASS)
      view.dom.addEventListener('mousemove', onMouseMove)
      view.dom.addEventListener('mouseleave', disarm)
      return {
        destroy() {
          view.dom.removeEventListener('mousemove', onMouseMove)
          view.dom.removeEventListener('mouseleave', disarm)
          disarm()
        },
      }
    },
`

const localHover = `const rowCursorKey = new PluginKey<number>('zxWordRowCursor')

export function tableRowCursor(): Plugin<number> {
  return new Plugin<number>({
    key: rowCursorKey,
    state: {
      init: () => -1,
      apply(tr, prev) {
        return tr.docChanged ? -1 : tr.getMeta(rowCursorKey) ?? prev
      },
    },
    props: {
      decorations(state) {
        const pos = rowCursorKey.getState(state) ?? -1
        const cell = pos < 0 ? null : state.doc.nodeAt(pos)
        return cell ? DecorationSet.create(state.doc, [
          Decoration.node(pos, pos + cell.nodeSize, { class: 'zx-row-cursor' }),
        ]) : DecorationSet.empty
      },
    },
    view(view) {
      const show = (pos: number) => {
        if (rowCursorKey.getState(view.state) !== pos)
          view.dispatch(view.state.tr.setMeta(rowCursorKey, pos).setMeta('addToHistory', false))
      }
      const disarm = () => show(-1)
      const onMouseMove = (event: MouseEvent) => {
        if (!view.editable || columnHandleLive(view) || !rowBorderAt(view, event)) return disarm()
        const cell = event.target instanceof Element ? event.target.closest('td,th') : null
        if (!cell) return disarm()
        // The pointer can be on either side of a border. Only decorate its
        // actual cell. Reject cloned headers and detached nodes.
        let pos = -1
        try {
          const candidate = view.posAtDOM(cell, 0) - 1
          if (candidate >= 0 && view.nodeDOM(candidate) === cell) pos = candidate
        } catch {
          // A pagination refresh can detach the hit cell during the event.
        }
        show(pos)
      }
      view.dom.addEventListener('mousemove', onMouseMove)
      view.dom.addEventListener('mouseleave', disarm)
      return {
        destroy() {
          view.dom.removeEventListener('mousemove', onMouseMove)
          view.dom.removeEventListener('mouseleave', disarm)
        },
      }
    },
  })
}
// end tableRowCursor`

const nativeColumn = 'columnResizing({ View: null, cellMinWidth: 40, lastColumnResizable: true })'
const localColumn = `function localColumnResizing() {
  const plugin = ${nativeColumn}
  const handles = plugin.props.decorations!
  // This instance's attributes prop only sets the document-wide cursor.
  delete plugin.props.attributes
  plugin.props.decorations = function (state) {
    const source = handles.call(plugin, state)
    if (!(source instanceof DecorationSet)) return source
    const anchors: Decoration[] = []
    for (const widget of source.find()) {
      if (widget.from !== widget.to) continue
      const owner = state.doc.resolve(widget.from)
      if (owner.depth < 1) continue
      anchors.push(Decoration.node(owner.before(), owner.after(), { class: 'zx-column-anchor' }))
    }
    return source.add(state.doc, anchors)
  }
  return plugin
}
// end localColumnResizing`

// Mark generated rules at their source. Only the live editor filters them.
// Retain the original CSS order, cascade and light/dark variants. A new table
// style must be available synchronously before its first layout measurement.
const styleBinding = String.raw`function bindWordTableStyles(style: HTMLStyleElement, css: string) {
  const active = new Set<string>()
  const keyOf = (id: string) => Array.from(id, ch => ch.codePointAt(0)).join('-')
  const available = new Set<string>()
  const lines = css.split('\n').map(text => {
    const id = /^\/\*zx-t:([0-9-]+)\*\//.exec(text)?.[1]
    if (id) available.add(id)
    return { text, id }
  })
  const paint = () => {
    style.textContent = lines.filter(line => !line.id || active.has(line.id))
      .map(line => line.text).join('\n')
  }
  const doc = style.ownerDocument
  for (const table of Array.from(doc.getElementsByTagName('table'))) {
    const id = table.getAttribute('data-tbl-style')
    if (id) active.add(keyOf(id))
  }
  paint()
  const activate = (event: Event) => {
    const id = (event as CustomEvent).detail
    if (typeof id !== 'string') return
    const key = keyOf(id)
    if (!available.has(key) || active.has(key)) return
    active.add(key)
    paint()
  }
  doc.addEventListener('zx-word-table-style', activate)
  return () => doc.removeEventListener('zx-word-table-style', activate)
}
// end bindWordTableStyles`

export function withWordTableCursors(file, source, replace) {
  if (file.endsWith('/apps/docs/src/renderer/styles.css')) return replace(source, oldStyles, localStyles)
  if (file.endsWith('/apps/docs/src/renderer/doc-style-css.ts')) {
    const start = "    if (info.type !== 'table' || !t) continue"
    source = replace(source, start, start + `
    const zxStart = rules.length
    const zxDarkStart = darkRules.length`)
    const end = '  }\n  const viaEa = textCtx.latinViaEaSlot'
    return replace(source, end, `    const tag = '/*zx-t:' + Array.from(info.styleId, ch => ch.codePointAt(0)).join('-') + '*/'
    for (let i = zxStart; i < rules.length; i++) {
      if (!rules[i].includes('\\n')) rules[i] = tag + rules[i]
    }
    for (let i = zxDarkStart; i < darkRules.length; i++) {
      if (!darkRules[i].includes('\\n')) darkRules[i] = tag + darkRules[i]
    }
` + end)
  }
  if (file.endsWith('/apps/docs/src/renderer/App.tsx')) {
    const hook = "  const [docCss, setDocCss] = useState('')"
    source = replace(source, hook, hook + `
  const zxDocStyles = useRef<HTMLStyleElement>(null)
  useLayoutEffect(() => {
    if (docCss && zxDocStyles.current) return bindWordTableStyles(zxDocStyles.current, docCss)
  }, [docCss])`)
    source = replace(source, '<style data-doc-css="">{docCss}</style>', '<style data-doc-css="" ref={zxDocStyles} />')
    return source + '\n' + styleBinding + '\n'
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/cross-cell-drag.ts')) {
    const hit = '              const anchorCell = cellFromTarget(view, mouse.target)'
    return "import { rowBorderAt } from './table-row-drag'\n" +
      replace(source, hit, '              if (view.editable && rowBorderAt(view, mouse)) return false\n' + hit)
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/table-column-drag.ts')) {
    source = replace(source, 'MIN_TABLE_COLUMN_PX, setTableGridAtCell, tableGridAtCell',
      'MIN_TABLE_COLUMN_PX, fitColumnWidths, setTableGridAtCell, tableGridAtCell')
    source = replace(source, 'setDragging: { startX, startWidth: start[grid.col] }',
      'setDragging: { startX, startWidth: start[grid.col], zxGrid: true }')
    return replace(source, 'setTableGridAtCell(cellPos, current)',
      'setTableGridAtCell(cellPos, fitColumnWidths(current, new Map(), maxWidth))')
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/table-row-drag.ts')) {
    source = replace(source, oldHover, '')
    return replace(source, "const CURSOR_CLASS = 'row-resize-cursor'", localHover)
  }
  if (file.endsWith('/apps/docs/src/renderer/editor/extensions.ts')) {
    const tableStyle = "    if (node.attrs.tblStyleId) attrs['data-tbl-style'] = String(node.attrs.tblStyleId)"
    source = replace(source, tableStyle, `    if (node.attrs.tblStyleId) {
      const id = String(node.attrs.tblStyleId)
      attrs['data-tbl-style'] = id
      document.dispatchEvent(new CustomEvent('zx-word-table-style', { detail: id }))
    }`)
    // KW commits a complete grid. Constrain that grid in the same undo step,
    // keeping the delayed fallback only for the library's own single-column drag.
    source = replace(source, 'if (resizeState?.dragging == null) return false',
      "if (!resizeState?.dragging || (typeof resizeState.dragging === 'object' && 'zxGrid' in resizeState.dragging)) return false")
    source = replace(source, '      tableRowDrag(),\n      ' + nativeColumn + ',',
      '      tableRowDrag(),\n      tableRowCursor(),\n      localColumnResizing(),')
    source = replace(source, "import { tableRowDrag } from './table-row-drag'",
      "import { tableRowDrag, tableRowCursor } from './table-row-drag'")
    return source + '\n' + localColumn + '\n'
  }
  return source
}
