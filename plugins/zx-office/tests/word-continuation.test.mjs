import test from 'node:test'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {wireAnchor,anchorModel,editAnchor,applyAnchor} from '../src/word-anchor.ts'
import {withWordContinuation} from '../scripts/word-continuation.mjs'

const drawing='<w:r><mc:AlternateContent><mc:Choice><w:drawing><wp:anchor><w:txbxContent><w:p><w:r><w:t>同名</w:t></w:r></w:p></w:txbxContent></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict/></mc:Fallback></mc:AlternateContent></w:r>'
const picture='<w:r><w:drawing><wp:anchor><pic:pic/></wp:anchor></w:drawing></w:r>'
const xml='<w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+drawing+picture+'<w:r><w:t>同名</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>正文&amp;🌷</w:t></w:r></w:p>'
const runs=[{text:'同名',font:'宋体'},{text:'正文&🌷',bold:true}]
test('edit across formatted runs without rewriting either drawing, the fallback or the suffix',()=>{
 const model=anchorModel(xml,runs)
 assert.ok(model)
 assert.equal(applyAnchor(xml,model),xml)
 const changed=editAnchor(model,'同样的文&🌷')
 assert.equal(applyAnchor(xml,changed),xml.replace('<w:t>同名</w:t></w:r><w:r><w:rPr>','<w:t>同样的</w:t></w:r><w:r><w:rPr>').replace('正文&amp;','文&amp;'))
 assert.equal(changed.runs[1].bold,true)
 assert.equal(applyAnchor(xml,model),xml)
 const next=editAnchor(changed,' 同样的文<&🌸')
 assert.ok(applyAnchor(xml,next).includes('xml:space="preserve"> 同样的'))
 assert.ok(applyAnchor(xml,next).includes('文&lt;&amp;🌸'))
 assert.throws(()=>applyAnchor(xml.replace('正文','改动'),next))
})
test('leave fields, tracked edits, inline resources and ambiguous projections protected',()=>{
 for(const item of ['<w:fldChar/>','<w:ins/>','<w:tab/>','<w:footnoteReference/>','<w:drawing><wp:inline/></w:drawing>']){
  assert.equal(anchorModel(xml.replace('正文&amp;🌷</w:t>','正文&amp;🌷</w:t>'+item),runs),null)
 }
 assert.equal(anchorModel(xml,[{text:'different'}]),null)
 assert.equal(anchorModel(xml.replace(drawing+picture,''),runs),null)
})
test('guard all upstream hook sites and exercise the actual block insertion transaction',()=>{
 for(const file of ['editor/extensions.ts','editor/convert.ts','ai/protocol.ts']){
  const path='/apps/docs/src/renderer/'+file
  const src=readFileSync(new URL('../engine'+path,import.meta.url),'utf8').replaceAll('\r','')
  const out=withWordContinuation(path,src,(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)})
  assert.notEqual(out,src)
  if(file!=='ai/protocol.ts')continue
  assert.match(out,/zxBodyCaret\(tr,/)
  const caret=Function('TextSelection','zxHosted',stripTypeScriptTypes(out.slice(out.indexOf('function zxBodyCaret('),out.indexOf('/* zx-caret-end */')))+'\nreturn zxBodyCaret')
  const tr={doc:{resolve:pos=>({parent:{isTextblock:true},pos})},setSelection(n){this.position=n;return this},setStoredMarks(m){this.marks=m}}
  for(const on of [false,true]){
    caret({create:(doc,pos)=>pos},on)(tr,36)
    assert.equal(tr.position,on?35:undefined)
  }
  assert.equal(tr.marks,null)
  tr.doc.resolve=()=>({parent:{isTextblock:false}})
  caret({create:()=>1},true)(tr,28)
  assert.equal(tr.position,35)
 }
})

test('commit preserves nonbreaking spaces, respects IME and releases listeners',()=>{
  const line=Object.assign(new EventTarget(),{textContent:'同名正文\u00a0&🌷',dataset:{},style:{}})
  const dom={querySelector:()=>line}
  const doc=xml.replace('正文&amp;', '正文\u00a0&amp;')
  let current=anchorModel(doc,[{text:line.textContent}]),count=0,allowed=true
  const win=new EventTarget()
  const old=globalThis.window
  globalThis.window=win
  try{
    const view=wireAnchor(dom,()=>current,()=>allowed,m=>{count++;current=m},()=>{})
    win.dispatchEvent(new Event('ai-docs-commit-tables'))
    assert.equal(count,0)
    line.dispatchEvent(new Event('compositionstart'))
    line.textContent+='甲'
    line.dispatchEvent(new Event('input'))
    assert.equal(count,0)
    line.dispatchEvent(new Event('compositionend'))
    assert.equal(count,1)
    assert.equal(applyAnchor(doc,current),doc.replace('🌷','🌷甲'))
    allowed=false
    view.setEditable(true)
    assert.equal(line.contentEditable,'false')
    view.cleanup()
    allowed=true
    line.textContent+='乙'
    line.dispatchEvent(new Event('input'))
    win.dispatchEvent(new Event('ai-docs-commit-tables'))
    assert.equal(count,1)
  }finally{
    if(old===undefined)delete globalThis.window
    else globalThis.window=old
  }
})
