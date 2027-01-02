import test from 'node:test'
import assert from 'node:assert/strict'
import {fileIdentity,fileDetail} from '../src/web/area-list.ts'

test('changing versions keeps the same favorite, duplicate names do not share a bookmark',()=>{
  const row={name:'预算.xlsx',folder:'智询文件区',areaId:'first',version:1}
  assert.equal(fileIdentity(row),fileIdentity({...row,version:3,name:'调整.xlsx'}))
  assert.notEqual(fileIdentity(row),fileIdentity({...row,areaId:'second'}))
  assert.equal(fileIdentity({folder:'D:\\Work',name:'Demo.docx'}),'d:\\work/demo.docx')
})
test('server version is visible independently from a personal recovery or local file',()=>{
  assert.equal(fileDetail({folder:'智询文件区',areaId:'a',version:3}),'智询文件区 · 第 3 版')
  assert.equal(fileDetail({folder:'D:\\Work'}),'D:\\Work')
  assert.equal(fileDetail({folder:'私有恢复稿',recovery:true}),'私有恢复稿')
})
