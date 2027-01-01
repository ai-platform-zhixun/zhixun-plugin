import {freeMindText,xmindParts} from '../src/map-text.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {outputName,pageRule,materialChoices,outputRoute} from '../src/web/word-output.ts'
import {withWordOutput} from '../scripts/word-output.mjs'
import {withOfficeSkills} from '../scripts/office-skills.mjs'
import {readFileSync} from 'node:fs'

test('the material picker can dismiss the owning skills menu before typing',()=>{
  const file='/packages/ui/src/AiSkillsMenu.tsx'
  const source=readFileSync(new URL('../engine'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const menu=withOfficeSkills(file,source,(code,a,b)=>{
    assert.equal(code.split(a).length,2,a)
    return code.replace(a,()=>b)
  })
  assert.ok(menu.includes('fileActions?.(close)'))
  assert.ok(menu.includes('const close = useCallback(() => setOpen(false)'))
})

test('export names strip paths, paper dimensions are bounded',()=>{
  assert.equal(outputName('C:\\草稿\\工作.docx','pdf'),'工作.pdf')
  assert.match(pageRule(1,794,1123),/794px 1123px/)
  for(const size of [0,-1,NaN,Infinity,50000])assert.throws(()=>pageRule(2,size,800))
})
test('materials exclude current, larger, non-doc and unversioned sources',()=>{
  const doc={key:'d',areaId:'a',version:1,name:'依据.docx',bytes:12}
  assert.deepEqual(materialChoices([doc,{...doc,key:'c'},{...doc,bytes:5000000},{...doc,name:'a.png'},{...doc,version:0}],'c'),
    [{id:'a',name:'依据.docx',version:1}])
})
test('editor POST is narrowly scoped',()=>{
  for(const route of ['/files','/exchange','/area/image','/save-as','/discard','/word/pdf/'])assert.equal(outputRoute(route),false)
  assert.ok(outputRoute('/word/pdf')&&outputRoute('/word/material'))
})
test('upstream adapters require exact anchors, native branches survive',()=>{
 for(const [file,marker] of [['/apps/docs/src/renderer/file-actions.ts','window.desktop.exportPdf'],['/apps/docs/src/renderer/components/PrintDialog.tsx','window.desktop.print'],['/apps/docs/src/renderer/components/Ribbon.tsx','onConvert(format)'],['/apps/docs/src/renderer/App.tsx','printDocImpl'],['/apps/shell/src/web/index.ts','serveEmbeddedFiles']]){
  const src=readFileSync(new URL('../engine'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const replace=(code,a,b)=>{assert.equal(code.split(a).length,2,a);return code.replace(a,()=>b)}
  const result=withWordOutput(file,src,replace)
  assert.ok(result.includes(marker)&&result.includes('zxOutput'))
  assert.throws(()=>withWordOutput(file,'',replace))
 }
})


test('map formats preserve hidden descendants and escape XML',()=>{
  const tree={label:'A & B',children:[{label:'<范围>',children:[{label:'交付'}]}]}
  assert.match(freeMindText(tree),/A &amp; B.*&lt;范围&gt;.*交付/)
  let id=0
  const files=xmindParts(tree,'down',()=>String(++id))
  const [sheet]=JSON.parse(files['content.json'])
  assert.equal(sheet.rootTopic.children.attached[0].children.attached[0].title,'交付')
  assert.equal(sheet.id,JSON.parse(files['metadata.json']).activeSheetId)
  assert.ok(JSON.parse(files['manifest.json'])['file-entries']['content.json'])
})
