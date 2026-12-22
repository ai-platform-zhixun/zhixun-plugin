import {requireKw} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {nativePicker} from './native-picker.mjs'
const Zip=requireKw('jszip')

export async function verifyDisk(page,file,editor){
  const dirty=!!editor&&process.argv.includes('--manual')
  if(dirty){
    await editor.focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.type('-LOCAL')
    await page.locator('.zx-book-title').getByText('未保存').waitFor()
  }
  const book=await Zip.loadAsync(await readFile(file))
  if(editor){
    const xml=await book.file('word/document.xml').async('string')
    assert.match(xml,/上海/)
    book.file('word/document.xml',xml.replace('上海','苏州'))
  }
  const fresh=await book.generateAsync({type:'nodebuffer',comment:'external-update'})
  await writeFile(file,fresh)
  const warning=page.locator('.zx-office [role=alert]')
  await warning.getByText('保留当前编辑').click({timeout:10000})
  if(dirty){
    assert.match(await editor.innerText(),/-LOCAL/)
    const copy=resolve(import.meta.dirname,'../.evidence','retained-'+Date.now()+'.docx')
    await Promise.all([warning.getByText('另存后载入新版本').click(),nativePicker(copy)])
    const previous=await Zip.loadAsync(await readFile(copy))
    const body=await previous.file('word/document.xml').async('string')
    assert.match(body,/上海/)
    assert.match(body,/-LOCAL/)
    console.log('PASS unsaved edit retained in separate DOCX before loading external version')
  }else await warning.getByText('载入新版本').click()
  await warning.waitFor({state:'hidden'})
  if(editor)await editor.getByText('交付地点：苏州',{exact:true}).first().waitFor()
  if(dirty)assert.doesNotMatch(await editor.innerText(),/-LOCAL/)
  await page.waitForTimeout(3500)
  assert.equal(await warning.count(),0)
  assert.deepEqual(await readFile(file),fresh)
  console.log('PASS external modification detected, keep, explicit reload and disk bytes preserved')
}
