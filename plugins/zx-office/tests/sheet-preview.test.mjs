import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {sheetPreviewGrants} from '../src/sheet-preview-grants.ts'
import {sheetPreviewContent} from '../src/attachment-preview.ts'

test('选择器凭据按编辑器隔离，不按路径读取，原件等长变化后禁止预览',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'zx-sheet-preview-'))
  const path=join(dir,'样本.xlsx')
  try{
    await writeFile(path,'one')
    const owner={},other={}
    const meta={path,name:'样本.xlsx',ext:'xlsx',sizeBytes:3}
    const [item]=await sheetPreviewGrants(owner).issue([meta])
    assert.equal(item.path,path)
    assert.ok(item.zxPreviewTicket)
    const read=id=>sheetPreviewGrants(owner).read(id)
    assert.equal(await read(item.zxPreviewTicket),'b25l')
    await assert.rejects(read(path))
    await assert.rejects(sheetPreviewGrants(other).read(item.zxPreviewTicket))
    await writeFile(path,'two')
    await assert.rejects(read(item.zxPreviewTicket))
    const [next]=await sheetPreviewGrants(owner).issue([meta])
    assert.equal(await read(next.zxPreviewTicket),'dHdv')
    sheetPreviewGrants(owner).clear()
    await assert.rejects(read(next.zxPreviewTicket))
  }finally{await rm(dir,{recursive:true,force:true})}
})

test('旧卡片不按路径补读，CSV 显示正文，XLSX 传原始字节，图片复用缩略图',async()=>{
  const card={name:'a.csv',path:'a.csv',ext:'csv'}
  await assert.rejects(sheetPreviewContent(card,undefined,async()=>assert.fail()))
  const selected={...card,zxPreviewTicket:'picked'}
  const read=async id=>{
    assert.equal(id,'picked')
    return new TextEncoder().encode('工号,姓名').buffer
  }
  assert.deepEqual(await sheetPreviewContent(selected,undefined,read),{text:'工号,姓名'})
  assert.deepEqual(await sheetPreviewContent({...selected,ext:'xlsx'},undefined,read),{data:await read('picked')})
  assert.deepEqual(await sheetPreviewContent({...card,ext:'png'},'thumb',read),{image:'thumb'})
  await assert.rejects(sheetPreviewContent({...selected,ext:'xlsm'},undefined,read))
})
