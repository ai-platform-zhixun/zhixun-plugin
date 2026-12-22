import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks,stripTypeScriptTypes} from 'node:module'
import {pathToFileURL} from 'node:url'
import {kwSource} from '../scripts/dev-paths.mjs'

// Exercise the engine source on Windows and Linux without a platform-specific
// bundler in the test process. The installed browser test exercises its bundle.
const pkg=pathToFileURL(kwSource('packages/')).href
const source=`
  export {docxToText} from '${pkg}file-parse/src/docx.ts'
  export {pptxToText} from '${pkg}file-parse/src/pptx.ts'
  export {assertZipInflatesWithinLimits} from '${pkg}zip-gate/src/index.ts'
`
const parser='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
const hook=registerHooks({resolve(name,context,next){
  if(name==='zx:slide-parser')return {shortCircuit:true,url:parser}
  if(context.parentURL?.startsWith(pkg)){
    if(name==='@genoffice/docx-engine')return next(pkg+'docx-engine/src/zip-load.ts',context)
    if(['./byte-stream','./ooxml-normalize','./opc'].includes(name))return next(name+'.ts',context)
  }
  return next(name,context)
},load(url,context,next){
  if(!url.startsWith(pkg)||!url.endsWith('.ts'))return next(url,context)
  return {shortCircuit:true,format:'module',source:stripTypeScriptTypes(readFileSync(new URL(url),'utf8'),{mode:'transform'})}
}})
const {SlideMaterials}=await import('../src/slide-materials.ts').finally(()=>hook.deregister())
const file=(body,name='说明.txt')=>new File([body],name)
const paths=cards=>cards.map(card=>card.path)

test('slides only exposes sent material by session id and bounded page',async()=>{
  const session=new SlideMaterials()
  const cards=await session.add([file('A'.repeat(25000)),file('A'.repeat(25000),'副本.txt')])
  assert.equal(cards.length,1)
  const [{path}]=cards
  assert.ok(!JSON.stringify(cards).includes('AAAA'))
  assert.equal(session.read(path,0,24000,[]).ok,false)
  for(const invalid of ['说明.txt','/tmp/说明.txt','',path+'x']){
    assert.equal(session.read(invalid,0,24000,paths(cards)).ok,false)
  }
  for(const n of [-1,0.5,NaN,Infinity])assert.equal(session.read(path,n,24000,paths(cards)).ok,false)
  const start=session.read(path,0,999999,paths(cards))
  assert.equal(start.totalChars,25000)
  assert.equal(start.text.length,24000)
  assert.equal(session.read(path,24000,24000,paths(cards)).text.length,1000)
  session.remove(path)
  assert.equal(session.read(path,0,1,paths(cards)).ok,false)
  const again=await session.add([file('A'.repeat(25000))])
  assert.notEqual(again[0].path,path)
  session.clear()
  assert.equal(session.read(again[0].path,0,1,paths(again)).ok,false)
})

test('failed batch commits no text, pending work cannot cross a reset',async()=>{
  const session=new SlideMaterials()
  await assert.rejects(session.add([file('first'),file('bad','bad.pptx')]))
  await assert.rejects(session.add([file('first'),file(Buffer.from([255]),'alien.txt')]))
  assert.equal((await session.add([file('first')])).length,1)
  const awaiting=session.add([file('stale')])
  session.clear()
  assert.deepEqual(await awaiting,[])
  assert.equal((await session.add([file('stale')])).length,1)
  await assert.rejects(session.add(Array.from({length:12},(_,i)=>file(String(i)))))
  await assert.rejects(session.add([file('x'.repeat(120001))]))
  assert.equal((await session.add([file('0')])).length,1)
})

test('PPTX uses the engine reader, preserves slide text and notes, rejects the current file',async()=>{
  const {presentation}=await import('./slide-sample.mjs')
  const session=new SlideMaterials('当前.pptx')
  await assert.rejects(session.add([file(presentation(),'当前.pptx')]),/当前/)
  await assert.rejects(session.add([file('bad','损坏.pptx')]))
  await assert.rejects(session.add([file(presentation(2100000),'大部件.pptx')]))
  const cards=await session.add([file(presentation(),'示例.pptx'),file('# 资料','标题.md')])
  assert.equal(cards.length,2)
  const text=session.read(cards[0].path,0,24000,paths(cards)).text
  assert.match(text,/## Slide 1[\s\S]*LocalSlideTitle[\s\S]*### Notes[\s\S]*LocalSlideNote/)
  assert.equal(session.read(cards[1].path,0,24000,paths(cards)).text,'# 资料')
})

test('PPT UTF-8 text keeps punctuation, numbers and separators intact',async()=>{
  const materials=new SlideMaterials()
  const examples={'rows.csv':'部门,编码\n示例,0012','unit.tsv':'数值\t1.50','data.json':'{"id":"0012"}','manual.markdown':'# 原文'}
  const cards=await materials.add(Object.entries(examples).map(([name,text])=>file(text,name)))
  assert.equal(cards.length,Object.keys(examples).length)
  for(const card of cards){
    assert.equal(materials.read(card.path,0,24000,paths(cards)).text,examples[card.name])
  }
})

test('removal during a pending read cannot re-enable the removed material',async()=>{
  const session=new SlideMaterials()
  const [card]=await session.add([file('旧材料')])
  const pending=session.add([file('新材料')])
  session.remove(card.path)
  assert.deepEqual(await pending,[])
  assert.equal(session.read(card.path,0,24000,[card.path]).ok,false)
})
