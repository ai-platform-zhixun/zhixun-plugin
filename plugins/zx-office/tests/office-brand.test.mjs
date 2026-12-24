import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

test('the Word empty state never overwrites the branded title with the upstream name',async()=>{
  const {brandWordTitle}=await import('../scripts/office-brand.mjs')
  const code="document.title = doc ? doc.fileName : 'GenOffice Docs'"
  assert.equal(brandWordTitle(code),"document.title = doc ? doc.fileName : '智询文档'")
  assert.throws(()=>brandWordTitle(code+code))
  assert.throws(()=>brandWordTitle('document.title = doc.fileName'))
})

test('a decodable but different embedded logo fails package verification',async()=>{
  const {verifyOfficeMark}=await import('../scripts/office-brand.mjs')
  const png=await readFile(new URL('../src/assets/brand.png',import.meta.url))
  const prefix='data:image/png;base64,'
  verifyOfficeMark(prefix+png.toString('base64'))
  assert.throws(()=>verifyOfficeMark(prefix+'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))
})

test('Office home uses the approved local Zhixun mark shared with the editors',async()=>{
  const home=await readFile(new URL('../src/home.tsx',import.meta.url),'utf8')
  const asset=home.match(/import brandIcon from ['"]([^'"]+)['"]/)?.[1]
  assert.equal(asset,'./assets/brand.png')
  const png=await readFile(new URL('../src/'+asset,import.meta.url))
  assert.equal(createHash('sha256').update(png).digest('hex'),'737f558a8ffeac9d1e6364a817db323a55cb1336324f80e8f1e65162b44271be')
  assert.match(home,/className="zx-brand" src=\{brandIcon\}/)
})

test('Office changes only the page title and rejects a missing or ambiguous upstream hook',async()=>{
  const {brandPage}=await import('../scripts/office-brand.mjs')
  for(const [app,from,to] of [['docs','GenOffice Docs','智询文档'],['sheets','GenOffice Sheets','智询表格'],['slides','GenOffice Slides','智询演示'],['shell','GenOffice','智询']]){
    const input='<title>'+from+'</title><p>'+from+'</p>'
    assert.equal(brandPage(app,input),'<title>'+to+'</title><p>'+from+'</p>')
    assert.throws(()=>brandPage(app,input+input))
    assert.throws(()=>brandPage(app,'<title>Changed</title>'))
  }
})
