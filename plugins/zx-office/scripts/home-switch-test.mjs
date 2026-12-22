import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile,unlink} from 'node:fs/promises'
import {join,resolve,basename} from 'node:path'
import {requireKw} from './dev-paths.mjs'
import {nativePicker} from './native-picker.mjs'
import {goHome} from './office-actions.mjs'

const Zip=requireKw('jszip')
export async function verifyHomeSwitch({page,out=resolve(import.meta.dirname,'../.evidence')}){
  await page.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true})
  const nav=tab=>page.locator('.zx-actions nav').getByText(tab,{exact:true}).click()
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const title=page.locator('.zx-current')
  const dialog=page.getByRole('dialog',{name:'保存当前修改？'})
  const choose=label=>dialog.getByRole('button',{name:label,exact:true}).click({timeout:8000})
  for(const slides of [false,true]){
    const file=join(out,'home-switch-'+randomUUID()+(slides?'.pptx':'.xlsx'))
    const tab=slides?'演示':'表格'
    const blank=async()=>{
      await nav(tab)
      await page.locator('.wh-quick').getByText(slides?'空白演示文稿':'空白工作簿',{exact:true}).click()
    }
    const edit=async()=>{
      if(slides){
        const notes=frame.locator('.notes-pane textarea')
        await notes.fill('ZX-KEEP-NOTES')
        await notes.blur()
      }else{
        const grid=frame.locator('#univer-container')
        await grid.locator('canvas').first().waitFor()
        const panel=await (await grid.elementHandle()).ownerFrame()
        await panel.waitForFunction(()=>!!window.__genofficeDebug?.univerAPI.getActiveWorkbook()?.getActiveSheet())
        await grid.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B2').setValue(4578))
      }
      await title.getByText('未保存',{exact:true}).waitFor()
    }
    const value=()=>slides?frame.locator('.notes-pane textarea').inputValue():
      frame.locator('#univer-container').evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B2').getValue())
    try{
      await blank()
      await edit()
      await goHome(page)
      await blank()
      await choose('取消')
      await page.locator('.wh-resume').click()
      assert.equal(await value(),slides?'ZX-KEEP-NOTES':4578)
      await goHome(page)
      await blank()
      await Promise.all([choose('保存'),nativePicker(file,true)])
      await page.locator('.wh-resume:enabled').waitFor()
      await page.locator('.wh-resume').click()
      assert.equal(await value(),slides?'ZX-KEEP-NOTES':4578)
      await goHome(page)
      await blank()
      await Promise.all([choose('保存'),nativePicker(file)])
      await title.waitFor({timeout:30000})
      await title.filter({hasText:slides?'未命名演示文稿':/工作簿.*xlsx/}).waitFor({timeout:7000})
      assert.doesNotMatch(await title.innerText(),/未保存|home-switch-/)
      const zip=await Zip.loadAsync(await readFile(file))
      assert.match(await zip.file(slides?'ppt/notesSlides/notesSlide1.xml':'xl/worksheets/sheet1.xml').async('string'),slides?/ZX-KEEP-NOTES/:/4578/)
      console.log('PASS',tab,'cancel, cancel picker, save and create with real file content')
      await edit()
      await goHome(page)
      await nav(tab)
      await page.locator('.wh-tabs').getByText('最近文件',{exact:true}).click()
      await page.locator('.zx-file').filter({hasText:basename(file)}).first().click()
      await choose('不保存')
      await title.filter({hasText:basename(file)}).waitFor({timeout:30000})
      if(slides){
        const tabs=frame.locator('.ribbon-tabs')
        await tabs.getByText('幻灯片放映',{exact:true}).click()
        assert.equal(await frame.getByText('设置幻灯片放映',{exact:true}).count(),0)
        await tabs.getByText('审阅',{exact:true}).click()
        const actions=frame.locator('.ribbon-body')
        await actions.getByText('检查并修正',{exact:true}).waitFor()
        assert.doesNotMatch(await actions.evaluate(el=>el.outerHTML),/额度|消耗流量|积分/)
        await actions.getByText('翻译本页',{exact:true}).click()
        await actions.getByText('英语',{exact:true}).first().waitFor()
        await page.keyboard.press('Escape')
      }
      console.log('PASS',tab,'discard changes and open recent')
      await goHome(page)
    }finally{
      await unlink(file).catch(err=>{if(err.code!=='ENOENT')throw err})
    }
  }
}
