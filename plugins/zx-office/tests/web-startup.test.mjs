import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {requireKw} from '../scripts/dev-paths.mjs'
const src=readFileSync(new URL('../src/client.tsx',import.meta.url),'utf8')
const {code}=requireKw('esbuild').transformSync(src.slice(src.indexOf('export class OfficeView'),src.indexOf('export function apply(')),{loader:'ts',format:'esm'})
const {OfficeView}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))

test('late ready after a timeout must match this frame and file, and never override disconnect',async t=>{
  const oldWindow=global.window,oldDoc=global.document
  let receive
  global.window={addEventListener:(_,fn)=>{receive=fn},setTimeout:fn=>setTimeout(fn,0)}
  global.document={createElement:()=>({contentWindow:{}})}
  t.after(()=>{global.window=oldWindow;global.document=oldDoc})
  const view=new OfficeView('sheets',{})
  view.url='https://editor.example.test/sheets/'
  view.file={key:'active.xlsx',name:'book.xlsx'}
  await assert.rejects(view.ensure(),error=>{view.problem=error.message;return true})
  const send=(path,source=view.frame.contentWindow,origin=new URL(view.url).origin,type='zx-office')=>
    receive({source,origin,data:{type,state:{path,ready:true,dirty:true}}})
  const path='/office/active.xlsx'
  send('/office/old.xlsx')
  send(path,{})
  send(path,undefined,'https://other.example.test')
  assert.ok(view.problem)
  assert.equal(view.state.ready,false)
  send(path)
  assert.equal(view.problem,'')
  assert.equal(view.state.ready,true)
  assert.equal(view.state.dirty,true)
  send(path,undefined,undefined,'genoffice:disconnected')
  send(path)
  assert.ok(view.problem)
  assert.equal(view.state.ready,false)
})
