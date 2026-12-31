import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { withWordTableGrid } from '../scripts/word-table-grid.mjs'
import { withWordTableCursors } from '../scripts/word-table-cursors.mjs'

const dep = createRequire(new URL('../engine/package.json', import.meta.url))
const { Schema, Fragment, Slice, DOMSerializer } = dep('prosemirror-model')
const { EditorState, TextSelection } = dep('prosemirror-state')
const { Step, StepResult } = dep('prosemirror-transform')
const { history, undo, redo } = dep('prosemirror-history')
const { tableNodes, TableMap, CellSelection } = dep('prosemirror-tables')
const { JSDOM } = dep('jsdom')
const read = file => readFileSync(new URL('../engine/apps/docs/src/renderer/editor/'+file, import.meta.url),'utf8').replaceAll('\r\n','\n')
const patch = (file, input = read(file)) => {
  const path='/apps/docs/src/renderer/editor/'+file
  const replace=(s,a,b)=>{
    assert.equal(s.split(a).length,2,'hook changed: '+a)
    return s.replace(a,()=>b)
  }
  return withWordTableGrid(path,withWordTableCursors(path,input,replace),replace)
}
const tables = tableNodes({tableGroup:'block',cellContent:'paragraph+'})
tables.table.attrs = Object.fromEntries(['widthPx','widthPct','colWidthsPct','tblAutoFit','tblAutoFitEdited','raw'].map(k=>[k,{default:null}]))
const schema = new Schema({nodes:{doc:{content:'block+'},text:{group:'inline'},paragraph:{group:'block',content:'text*'},...tables}})
const n = schema.node.bind(schema)
const cell = (s,attrs={})=>n('table_cell',attrs,n('paragraph',null,schema.text(s)))
const doc = n('doc',null,n('table',{tblAutoFit:'window',widthPct:95,raw:'keep'},[
  n('table_row',null,[cell('A',{rowspan:2}),cell('B',{colspan:2})]),
  n('table_row',null,[cell('C'),cell('D')]),
]))
const compile = (src,ctx)=>runInNewContext(stripTypeScriptTypes(src,{mode:'transform'}),ctx)
const grid = compile(patch('table-sizing.ts').replace(/^import .*$/gm,'').replace(/^export /gm,'')+'\nsetTableGridAtCell',
  {TableMap,ZxStep:Step,ZxResult:StepResult,ZxSlice:Slice,ZxFragment:Fragment})

test('one position-preserving step matches merged cell slots, survives JSON, undo and redo',()=>{
  const map=TableMap.get(doc.firstChild)
  for(const selection of [TextSelection.create(doc,4),CellSelection.create(doc,2,1+map.map[5])]){
    let state=EditorState.create({doc,selection,plugins:[history()]})
    const dispatch=tr=>{state=state.apply(tr)}
    assert.equal(grid(2,[90,NaN,160])(state,dispatch),false)
    assert.equal(grid(2,[90,110,160])(state,tr=>{
      assert.equal(tr.steps.length,1)
      const step=Step.fromJSON(schema,JSON.parse(JSON.stringify(tr.steps[0])))
      assert.ok(step.apply(doc).doc.eq(tr.doc))
      assert.ok(step.invert(doc).apply(tr.doc).doc.eq(doc))
      assert.equal(step.apply(n('doc',null,n('paragraph'))).doc,null)
      assert.equal(tr.mapping.map(4),4)
      dispatch(tr)
    }),true)
    const after=state.doc
    assert.ok(state.selection.eq(selection))
    assert.equal(after.firstChild.attrs.raw,'keep')
    assert.equal(after.firstChild.attrs.tblAutoFit,'fixed')
    assert.equal(after.firstChild.attrs.widthPx,360)
    assert.equal(after.firstChild.attrs.widthPct,null)
    assert.equal(after.textContent,'ABCD')
    assert.deepEqual(JSON.parse(JSON.stringify(after.toJSON())).content[0].content.flatMap(r=>r.content.map(c=>c.attrs.colwidth)),[[90],[110,160],[110],[160]])
    assert.equal(undo(state,dispatch),true)
    assert.ok(state.doc.eq(doc))
    assert.equal(redo(state,dispatch),true)
    assert.ok(state.doc.eq(after))
  }
})

test('reuse cell contents only for width changes and stop on upstream drift',()=>{
  const source=patch('extensions.ts')
  const {window}=new JSDOM()
  try {
    const view=compile(source.slice(source.indexOf('function zxGridCell('),source.indexOf('export const DocTableCell ='))+'\nzxGridCell',
      {DOMSerializer,document:window.document})
    const node=cell('A')
    const v=view({node})
    const content=v.contentDOM.appendChild(window.document.createElement('p'))
    assert.equal(v.update(cell('A',{colwidth:[125]})),true)
    assert.equal(v.dom.style.width,'125px')
    assert.equal(v.dom.getAttribute('data-colwidth'),'125')
    assert.ok(v.contentDOM.contains(content))
    assert.equal(v.update(node),true)
    assert.equal(v.dom.style.width,'')
    assert.equal(v.update(cell('A',{rowspan:2})),false)
  } finally { window.close() }
  assert.ok(patch('table-row-drag.ts').includes('rowChromePx(tr, twips,'))
  assert.ok(patch('table-column-drag.ts').includes('tr => view.dispatch(tr.setMeta(columnResizingPluginKey'))
  for(const [file,token] of [['table-sizing.ts','target, rounded'],['extensions.ts',"tableCellSpec('th', node)"],['table-row-drag.ts','commit(twips, false)']]){
    assert.throws(()=>patch(file,read(file).replace(token,'changed')),/hook changed/)
  }
  assert.equal(withWordTableGrid('/apps/sheets/src/renderer/editor/extensions.ts','ok'),'ok')
})

test('100 merged rows match the native grid and an inverse preserves later edits',()=>{
  const original=compile(read('table-sizing.ts').replace(/^import .*$/gm,'').replace(/^export /gm,'')+'\nsetTableGridAtCell',{TableMap})
  const rows=Array.from({length:50},()=>[doc.firstChild.child(0),doc.firstChild.child(1)]).flat()
  const large=n('doc',null,n('table',doc.firstChild.attrs,rows))
  const state=EditorState.create({doc:large})
  const run=command=>{
    let result
    assert.equal(command(2,[99.999,93.32,160])(state,tr=>{result=tr}),true)
    return result
  }
  const native=run(original)
  assert.equal(native.steps.length,201)
  const batch=run(grid)
  assert.equal(batch.steps.length,1)
  assert.ok(batch.doc.eq(native.doc))
  const inverse=batch.steps[0].invert(large)
  const edited=state.apply(batch).tr.insertText('keep',4)
  assert.ok(inverse.map(edited.mapping).apply(edited.doc).doc.eq(state.tr.insertText('keep',4).doc))
  assert.equal(inverse.map(state.tr.delete(0,large.content.size).mapping),null)
  assert.equal(inverse.apply(doc).doc,null)
})

test('handle widgets survive pagination only while the doc, handle and drag state match',t=>{
  const {window}=new JSDOM()
  const saved=globalThis.document
  globalThis.document=window.document
  t.after(()=>{window.close();if(saved)globalThis.document=saved;else delete globalThis.document})
  const { columnResizing, columnResizingPluginKey }=dep('prosemirror-tables')
  const { DecorationSet, Decoration }=dep('prosemirror-view')
  const s=patch('extensions.ts')
  const src=s.slice(s.indexOf('function localColumnResizing('),s.indexOf('// end localColumnResizing'))
  const plugin=compile(src+'\nlocalColumnResizing()',{columnResizing,columnResizingPluginKey,DecorationSet,Decoration})
  let state=EditorState.create({doc,plugins:[plugin]})
  const handles=()=>plugin.props.decorations.call(plugin,state)
  const meta=value=>{state=state.apply(state.tr.setMeta(columnResizingPluginKey,value))}
  meta({setHandle:2})
  const first=handles()
  state=state.apply(state.tr.setMeta('layout',true))
  assert.equal(handles(),first)
  meta({setDragging:{startX:5,startWidth:20}})
  const moving=handles()
  assert.notEqual(moving,first)
  meta({setDragging:null})
  assert.notEqual(handles(),moving)
  const stopped=handles()
  state=state.apply(state.tr.insertText('edit',4))
  assert.notEqual(handles(),stopped)
  const changed=handles()
  meta({setHandle:2+doc.firstChild.firstChild.firstChild.nodeSize+4})
  assert.notEqual(handles(),changed)
  meta({setHandle:-1})
  assert.equal(handles(),undefined)
})

test('resize, merge, undo twice, redo twice and split preserve cell text and widths',()=>{
  const { mergeCells, splitCell, tableEditing }=dep('prosemirror-tables')
  const map=TableMap.get(doc.firstChild)
  const selection=CellSelection.create(doc,1+map.map[4],1+map.map[5])
  let state=EditorState.create({doc,selection,plugins:[history(),tableEditing({allowTableNodeSelection:true})]})
  const dispatch=tr=>{state=state.apply(tr)}
  assert.ok(grid(2,[90,110,160])(state,dispatch))
  const sized=state.doc
  assert.ok(mergeCells(state,dispatch))
  const merged=state.doc
  assert.equal(merged.textContent,'ABCD')
  assert.equal(merged.firstChild.lastChild.childCount,1)
  assert.equal(merged.firstChild.lastChild.firstChild.attrs.colspan,2)
  for(const [command,expected] of [[undo,sized],[undo,doc],[redo,sized],[redo,merged]]){
    assert.ok(command(state,dispatch))
    assert.ok(state.doc.eq(expected))
  }
  assert.ok(splitCell(state,dispatch))
  assert.equal(state.doc.textContent,'ABCD')
  assert.equal(state.doc.firstChild.lastChild.childCount,2)
  assert.equal(state.doc.firstChild.lastChild.child(0).attrs.colwidth[0],110)
  assert.equal(state.doc.firstChild.lastChild.child(1).attrs.colwidth[0],160)
})
