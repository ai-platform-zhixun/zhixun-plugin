import {desktopFile} from "./dev-paths.mjs"
import assert from 'node:assert/strict'
import {join} from 'node:path'
const {OFFICE_SCENE_GUIDANCE}=await import(desktopFile('packages/client/ui-conversation/src/client/input/office-scenes.ts').href)

export async function verifyOfficeScenes(page, out) {
  const group=page.getByRole('group',{name:'办公场景'})
  const scenes=['创作文档','研读资料','分析数据','制作 PPT','整理会议']
  await group.waitFor()
  assert.deepEqual(await group.getByRole('button').allInnerTexts(),scenes)
  const input=page.locator('[data-composer-input][contenteditable=true]:visible').first()
  await input.waitFor()
  const example=page.getByRole('button',{name:'填入示例',exact:true})
  const upload=page.getByRole('button',{name:'上传材料',exact:true})
  for(const scene of scenes){
    const button=group.getByRole('button',{name:scene,exact:true})
    await button.click()
    const guide=OFFICE_SCENE_GUIDANCE[scene]
    await page.locator('[data-composer-placeholder]').filter({hasText:guide.example}).first().waitFor()
    assert.equal(await button.getAttribute('aria-pressed'),'true')
    assert.equal(await group.locator('[aria-pressed=true]').count(),1)
    await upload.waitFor()
    if(scene==='创作文档'){
      for(const colorScheme of ['dark','light']){
        await page.emulateMedia({colorScheme})
        await page.waitForTimeout(350)
        await group.screenshot({path:join(out,'integrated-scenes-'+colorScheme+'.png'),scale:'css'})
      }
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),upload.click()])
      await picker.setFiles([])
    }
    await example.click()
    await page.waitForFunction(text=>Array.from(document.querySelectorAll('[data-composer-input]')).some(el=>el.textContent.includes(text)),guide.example)
    await input.press('Control+a')
    await input.press('Backspace')
    await example.waitFor()
    await button.click()
    await example.waitFor({state:'hidden'})
  }
  console.log('PASS five office scenes, per-scene guidance and example insertion, upload chooser and deselection')
}
