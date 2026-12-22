import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {catalog,chooseFile,grantCopy,grantHistory,noteRecent,resolveFile} from '../src/catalog.ts'

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'zx-catalog-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const put=(name,rows)=>writeFileSync(join(root,name),JSON.stringify(rows))
  put('recent.json',['C:\\a\\same.docx','C:\\b\\same.docx','c:\\A\\SAME.docx',null,'bad','https://example.invalid/x.docx'])
  put('slides-recent.json',['D:\\t\\slides.PPTX'])
  put('zx-sheets-recent.json',['C:\\book.xlsx','\\\\server\\books\\item.xlsx'])
  return root
}

test('merge preserves same-named files in different folders, filters unknown paths and orders later visits',t=>{
  const root=fixture(t)
  const list=catalog(root)
  assert.deepEqual(list.map(r=>r.name),['same.docx','book.xlsx','slides.PPTX','same.docx'])
  assert.notEqual(list[0].key,list[3].key)
  assert.equal(list[0].visitedAt,undefined)
  assert.equal(resolveFile(root,'docs',list[3].key),'C:\\b\\same.docx')
  noteRecent(root,'d:\\t\\slides.pptx')
  noteRecent(root,'C:\\B\\Same.docx')
  assert.ok(catalog(root)[0].visitedAt>0)
  assert.equal(catalog(root)[1].visitedAt,undefined)
  assert.deepEqual(catalog(root).slice(0,2).map(r=>r.key),[list[3].key,list[2].key])
  assert.throws(()=>resolveFile(root,'slides',list[1].key))
  writeFileSync(join(root,'slides-recent.json'),'{broken')
  assert.equal(catalog(root).length,3)
  assert.throws(()=>resolveFile(root,'slides',list[2].key))
})

test('history and delivery grants for the same editor remain independent and single-use',t=>{
  const root=fixture(t)
  const file=join(root,'deliveries','a'.repeat(64),'copy.xlsx')
  mkdirSync(join(root,'deliveries'),{recursive:true})
  const history=grantHistory(root,'sheets','C:\\reports\\original.xlsx')
  const copy=grantCopy(root,'sheets',file)
  assert.equal(resolveFile(root,'sheets',copy.key),file)
  assert.throws(()=>resolveFile(root,'sheets',copy.key))
  assert.equal(resolveFile(root,'sheets',history),'C:\\reports\\original.xlsx')
  assert.throws(()=>resolveFile(root,'sheets',history))
})

test('local picker grants only the selected editor a one-use key, recovery entries stay separate',t=>{
  const root=fixture(t)
  const row=chooseFile('C:\\picked.xlsx')
  assert.throws(()=>resolveFile(root,'docs',row.key))
  assert.equal(resolveFile(root,'sheets',row.key),'C:\\picked.xlsx')
  assert.throws(()=>resolveFile(root,'sheets',row.key))
  for(const path of ['file.xlsx','\\\\server\\file.xlsx','https://example.invalid/f.xlsx','C:\\sample.exe'])assert.throws(()=>chooseFile(path))
  mkdirSync(join(root,'sheets-autosave'))
  writeFileSync(join(root,'sheets-autosave','unsaved-new.json'),JSON.stringify(['C:\\book.xlsx']))
  const rows=catalog(root).filter(row=>row.name==='book.xlsx')
  assert.deepEqual(rows.map(row=>row.recovery),[true,false])
  assert.notEqual(rows[0].key,rows[1].key)
})
