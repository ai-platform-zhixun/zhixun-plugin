import {visitHistory} from './workbench-history-visit.mjs'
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
    if(kind==='docs'){
      const hosted=new URL(frame.url()).searchParams.has('zxSessions')
      const codes=await shell.evaluate(async origin=>{
        const post=async(input,credentials='include')=>(await fetch(origin+'/history',{method:'POST',credentials,body:JSON.stringify(input)})).status
        return [await post({query:'test'},'omit'),await post({key:'../../private'}),await post({query:'   '})]
      },url.origin)
      assert.deepEqual(codes,[401,403,403])
      if(hosted)await visitHistory(shell,logs,'restart')
      else assert.equal(await shell.evaluate(async origin=>(await fetch(origin+'/history',{method:'POST',credentials:'include',body:JSON.stringify({query:'test'})})).status,url.origin),403)
      console.log('PASS unauthenticated, forged and empty history requests refused',hosted?'hosted':'standalone')
    }
    if(kind==='slides')await verifySlideSources(frame,new URL(frame.url()).searchParams.has('zxSessions')?'web':'alone',logs)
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
  await visitHistory(shell,logs,'word')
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

export async function verifySlideSources(frame,host,logs){
  const panel=frame.locator('.ai-dock')
  const input=panel.locator('input[aria-label="选择演示材料"]')
  const cards=panel.locator('.ai-attachments .ai-attachment-card')
  const composer=panel.locator('textarea:visible').first()
  const desktop=host==='desktop'
  const {presentation}=await import('./slide-sample.mjs')
  const samples=[txt('cowriting-draft-'+crypto.randomUUID()+'.txt','LocalFactA\n'+'中'.repeat(24000)+'LocalPageTwo'),word('材料-'+crypto.randomUUID()+'.docx')]
  samples.push({name:'材料-'+crypto.randomUUID()+'.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:presentation()})
  const {rm,writeFile,readFile}=await import('node:fs/promises')
  const created=[]
  const page=frame.page()
  const leaks=[]
  const inspect=request=>{
    const body=request.postDataBuffer()
    if(!body)return
    if(new URL(request.url()).pathname==='/files'||samples.some(sample=>body.includes(sample.buffer))
      ||body.includes('RemovedFact')||body.includes('PendingFact'))leaks.push(new URL(request.url()).pathname)
  }
  if(!desktop)page.on('request',inspect)
  const original=await frame.locator('.notes-pane textarea').inputValue()
  const plus=async()=>{
    await panel.locator('.ai-plus-btn:visible').first().click()
    return panel.locator('.ai-plus-item:visible').first()
  }
  const send=async prompt=>{
    await composer.fill(prompt)
    await panel.locator('.ai-input-footer .ai-send-btn:visible:enabled:not(.ai-stop-btn)').first().click()
  }
  const check=async expected=>{
    const answer=panel.getByText(/^(ThreeSlideSourcesVerified|SlideSourceLeak|SlideReadFailed|StaleSlideSources|NoSlideSources)$/).last()
    await answer.waitFor({timeout:20000})
    assert.equal(await answer.innerText(),expected)
    await panel.locator('.ai-stop-btn:visible').waitFor({state:'detached'})
  }
  try{
    assert.equal(await input.count(),host==='web'?1:0)
    if(host==='alone'){
      const issued=await frame.evaluate(async()=>{
        const url=new URL(location.href)
        url.searchParams.set('zxSessions','1')
        const response=await fetch(url,{credentials:'include'})
        if(!response.ok)return false
        const body=new DOMParser().parseFromString(await response.text(),'text/html')
        return !!body.querySelector('meta[name="zx-slide-materials"]')
      })
      assert.equal(issued,false)
      await (await plus()).click()
      await panel.getByText('请先连接智询模型再添加材料。').waitFor({timeout:5000})
      assert.equal(await cards.count(),0)
      console.log('PASS standalone refuses PPT attachments')
      return
    }
    if(desktop){
      const {nativePicker}=await import('../scripts/native-picker.mjs')
      for(const {name,buffer} of samples){
        const file=join(import.meta.dirname,'../.evidence',name)
        await writeFile(file,buffer,{flag:'wx'})
        created.push(file)
        await Promise.all([(await plus()).click(),nativePicker(file)])
        await cards.nth(created.length-1).waitFor({timeout:6000})
      }
    }else{
      for(const event of ['paste','drop']){
        await composer.evaluate((el,event)=>{
          const transfer=new DataTransfer()
          transfer.items.add(new File(['RemovedFact'],event+'.txt',{type:'text/plain'}))
          const opts={bubbles:true,cancelable:true}
          el.dispatchEvent(event==='paste'?new ClipboardEvent(event,{...opts,clipboardData:transfer}):
            new DragEvent(event,{...opts,dataTransfer:transfer}))
        },event)
        await cards.first().waitFor({timeout:4000})
        await cards.first().locator('.ai-attachment-thumb-remove').click()
        await cards.first().waitFor({state:'detached'})
      }
      await input.setInputFiles({...samples[2],name:'test.pptx'})
      await panel.locator('.ai-attach-notice').filter({hasText:'当前演示文稿'}).waitFor({timeout:4000})
      await input.setInputFiles(txt('不可读.xls','RemovedFact'))
      await panel.locator('.ai-attach-notice').filter({hasText:'DOCX'}).waitFor()
      const item=await plus()
      const [chooser]=await Promise.all([frame.page().waitForEvent('filechooser',{timeout:6000}),item.click()])
      await chooser.setFiles([...samples,samples[0]])
      await cards.nth(2).waitFor()
      assert.equal(await cards.first().getAttribute('data-tip'),samples[0].name)
      const warning=panel.getByText('发送后，模型可读取演示文稿正文和备注。')
      await warning.waitFor()
      for(const [colorScheme,width] of [['light',1366],['dark',1024]]){
        await page.setViewportSize({width,height:850})
        await page.emulateMedia({colorScheme})
        assert.ok(await warning.evaluate(node=>node.scrollWidth<=node.clientWidth+1))
        await warning.screenshot({path:join(logs,'ppt-notice-'+colorScheme+'.png')})
      }
      await page.setViewportSize({width:1366,height:850})
      await page.emulateMedia({colorScheme:'light'})
      await panel.locator('.ai-attachments').screenshot({path:join(logs,'ppt-materials.png')})
    }
    assert.equal(await cards.count(),3)
    await send('只读核对三份材料，读取全部附件，禁止修改。SlideSourceCheck')
    await check('ThreeSlideSourcesVerified')
    assert.equal(await cards.count(),0)
    if(desktop)for(const [index,file] of created.entries())assert.ok(samples[index].buffer.equals(await readFile(file)))
    if(!desktop){
      await input.setInputFiles(txt('未发送.txt','PendingFact'))
      await cards.first().waitFor()
    }
    await panel.locator('.ai-panel-header .ai-header-btn:not(.ai-panel-collapse)').last().click()
    await cards.first().waitFor({state:'detached'})
    await send('只读核对当前附件列表。SlideSourceCheckAfterReset')
    await check('NoSlideSources')
    assert.equal(await frame.locator('.notes-pane textarea').inputValue(),original)
    assert.deepEqual(leaks,[])
    console.log('PASS PPT two TXT pages, DOCX, PPTX text and notes, cleared chat, unchanged notes',host)
  }finally{
    if(!desktop)page.off('request',inspect)
    await Promise.all(created.map(path=>rm(path,{force:true})))
  }
}
