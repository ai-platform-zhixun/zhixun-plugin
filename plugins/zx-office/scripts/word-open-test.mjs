import {requireKw as require} from './dev-paths.mjs'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileAction,goHome,createFile} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'


export async function seedWordRecovery(engine,file) {
  const recovery=join(engine,'docs-autosave',createHash('sha1').update(file).digest('hex').slice(0,16)+'.docx')
  const zip=await require('jszip').loadAsync(await readFile(file))
  const xml=await zip.file('word/document.xml').async('string')
  assert.ok(xml.includes('KW-001'))
  zip.file('word/document.xml',xml.replace('KW-001','KW-RECOVERED'))
  await mkdir(join(engine,'docs-autosave'),{recursive:true})
  await writeFile(recovery,await zip.generateAsync({type:'nodebuffer'}),{flag:'wx'})
  return recovery
}

/** Disposable files only. Exercise both the home list and Windows picker. */
export async function verifyWordOpen({page,file,engine,recent}) {
  const original=await readFile(file)
  const recovery=await seedWordRecovery(engine,file)
  const draft=await readFile(recovery)
  const dialog=page.getByRole('dialog',{name:'发现未保存的文档'})
  const editor=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
  await recent.click()
  await dialog.getByRole('button',{name:'取消',exact:true}).click()
  await page.locator('.zx-create:enabled').waitFor()
  assert.equal(await page.locator('.zx-warning').count(),0)
  assert.ok(draft.equals(await readFile(recovery)))
  assert.ok(original.equals(await readFile(file)))
  await createFile(page,'docs')
  await editor.waitFor()
  await goHome(page)
  console.log('PASS recent Word recovery cancelled safely, new blank document opened')
  const target=resolve(import.meta.dirname,'../.evidence','verify-word-'+randomUUID()+'.docx')
  await writeFile(target,original,{flag:'wx'})
  try {
    await seedWordRecovery(engine,target)
    await Promise.all([page.getByRole('button',{name:'打开本地文件'}).click(),nativePicker(target)])
    await dialog.getByRole('button',{name:'恢复草稿'}).click()
    await editor.getByText(/KW-RECOVERED/).first().waitFor()
    await page.getByText('未保存',{exact:true}).waitFor()
    assert.ok(original.equals(await readFile(target)))
    await fileAction(page)('保存')
    await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
    assert.ok(!original.equals(await readFile(target)))
    console.log('PASS Windows picker recovery, manual save required, synthetic draft saved')
    await goHome(page)
    await recent.click()
    await dialog.getByRole('button',{name:'放弃草稿'}).click()
    await page.getByRole('button',{name:'确认放弃'}).click()
    await editor.getByText(/KW-001/).first().waitFor()
    assert.ok(original.equals(await readFile(file)))
    await assert.rejects(readFile(recovery),{code:'ENOENT'})
    console.log('PASS explicit discard opened the untouched original')
  } finally {
    await unlink(target)
  }
}
