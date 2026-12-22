import {wordSample,requireKw} from './dev-paths.mjs'
import {nativePicker} from './native-picker.mjs'
import {fileAction} from './office-actions.mjs'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFile, copyFile, mkdir, unlink, writeFile } from 'node:fs/promises'

export async function verifySingleDocument({page,frame,editor,profile,out,file}) {
  const host=page.locator('.zx-office')
  const action=fileAction(page)
  const one=async()=>{
    assert.equal(await page.locator('iframe.zx-office-frame:not(.zx-sheets-frame):not(.zx-slides-frame)').count(),1)
    await host.locator('.zx-current').waitFor()
    assert.equal(await host.locator('.zx-current').count(),1)
    assert.equal(await host.getByRole('button',{name:'版本历史'}).count(),0)
    assert.equal(await host.locator('.zx-snapshot, .zx-history').count(),0)
  }
  await one()
  await frame.getByText('视图',{exact:true}).first().click()
  for(const title of ['新建标签','切换标签','邮件'])assert.equal(await frame.getByText(title,{exact:true}).count(),0)
  await frame.getByText('拆分',{exact:true}).first().waitFor()
  const removed=await editor.evaluate(async el=>{
    const api=el.ownerDocument.defaultView.desktop
    const keys=['openNewTab','listDocsTabs','focusDocsTab','pickMergeDataSource','writeMergeOutput','createDocument']
    const exposed=keys.filter(key=>typeof api[key]==='function')
    try { await api.zxHistory({op:'list',file:null});return {exposed,blocked:false} }
    catch { return {exposed,blocked:true} }
  })
  assert.deepEqual(removed,{exposed:[],blocked:true})
  if (out) {
    const box=await host.locator('.zx-host').first().boundingBox()
    const clip={x:Math.floor(box.x),y:Math.floor(box.y),width:Math.floor(box.width),height:205}
    await writeFile(join(out,'single-document.png'),await page.screenshot({clip}))
  }
  await editor.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('KEEP-')
  await host.getByText('未保存',{exact:true}).waitFor()
  const dir=join(import.meta.dirname,'../.evidence')
  const sample=join(dir,randomUUID()+'.docx')
  await mkdir(dir,{recursive:true})
  await copyFile(wordSample,sample,1)
  try{
    for(const name of ['新建','打开']){
      if(name==='打开')await Promise.all([action(name),nativePicker(sample)])
      else await action(name)
      const prompt=page.getByRole('dialog',{name:'保存当前修改？'})
      if(name==='打开')await prompt.getByRole('button',{name:'不保存'}).waitFor({timeout:5000})
      await prompt.getByRole('button',{name:'取消'}).click({timeout:5000})
      assert.match(await editor.innerText(),/KEEP-30/)
      await one()
    }
  }finally{await unlink(sample)}
  await page.waitForTimeout(2500)
  const db=new DatabaseSync(join(profile,'zx-versions.sqlite'),{readOnly:true})
  try { assert.equal(db.prepare('SELECT COUNT(*) AS n FROM versions').get().n,0) }
  finally {db.close()}
  await action('保存')
  await host.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  if(file){
    const archive=await requireKw('jszip').loadAsync(await readFile(file))
    const xml=await archive.file('word/document.xml').async('string')
    assert.match(xml.replace(/<[^>]+>/g,''),/KEEP-30/,'DOCX 缺少已保存内容')
    console.log('PASS saved DOCX body')
  }
  await action('新建')
  await editor.getByText(/KEEP-/).waitFor({state:'detached'})
  await one()
  await action('文档首页')
  await page.locator('.zx-docs button').filter({hasText:'contract.docx'}).first().click()
  await editor.getByText(/KEEP-30/).first().waitFor()
  await one()
  console.log('PASS one document, no tab/mail/versions, dirty file protected, saved and reopened')
}
