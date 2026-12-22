import assert from 'node:assert/strict'
import {join} from 'node:path'
import {requireKw} from '../scripts/dev-paths.mjs'

function sample(){
  const {zipSync,strToU8}=requireKw('fflate')
  const document='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
    '<w:p><w:r><w:t>LocalFactB</w:t></w:r></w:p></w:body></w:document>'
  return Buffer.from(zipSync({
    'word/document.xml':strToU8(document),
    '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  }))
}
const txt=(name,value)=>({name,mimeType:'text/plain',buffer:Buffer.from(value)})
const word=name=>({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:sample()})

export async function verifyMaterials({frame,shell,kind,enabled,logs}){
  const page=frame.page()
  const url=new URL(frame.url())
  assert.equal(url.searchParams.get('zxEvidence'),enabled?'1':null)
  const input=frame.locator('input[aria-label="选择写作材料"]')
  if(!enabled){
    assert.equal(await input.count(),0)
    url.searchParams.set('zxEvidence','1')
    url.searchParams.set('zxSessions','1')
    const status=await shell.evaluate(url=>fetch(url,{credentials:'include'}).then(r=>r.status),url.href)
    assert.equal(status,403)
    console.log('PASS refused ungranted material pilot',kind)
    return
  }
  const panel=frame.locator('.ai-dock')
  const composer=panel.locator('textarea:visible').first()
  const body=frame.locator('.ProseMirror').first()
  const before=await body.innerText()
  const plus=panel.locator('.ai-plus-btn:visible').first()
  const chip=name=>panel.locator('.ai-attachments .ai-attachment-card').filter({hasText:name})
  const count=()=>panel.locator('.ai-attachments .ai-attachment-card').count()
  const notice=frame.locator('.zx-evidence')
  const reader=frame.getByRole('dialog',{name:'附件正文'})
  const open=name=>chip(name).locator('.zx-attachment-open').click()
  async function pick(files){
    await plus.click()
    const [dialog]=await Promise.all([page.waitForEvent('filechooser'),panel.locator('.ai-plus-item:visible').first().click()])
    assert.ok(dialog.isMultiple())
    await dialog.setFiles(files)
  }
  await input.waitFor({state:'attached'})
  const leaks=[]
  const watch=request=>{
    const data=request.postDataBuffer()
    if(data&&['LocalFactA','LocalFactB','RemovedFact'].some(text=>data.includes(text)))leaks.push(new URL(request.url()).pathname)
  }
  page.on('request',watch)
  try{
    await pick([word('test.docx')])
    await notice.getByText(/请勿将当前文档/).waitFor()
    assert.equal(await count(),0)
    await input.setInputFiles([txt('另一个.txt','ShouldNotAppear'),txt('空文件.txt','')])
    await notice.getByText(/为空/).waitFor()
    assert.equal(await count(),0)
    await pick([txt('依据.txt','首行\nLocalFactA'),word('说明.docx')])
    await chip('说明.docx').waitFor()
    assert.equal(await count(),2)
    await open('依据.txt')
    await reader.getByText('第 2 行',{exact:true}).waitFor()
    await reader.getByText('LocalFactA',{exact:true}).waitFor()
    await page.emulateMedia({colorScheme:'light'})
    await reader.screenshot({path:join(logs,'material-txt.png')})
    const light=await reader.evaluate(el=>getComputedStyle(el).backgroundColor)
    await reader.getByRole('button',{name:'关闭'}).click()
    await open('说明.docx')
    await reader.getByText('第 1 段',{exact:true}).waitFor()
    await reader.getByText('LocalFactB',{exact:true}).waitFor()
    assert.equal(await reader.locator('input,textarea,[contenteditable=true]').count(),0)
    await page.emulateMedia({colorScheme:'dark'})
    await page.setViewportSize({width:1024,height:800})
    await reader.screenshot({path:join(logs,'material-docx.png')})
    const dark=await reader.evaluate(el=>getComputedStyle(el).backgroundColor)
    assert.ok(await reader.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.notEqual(light,dark,'正文预览应随主题变化')
    console.log('material themes',light,dark)
    await page.setViewportSize({width:1366,height:850})
    await page.emulateMedia({colorScheme:'light'})
    await page.keyboard.press('Escape')
    await reader.waitFor({state:'detached'})
    await composer.evaluate(el=>{
      const transfer=new DataTransfer()
      transfer.items.add(new File(['RemovedFact'], '粘贴.txt',{type:'text/plain'}))
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}))
    })
    await chip('粘贴.txt').waitFor()
    await chip('粘贴.txt').locator('.ai-attachment-thumb-remove').click()
    await chip('粘贴.txt').waitFor({state:'detached'})
    await body.evaluate(el=>{
      const transfer=new DataTransfer()
      transfer.items.add(new File(['首行\nLocalFactA'],'同内容.txt'))
      transfer.items.add(new File(['RemovedFact'],'拖入.txt'))
      el.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}))
    })
    await chip('拖入.txt').waitFor()
    assert.equal(await count(),3)
    await chip('拖入.txt').locator('.ai-attachment-thumb-remove').click()
    await chip('拖入.txt').waitFor({state:'detached'})
    assert.equal(await body.innerText(),before)
    assert.deepEqual(leaks,[])
    console.log('PASS picker, paste, drop, deduplication, limits and local TXT/DOCX previews')
  }finally{page.off('request',watch)}
  await body.evaluate(el=>{
    el.focus()
    const tree=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    while(tree.nextNode()){
      const node=tree.currentNode,at=node.data.indexOf('WebAcceptance')
      if(at<0)continue
      window.getSelection().setBaseAndExtent(node,at,node,at+13)
      return
    }
    throw Error('未找到合成正文')
  })
  const scope=frame.getByLabel('本次参考范围')
  await scope.selectOption('selected')
  await open('依据.txt')
  await notice.getByText(/仅读选区时不读取附件/).waitFor()
  assert.equal(await reader.count(),0)
  await scope.selectOption('nearby')
  await body.click()
  await scope.waitFor({state:'hidden'})
  console.log('PASS strict selection blocks local previews')
  const finished=page.waitForResponse(r=>new URL(r.url()).pathname==='/assistant'&&r.request().postDataJSON()?.op==='finish',{timeout:20000}).catch(()=>null)
  await composer.fill('仅根据附件回答，两份材料的原话是什么？请引用。MaterialProbe')
  await composer.press('Enter')
  const saved=await finished
  assert.ok(saved?.ok(),'未收到本轮保存回执')
  const receipt=saved.request().postData()||''
  assert.ok(receipt.includes('LocalFactA')&&receipt.includes('LocalFactB')&&!receipt.includes('Wrong'))
  await panel.getByText(/未能核实的附件引用已省略/).last().waitFor().catch(async error=>{
    const visible=await panel.innerText()
    console.log('material view',JSON.stringify(['LocalFactA','LocalFactB','WrongCitation','未能核实','ScopeRejected'].map(label=>visible.includes(label))))
    await panel.screenshot({path:join(logs,'material-answer.png')})
    throw error
  })
  const answer=await panel.locator('.ai-msg-assistant').last().innerText()
  assert.ok(answer.includes('LocalFactA')&&answer.includes('LocalFactB')&&!answer.includes('Wrong'))
  assert.equal(await count(),0)
  assert.equal(await body.innerText(),before)
  await panel.locator('.ai-msg-user .zx-attachment-open').first().click()
  await reader.getByText('LocalFactA',{exact:true}).waitFor()
  await reader.getByRole('button',{name:'关闭'}).click()
  await plus.click()
  const stop=panel.getByRole('menuitem',{name:/停止使用.*依据/})
  await stop.click()
  await stop.waitFor({state:'detached'})
  await page.keyboard.press('Escape')
  await panel.locator('.ai-msg-user .zx-attachment-open').first().click()
  await reader.getByRole('alert').waitFor()
  await reader.getByRole('button',{name:'关闭'}).click()
  assert.equal(await body.innerText(),before)
  console.log('PASS attachment-only model scope, checked citations and withdrawn browser grant')
  const events=[]
  const trace=(type)=>events.push(type)
  const conn=ws=>{if(new URL(ws.url()).pathname==='/docs/')trace('new-socket')}
  const status=r=>{
    if(new URL(r.url()).pathname==='/disk')trace('disk-'+r.status())
  }
  const inspect=r=>{
    if(new URL(r.url()).pathname==='/disk')trace('disk-start')
    if(new URL(r.url()).pathname==='/docs/'&&r.isNavigationRequest())trace('navigation')
  }
  page.on('websocket',conn)
  page.on('request',inspect)
  page.on('response',status)
  await frame.evaluate(()=>window.closeTestOfficeSocket())
  trace('closed')
  await shell.getByRole('button',{name:'重新连接'}).waitFor()
  trace('reconnect')
  await shell.getByRole('button',{name:'重新连接'}).click()
  await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:16000})
  const fresh=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
  const old=fresh.locator('.ai-msg-historic .zx-attachment-open')
  await old.nth(1).waitFor({timeout:14000})
  const history=await fresh.locator('.ai-dock').innerText()
  assert.ok(history.includes('LocalFactA')&&history.includes('LocalFactB')&&!history.includes('WrongAgain')&&!history.includes('WrongCitation'))
  assert.equal(await fresh.locator('.ai-attachments .ai-attachment-card').count(),0)
  await old.nth(1).click()
  const expired=fresh.getByRole('dialog',{name:'附件正文'})
  await expired.getByRole('alert').waitFor()
  await expired.getByRole('button',{name:'关闭'}).click()
  assert.equal(await fresh.locator('.ProseMirror').first().innerText(),before)
  page.off('websocket',conn)
  page.off('request',inspect)
  page.off('response',status)
  console.log('Reconnect sequence',events.join(' '))
  assert.ok(!events.includes('disk-403'),'重连前不应请求文件状态')
  console.log('PASS reopened Word restores checked answer but not local File permission')
}

export async function verifyDesktopMaterials(page,frame){
  const {nativePicker}=await import('../scripts/native-picker.mjs')
  const {rm,writeFile,readFile}=await import('node:fs/promises')
  const root=join(import.meta.dirname,'../.evidence')
  const created=[]
  try{
    assert.equal(new URL(frame.url()).searchParams.get('zxEvidence'),'1')
    assert.equal(await frame.locator('input[aria-label="选择写作材料"]').count(),0)
    const body=frame.locator('.ProseMirror').first()
    await body.click()
    await page.keyboard.type('WebAcceptance')
    await page.getByText('未保存',{exact:true}).waitFor()
    const original=await body.innerText()
    const panel=frame.locator('.ai-dock')
    const samples=[txt('cowriting-draft-'+crypto.randomUUID()+'.txt','首行\nLocalFactA'),word('材料-'+crypto.randomUUID()+'.docx')]
    for(const {name,buffer} of samples){
      const file=join(root,name)
      await writeFile(file,buffer,{flag:'wx'})
      created.push(file)
      await panel.locator('.ai-plus-btn:visible').first().click()
      await Promise.all([panel.locator('.ai-plus-item:visible').first().click(),nativePicker(file)])
      const button=panel.locator('.ai-attachments .zx-attachment-open').nth(created.length-1)
      await button.waitFor({timeout:5000}).catch(async error=>{
        console.log('Native files',await panel.locator('.ai-attachment-card').count(),(await frame.locator('.zx-evidence').allTextContents()).join('').slice(0,135))
        throw error
      })
      await button.click()
      await page.waitForFunction(name=>window.previewProbe?.name===name,name)
    }
    const {createHash}=await import('node:crypto')
    assert.equal(await page.evaluate(()=>window.previewProbe.hash),createHash('sha256').update(samples[1].buffer).digest('hex'))
    const composer=panel.locator('textarea:visible').first()
    await composer.fill('仅根据附件回答，两份材料的原话是什么？请引用。MaterialProbe')
    await composer.press('Enter')
    await panel.getByText(/未能核实的附件引用已省略/).last().waitFor({timeout:18000})
    const answer=await panel.locator('.ai-msg-assistant').last().innerText()
    assert.ok(answer.includes('LocalFactA')&&answer.includes('LocalFactB')&&!answer.includes('Wrong'))
    assert.equal(await body.innerText(),original)
    for(const {name,buffer} of samples)assert.ok(buffer.equals(await readFile(join(root,name))))
    console.log('PASS native Word material picker, sidebar transfer, checked citations and intact originals')
  }finally{await Promise.all(created.map(file=>rm(file,{force:true})))}
}
