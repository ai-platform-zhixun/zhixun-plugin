import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {copyFile,readFile,unlink,writeFile} from 'node:fs/promises'
import {basename,join,resolve} from 'node:path'
import {wordSample,requireKw as require} from './dev-paths.mjs'
import {goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'
import {seedWordRecovery} from './word-open-test.mjs'

export async function verifyWordSwitch({page,out=resolve(import.meta.dirname,'../.evidence'),engine}){
  const current=join(out,'准入评估-'+randomUUID()+'.docx')
  const next=join(out,'工作汇报-'+randomUUID()+'.docx')
  const copy=join(out,'另存副本-'+randomUUID()+'.docx')
  const open=path=>Promise.all([page.getByRole('button',{name:'打开本地文件',exact:true}).click(),nativePicker(path)])
  const editor=page.frameLocator('iframe.zx-office-frame:visible').locator('.ProseMirror').first()
  async function recent(path){
    const home=page.locator('.wh-home')
    if(await home.isVisible())await home.getByRole('button',{name:'最近文件',exact:true}).click()
    await page.locator('.zx-file').filter({hasText:basename(path)}).first().click()
  }
  const dialog=page.getByRole('dialog',{name:'保存当前修改？'})
  const choose=name=>dialog.getByRole('button',{name,exact:true}).click({timeout:6500})
  const resume=()=>page.locator('.zx-resume,.wh-resume').filter({hasText:basename(current)}).first().click()
  async function type(text){
    await editor.focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText(text)
    await page.locator('.zx-status').getByText('未保存',{exact:true}).waitFor()
    await goHome(page)
  }
  const original=await readFile(wordSample)
  const zip=await require('jszip').loadAsync(original)
  zip.file('word/document.xml',(await zip.file('word/document.xml').async('string')).replace('KW-001','KW-NEXT'))
  const other=await zip.generateAsync({type:'nodebuffer'})
  try{
    if(!await page.locator('.wh-home').isVisible())await page.locator('.zx-actions nav').getByText('文字',{exact:true}).click()
    await page.locator('.wh-home').waitFor()
    await copyFile(wordSample,current,1)
    await writeFile(next,other,{flag:'wx'})
    await open(next)
    await editor.getByText(/KW-NEXT/).first().waitFor()
    await goHome(page)
    await open(current)
    await editor.getByText(/KW-001/).first().waitFor()
    await type('保留手写修改')
    await recent(current)
    assert.match(await editor.innerText(),/保留手写修改/)
    await goHome(page)
    const recovery=engine?await seedWordRecovery(engine,current):null
    await recent(next)
    await dialog.waitFor({timeout:6000})
    await dialog.screenshot({path:join(out,'word-switch-light.png')})
    await page.keyboard.press('Escape')
    await resume()
    assert.match(await editor.innerText(),/保留手写修改/)
    await goHome(page)
    await page.emulateMedia({colorScheme:'dark'})
    await open(next)
    await dialog.screenshot({path:join(out,'word-switch-dark.png'),timeout:6000})
    await choose('取消')
    assert.ok(original.equals(await readFile(current)))
    await recent(next)
    await Promise.all([choose('另存为'),nativePicker(copy,true)])
    await resume()
    assert.match(await editor.innerText(),/保留手写修改/)
    await goHome(page)
    if(engine){
      await resume()
      await editor.evaluate(el=>{
        const api=el.ownerDocument.defaultView.desktop
        const save=api.saveDocx
        api.saveDocx=async()=>{api.saveDocx=save;return {ok:false,error:'模拟磁盘写入失败'}}
      })
      await goHome(page)
      await recent(next)
      await choose('保存')
      await page.getByText(/保存失败，当前稿件已保留/).first().waitFor({timeout:6500})
      await resume()
      assert.match(await editor.innerText(),/保留手写修改/)
      assert.ok(original.equals(await readFile(current)))
      await editor.evaluate(el=>{
        const win=el.ownerDocument.defaultView
        const api=win.desktop
        const open=api.openDocxPath
        api.openDocxPath=async path=>{
          api.openDocxPath=open
          const file=await open(path)
          const fetch=win.fetch
          win.fetch=async(url,options)=>{
            const response=await fetch.call(win,url,options)
            if(String(url)!==file.dataUrl)return response
            win.fetch=fetch
            return new win.Response('corrupt DOCX')
          }
          return file
        }
      })
      await goHome(page)
      await recent(next)
      await choose('不保存')
      await page.getByText(/未能打开文档，当前稿件已保留/).first().waitFor({timeout:6500})
      await resume()
      assert.match(await editor.innerText(),/保留手写修改/)
      await goHome(page)
      console.log('PASS failed save and damaged target retain dirty document and recovery')
    }
    if(recovery)assert.ok((await readFile(recovery)).length>0)
    await recent(next)
    await choose('不保存')
    await editor.getByText(/KW-NEXT/).first().waitFor({timeout:9000})
    assert.ok(original.equals(await readFile(current)))
    if(recovery)await assert.rejects(readFile(recovery),{code:'ENOENT'})
    await goHome(page)
    await recent(current)
    await editor.getByText(/KW-001/).first().waitFor()
    assert.doesNotMatch(await editor.innerText(),/保留手写修改/)
    await type('原件保存成功')
    await open(next)
    await choose('保存')
    await editor.getByText(/KW-NEXT/).first().waitFor({timeout:9000})
    await goHome(page)
    await recent(current)
    await editor.getByText(/原件保存成功/).first().waitFor({timeout:9000})
    const saved=await readFile(current)
    await type('仅写入副本')
    await recent(next)
    await Promise.all([choose('另存为'),nativePicker(copy)])
    await editor.getByText(/KW-NEXT/).first().waitFor({timeout:9000})
    assert.ok(saved.equals(await readFile(current)))
    assert.ok(other.equals(await readFile(next)))
    await goHome(page)
    await recent(copy)
    await editor.getByText(/仅写入副本/).first().waitFor({timeout:9000})
    await goHome(page)
    await page.getByRole('button',{name:'空白文档',exact:true}).click()
    await editor.waitFor()
    await type('未命名文稿')
    await recent(next)
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('button',{name:'另存为'}).count(),0)
    await choose('取消')
    await page.locator('.wh-resume,.zx-resume').first().click()
    assert.match(await editor.innerText(),/未命名文稿/)
    await goHome(page)
    await recent(next)
    await choose('不保存')
    await editor.getByText(/KW-NEXT/).first().waitFor()
    console.log('PASS Word untitled, recent / picker, Escape, cancel, save-as cancel, discard, save, copy and reopen')
  }finally{
    await page.emulateMedia({colorScheme:null})
    for(const path of [current,next,copy])await unlink(path).catch(err=>{if(err.code!=='ENOENT')throw err})
  }
}
