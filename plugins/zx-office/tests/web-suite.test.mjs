import test from 'node:test'
import assert from 'node:assert/strict'
import {materialChoices,outputName} from '../src/web/word-output.ts'
import {slidePicture,slideMediaQuery} from '../src/web/word-files.ts'
test('each editor can only read supported references, never its own target',()=>{
  const rows=['a.xlsx','b.docx','c.pptx','d.xlsx','e.png'].map((name,i)=>({key:String(i),areaId:String(i),version:1,bytes:8,name}))
  assert.deepEqual(materialChoices(rows,'0','sheets').map(r=>r.name),['d.xlsx'])
  assert.deepEqual(materialChoices(rows,'1','slides').map(r=>r.name),['c.pptx'])
  assert.equal(outputName('发言稿.PPTX','pdf'),'发言稿.pdf')
})
test('slide image channel accepts only a bounded inline image, never a file path',()=>{
  const op={slideIndex:0,naturalPx:{width:80,height:40},fitWidthPx:800,ext:'png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'}
  assert.equal(slidePicture([op]),true)
  for(const patch of [{path:'a'},{slideIndex:-1},{fitWidthPx:0},{ext:'svg'},{naturalPx:{width:5000,height:5000}}])
    assert.equal(slidePicture([{...op,...patch}]),false)
})

test('printer discovery in a Web slide preview never calls the native driver',async()=>{
  const {suiteWeb}=await import('../scripts/suite-web.mjs')
  const {readFile}=await import('node:fs/promises')
  const path=new URL('../engine/apps/slides/src/renderer/components/PrintDialog.tsx',import.meta.url)
  const source=suiteWeb(path.pathname,(await readFile(path,'utf8')).replaceAll('\r\n','\n'),(text,anchor,value)=>{
    assert.equal(text.split(anchor).length,2)
    return text.replace(anchor,value)
  })
  assert.doesNotMatch(source,/let alive = true\s*\(/)
  assert.match(source,/zxSuite\.browserPrint/)
})

test('Web PDF resolves a bundled slide font relative to the stylesheet',async()=>{
  const {suiteWeb}=await import('../scripts/suite-web.mjs')
  const {readFile}=await import('node:fs/promises')
  const {stripTypeScriptTypes}=await import('node:module')
  const path=new URL('../engine/apps/slides/src/renderer/export-fonts.ts',import.meta.url)
  const source=suiteWeb(path.pathname,(await readFile(path,'utf8')).replaceAll('\r\n','\n'),(text,anchor,value)=>{
    assert.equal(text.split(anchor).length,2)
    return text.replace(anchor,()=>value)
  })
  const seen=[]
  const getPropertyValue=key=>({'font-family':'Carlito',src:'url("./Carlito.ttf")'}[key]??'')
  const sheet={href:'https://office.test/slides/assets/base.css',cssRules:[
    {cssText:'@font-face',style:{getPropertyValue}}
  ]}
  const js=stripTypeScriptTypes(source.replace(/^import .*$/gm,'').replaceAll('export ',''))
  const collect=Function('document','fetch','zxSuite',js+'\nreturn collectExportFontCss')(
    {styleSheets:[sheet],baseURI:'https://office.test/slides/'},
    async url=>{seen.push(String(url));return new Response(new Uint8Array([1,2]))},
    {hosted:true})
  assert.match(await collect(['Carlito']),/data:font\/ttf;base64,AQI=/)
  assert.deepEqual(seen,['https://office.test/slides/assets/Carlito.ttf'])
})

test('preserve the exact slide image registry key without forwarding unrelated query parameters',()=>{
  const media='/__slidemedia://archive/83b2bc71-4786-4011-b38c-56b8913b79c6'
  const q=new URLSearchParams('mime=image%2Fsvg%2Bxml&token=private')
  assert.equal(slideMediaQuery(media,q),'?mime=image%2Fsvg%2Bxml')
  assert.equal(slideMediaQuery('/slides/',q),'')
  assert.equal(slideMediaQuery(media,new URLSearchParams('mime=image/png&mime=image/jpeg')),'')
  assert.equal(slideMediaQuery(media,new URLSearchParams('mime=text/html')),'')
})
