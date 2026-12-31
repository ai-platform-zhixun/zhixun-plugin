import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { withWordTableCursors } from '../scripts/word-table-cursors.mjs'

const requireEngine = createRequire(new URL('../engine/package.json', import.meta.url))
const { JSDOM } = requireEngine('jsdom')
const { Plugin, PluginKey, EditorState } = requireEngine('prosemirror-state')
const { Decoration, DecorationSet } = requireEngine('prosemirror-view')
const { Schema } = requireEngine('prosemirror-model')
const { columnResizing, columnResizingPluginKey, tableNodes } = requireEngine('prosemirror-tables')
const read = name => readFileSync(new URL('../engine/apps/docs/src/renderer/' + name, import.meta.url), 'utf8').replaceAll('\r\n','\n')
const patch = (name, input=read(name)) => withWordTableCursors('/apps/docs/src/renderer/' + name,input,(s,a,b)=>{
  assert.equal(s.split(a).length,2,'hook changed: '+a)
  return s.replace(a,()=>b)
})
const rowFile='editor/table-row-drag.ts'
const ext='editor/extensions.ts'

test('only Word hit cells own cursors and handle positioning, upstream changes stop the build',()=>{
  const css=patch('styles.css')
  assert.doesNotMatch(css,/\.resize-cursor|\.row-resize-cursor/)
  assert.match(css,/\.zx-column-anchor\s*\{\s*position: relative/)
  assert.match(css,/\.zx-row-cursor/)
  assert.doesNotMatch(patch(rowFile),/view.dom.classList.toggle\(CURSOR_CLASS/)
  assert.ok(patch(ext).includes('tableRowCursor(),'))
  for(const [file,token] of [['styles.css','.doc-page.resize-cursor'],[ext,'lastColumnResizable: true'],[rowFile,'view.dom.classList.toggle(CURSOR_CLASS, armed)']]){
    assert.throws(()=>patch(file,read(file).replace(token,'changed')),/hook changed/)
  }
  assert.equal(withWordTableCursors('/apps/sheets/src/renderer/styles.css','untouched'),'untouched')
})

test('row sizing takes precedence over cross-cell text selection, and a grid commits only once',()=>{
  const selection=patch('editor/cross-cell-drag.ts')
  const guard=selection.indexOf('if (view.editable && rowBorderAt(view, mouse)) return false')
  assert.ok(guard>0 && guard<selection.indexOf('const anchorCell = cellFromTarget'))
  const column=patch('editor/table-column-drag.ts')
  assert.match(column,/setDragging: \{ startX, startWidth: start\[grid.col\], zxGrid: true/)
  assert.match(column,/setTableGridAtCell\(cellPos, fitColumnWidths\(current, new Map\(\), maxWidth\)\)/)
  assert.match(patch(ext),/'zxGrid' in resizeState.dragging/)
  assert.match(patch(ext),/constrainTableWidthAtCell\(handle, maxWidth\)/)
})

test('activate only used table styles in source order, including dark and later styles',()=>{
  const dom=new JSDOM('<style></style><table data-tbl-style="B"></table>')
  const {document,CustomEvent}=dom.window
  const el=document.querySelector('style')
  const app=patch('App.tsx')
  const body=app.slice(app.indexOf('function bindWordTableStyles('),app.indexOf('// end bindWordTableStyles'))
  const bind=runInNewContext(stripTypeScriptTypes(body)+'\nbindWordTableStyles',{document})
  const css='p{}\n/*zx-t:65*/.A{}\n/*zx-t:66*/.B{}\n@media screen {\n/*zx-t:65*/.darkA{}\n}\n.end{}'
  const dispose=bind(el,css)
  assert.equal(el.textContent,'p{}\n/*zx-t:66*/.B{}\n@media screen {\n}\n.end{}')
  const emit=id=>document.dispatchEvent(new CustomEvent('zx-word-table-style',{detail:id}))
  emit('A')
  assert.equal(el.textContent,css)
  dispose()
  const next=bind(el,css)
  emit('unrelated')
  assert.ok(!el.textContent.includes('.A{}'))
  next();emit('A')
  assert.ok(!el.textContent.includes('.A{}'))
  assert.ok(patch('doc-style-css.ts').includes('/*zx-t:'))
  assert.ok(patch(ext).includes('zx-word-table-style'))
  dom.window.close()
})

test('real table plugin keeps column handles for merged cells and leaves unrelated tables alone',t=>{
  const dom=new JSDOM('<body></body>')
  const original=globalThis.document
  globalThis.document=dom.window.document
  t.after(()=>{dom.window.close();if(original)globalThis.document=original;else delete globalThis.document})
  const s=patch(ext)
  const code=s.slice(s.indexOf('function localColumnResizing('),s.indexOf('// end localColumnResizing'))
  const plugin=runInNewContext(stripTypeScriptTypes(code)+'\nlocalColumnResizing()', {columnResizing, DecorationSet,Decoration})
  const schema=new Schema({nodes:{doc:{content:'table+'},text:{},paragraph:{content:'text*'},...tableNodes({tableGroup:'block',cellContent:'paragraph+'})}})
  const cell=(rowspan=1)=>schema.node('table_cell',{rowspan},[schema.node('paragraph')])
  const table=schema.node('table',null,[schema.node('table_row',null,[cell(2),cell()]),schema.node('table_row',null,[cell()])])
  let state=EditorState.create({doc:schema.node('doc',null,[table,table]),plugins:[plugin]})
  const update=meta=>{state=state.apply(state.tr.setMeta(columnResizingPluginKey,meta))}
  assert.equal(plugin.props.attributes,undefined)
  update({setHandle:2})
  for(const dragging of [false,true]){
    if(dragging)update({setDragging:{startX:20,startWidth:70}})
    const decorations=plugin.props.decorations.call(plugin,state).find()
    assert.equal(decorations.filter(d=>d.from===d.to).length,1)
    const anchors=decorations.filter(d=>d.type.attrs?.class==='zx-column-anchor')
    assert.deepEqual(anchors.map(d=>d.from),[2])
    assert.ok(decorations.every(d=>d.to<table.nodeSize))
    assert.equal(decorations.some(d=>d.type.attrs?.class==='column-resize-dragging'),dragging)
  }
  update({setHandle:-1})
  assert.equal(plugin.props.decorations.call(plugin,state),undefined)
})

test('row feedback follows the hovered cell once, clears on leave and never edits text',()=>{
  const dom=new JSDOM('<div><table><tbody><tr><td>甲</td><td>乙</td></tr></tbody></table></div>')
  try{
    const s=patch(rowFile)
    const code=s.slice(s.indexOf('const rowCursorKey ='),s.indexOf('// end tableRowCursor')).replace('export function','function')
    let live=false, hits=0, editable=true
    const plugin=runInNewContext(stripTypeScriptTypes(code)+'\ntableRowCursor()',{
      Plugin,PluginKey,Decoration,DecorationSet,Element:dom.window.Element,columnHandleLive:()=>live,rowBorderAt:()=>true
    })
    const schema=new Schema({nodes:{doc:{content:'cell+'},cell:{content:'text*'},text:{}}})
    const doc=schema.node('doc',null,['甲','乙'].map(x=>schema.node('cell',null,[schema.text(x)])))
    const cells=Array.from(dom.window.document.querySelectorAll('td'))
    const view={dom:dom.window.document.querySelector('div'),get editable(){return editable},
      state:EditorState.create({doc,plugins:[plugin]}),posAtDOM:c=>cells.indexOf(c)*3+1,
      nodeDOM:pos=>cells[pos/3],dispatch(tr){assert.equal(tr.docChanged,false);hits++;this.state=this.state.apply(tr)}}
    const binding=plugin.spec.view(view)
    const move=i=>cells[i].dispatchEvent(new dom.window.MouseEvent('mousemove',{bubbles:true}))
    const active=()=>plugin.props.decorations.call(plugin,view.state).find().map(d=>d.from)
    move(0);move(0);assert.equal(hits,1);assert.deepEqual(active(),[0])
    move(1);assert.deepEqual(active(),[3])
    live=true;move(1);assert.deepEqual(active(),[])
    live=false;editable=false;move(0);assert.deepEqual(active(),[])
    editable=true;move(0);view.dom.dispatchEvent(new dom.window.MouseEvent('mouseleave'));assert.deepEqual(active(),[])
    binding.destroy();move(0);assert.deepEqual(active(),[])
    assert.equal(view.state.doc,doc)
  }finally{dom.window.close()}
})
