import {webReplies} from './reply-visit.mjs'
import assert from 'node:assert/strict'
import {titledDeck} from '../scripts/verify-read-only.mjs'

export async function visitDeliveries({page,f,host,editor,version,blank}){
  f.bench.plugins[0].version=version
  f.addGallery()
  const {conversationId}=f.report
  const row=f.catalog.get(conversationId)
  const card=row.items.find(message=>message.role===2)
  const address=new URL(f.base,host)
  address.searchParams.set('conversationId',conversationId)
  const original={...row.detail}
  const alerts=[]
  page.on('dialog',async dialog=>{alerts.push(dialog.message());await dialog.dismiss()})
  const sample={docx:blank('docx'),xlsx:blank('xlsx'),pptx:titledDeck(blank('pptx')),md:Buffer.from('# 草稿标题\n聊天合成内容')}
  const sent=[]
  page.on('request',request=>{
    const url=new URL(request.url())
    if(url.origin===editor&&url.pathname==='/delivery'&&url.searchParams.get('name')!=='bad.docx')sent.push(url.searchParams)
  })
  async function visit(ext,choice){
    const name='合成.'+ext
    row.detail=ext==='docx'?{...original,workbenchId:undefined,executionScope:'ordinary'}:original
    f.report.objectPath='demo/private/'+name
    f.report.bytes=sample[ext]
    card.documents=[{filename:name,objectPath:f.report.objectPath}]
    const label={docx:'用 Word 打开',xlsx:'用 Excel 打开',pptx:'用 PPT 打开',md:'转为 Word 草稿'}[ext]
    await page.goto(address.href)
    const button=page.getByRole('button',{name:label+' '+name,exact:true})
    await button.waitFor()
    assert.equal(await button.count(),1)
    await button.hover()
    assert.ok(await button.evaluate(node=>node.scrollWidth<=node.clientWidth+1&&node.getBoundingClientRect().width>=24))
    console.log('PASS assistant card',ext,choice??'first')
    await button.click()
    const shell=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
    if(choice)await shell.getByRole('button',{name:choice,exact:true}).click()
    const frame=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:15000})
    const url=new URL(frame.url())
    const key=url.searchParams.get('id')
    assert.equal(url.origin,editor)
    assert.equal(url.pathname,{docx:'/docs/',xlsx:'/sheets/',pptx:'/slides/',md:'/docs/'}[ext])
    assert.deepEqual(alerts,[])
    return {shell,frame,key}
  }
  async function save(shell){
    await shell.getByText('未保存',{exact:true}).waitFor()
    await shell.getByRole('button',{name:'保存',exact:true}).click()
    await shell.getByText('已保存',{exact:true}).waitFor()
  }
  async function check(key,kind,ext){
    const bytes=await page.evaluate(async({editor,key,kind})=>{
      const response=await fetch(editor+'/download?original&id='+key+'&kind='+kind,{credentials:'include'})
      return Array.from(new Uint8Array(await response.arrayBuffer()))
    },{editor,key,kind})
    assert.ok(sample[ext].equals(Buffer.from(bytes)))
  }
  await page.setViewportSize({width:1024,height:850})
  await page.emulateMedia({colorScheme:'dark'})
  const word=await visit('docx')
  await word.frame.locator('.ProseMirror').first().click()
  await page.keyboard.type('ChatCopy')
  await save(word.shell)
  await check(word.key,'docs','docx')
  const working=await visit('docx','继续工作副本')
  assert.equal(working.key,word.key)
  await working.frame.getByText('ChatCopy',{exact:false}).first().waitFor()
  const fresh=await visit('docx','打开交付版')
  assert.notEqual(fresh.key,word.key)
  assert.ok(!(await fresh.frame.locator('.ProseMirror').first().innerText()).includes('ChatCopy'))
  await check(fresh.key,'docs','docx')
  console.log('PASS ordinary Word copy, saved edit, resume and independent original')
  await page.setViewportSize({width:1366,height:850})
  await page.emulateMedia({colorScheme:'light'})
  const sheet=await visit('xlsx')
  await sheet.frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1:B1').setValues([[5,'=A1*3']]))
  await save(sheet.shell)
  await check(sheet.key,'sheets','xlsx')
  const slides=await visit('pptx')
  const notes=slides.frame.locator('.notes-pane textarea')
  await notes.fill('ChatCopy')
  await notes.blur()
  await save(slides.shell)
  await check(slides.key,'slides','pptx')
  const draft=await visit('md')
  await draft.frame.getByText('聊天合成内容',{exact:false}).first().waitFor()
  await draft.shell.getByText('未保存',{exact:true}).waitFor()
  await draft.shell.locator('.history-row').filter({hasText:original.title}).first().click()
  const warning=page.waitForEvent('dialog')
  await page.getByRole('button',{name:'转为 Word 草稿 合成.md',exact:true}).click()
  await draft.shell.locator('.zx-status fieldset:enabled').waitFor()
  await page.waitForFunction(()=>Boolean(document.querySelector('.workbench-deck-page[data-visible="true"]')))
  await warning
  assert.deepEqual(alerts,['请先保存当前文件，再打开聊天成果。'])
  await draft.frame.getByText('聊天合成内容',{exact:false}).first().waitFor()
  console.log('PASS retained home refused to replace dirty Word draft')
  await save(draft.shell)
  const denied=await page.evaluate(async editor=>{
    const send=async(credentials,source)=>fetch(editor+'/delivery?name=bad.docx&source='+source,
      {credentials,method:'POST',body:'broken'}).then(response=>response.status)
    return [await send('omit','a'.repeat(64)),await send('include','invalid'),await send('include','a'.repeat(64))]
  },editor)
  assert.deepEqual(denied,[401,400,400])
  assert.equal(sent.length,6)
  for(const query of sent){
    assert.match(query.get('source'),/^[a-f0-9]{64}$/)
    assert.deepEqual([...query.keys()],['source','name','version'])
  }
  assert.equal(new Set(sent.map(q=>q.get('source'))).size,3)
  console.log('PASS workbench XLSX, PPTX, Word draft, original bytes and scoped delivery')
  await webReplies({page,address,row,original,card,editor,plugin:f.bench.plugins[0]})
  assert.equal(alerts.length,1)
}
