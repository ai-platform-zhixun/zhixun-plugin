import {test} from 'node:test'
import assert from 'node:assert/strict'
import {requireKw} from '../scripts/dev-paths.mjs'
import {previewBytes} from '../src/read-only.ts'
const {zipSync}=requireKw('fflate')
const zip=requireKw('yauzl')
const packed=items=>Buffer.from(zipSync(Object.fromEntries(Object.entries(items).map(([name,text])=>[name,Buffer.from(text)]))))
const preview=(kind,items)=>previewBytes(packed(items),kind,zip)

test('only bounded document parts are exposed, in numeric order',async()=>{
  const items={
    'word/document.xml':'<doc/>','word/embeddings/data':'private','word/footer1.xml':'ignored',
    'ppt/slides/slide10.xml':'ten','ppt/slides/slide2.xml':'two','ppt/notesSlides/notesSlide2.xml':'secret',
    'xl/worksheets/sheet3.xml':'sheet','xl/sharedStrings.xml':'strings','xl/externalLinks/externalLink1.xml':'ignored'
  }
  assert.deepEqual(await preview('docs',items),[{name:'word/document.xml',xml:'<doc/>'}])
  assert.deepEqual((await preview('slides',items)).map(p=>p.xml),['two','ten'])
  assert.deepEqual((await preview('sheets',items)).map(p=>p.xml),['strings','sheet'])
})

test('reject unsupported, invalid or oversized preview members',async()=>{
  for(const xml of ['<!DOCTYPE x><doc/>','<!ENTITY data "a">','x'.repeat(4*1024*1024+1)])
    await assert.rejects(preview('docs',{'word/document.xml':xml}),/无法只读预览/)
  await assert.rejects(preview('docs',{'word/footer1.xml':'hidden'}),/无法只读预览/)
  await assert.rejects(previewBytes(Buffer.from('bad'),'docs',zip),/无法只读预览/)
  const pages=Object.fromEntries(Array.from({length:101},(_,i)=>['ppt/slides/slide'+i+'.xml','<p/>']))
  await assert.rejects(preview('slides',pages),/无法只读预览/)
})
