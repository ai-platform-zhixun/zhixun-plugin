import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withWordFiles} from '../scripts/word-web-files.mjs'
import {imageMime,wordAction} from '../src/web/word-files.ts'
import {javaArea} from '../src/web/java-area.ts'

test('only the active Word file can ask for a supported action',()=>{
 const msg={type:'zx-word:file',op:'open',id:'a.docx'}
 assert.equal(wordAction(msg,'a.docx',true),'open')
 for(const [data,key,active] of [[msg,'b.docx',true],[msg,'a.docx',false],[{...msg,op:'docs:open'},'a.docx',true],[{...msg,op:'image',path:'x'},'a.docx',true]]){
   assert.equal(wordAction(data,key,active),undefined)
 }
})
test('image bytes and extensions must agree',()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
 assert.equal(imageMime('a.PNG',png),'image/png')
 for(const [name,bytes] of [['a.jpg',png],['a.svg',png],['../a.png',png],['a.png',Buffer.from('text')]]){
  assert.throws(()=>imageMime(name,bytes))
 }
})
test('Java file lookup checks authorization, version and digest before returning bytes',async()=>{
 const id='f4bce842-5dcc-4318-8495-e121747dc510'
 const item={id,name:'sample.docx',version:2,digest:'wrong',bytes:4}
 const seen=[]
 const api=javaArea(async path=>{seen.push(path);return path==='area'?[item]:path.startsWith('area/reference')?{objectPath:'owned'}:Buffer.from('test')})
 await assert.rejects(api.fetchSource(id,2,()=>false))
 assert.equal(seen.length,0)
 await assert.rejects(api.fetchSource(id,1,()=>true))
 assert.deepEqual(seen,['area'])
 await assert.rejects(api.fetchSource(id,2,()=>true))
 assert.equal(seen.length,4)
})
test('KW anchors are unique and desktop fallback remains',()=>{
 for(const name of ['App.tsx','components/ribbon-tabs.tsx']){
  const file='/apps/docs/src/renderer/'+name
  const source=readFileSync(new URL('../engine'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const result=withWordFiles(file,source,(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,()=>b)})
  assert.match(result,/zxWordFile/)
  assert.match(result,name.startsWith('App')?/window.desktop.openDocx\(\)/:/window.desktop.pickImage\(\)/)
 }
})
