import assert from 'node:assert/strict'

export async function goHome(page){
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const back=frame.getByRole('button',{name:'返回文档首页',exact:true})
  await back.click()
  await page.locator('.zx-start').waitFor()
  await page.locator('.zx-create:enabled').waitFor()
}
export async function createFile(page,kind){
  await page.getByRole('button',{name:'新建',exact:true}).click()
  const label={docs:'Word 文档',sheets:'Excel 工作簿',slides:'PPT 演示文稿'}[kind]
  assert.ok(label)
  await page.getByRole('menuitem',{name:label,exact:true}).click()
}
export const fileAction=page=>async name=>{
  if(name==='文档首页')return goHome(page)
  if(name==='新建 Word 文档')return createFile(page,'docs')
  if(['新建','打开','最近工作簿','最近演示文稿'].includes(name)){
    await page.locator('.zx-status').getByRole('button',{name:'文件操作'}).click()
  }
  await page.locator('.zx-office').getByRole('button',{name,exact:true}).click()
}
