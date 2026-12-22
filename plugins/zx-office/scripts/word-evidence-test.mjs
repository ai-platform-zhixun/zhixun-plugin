import {devRoot} from './dev-paths.mjs'
import {fileAction,goHome} from './office-actions.mjs'
import {randomUUID} from 'node:crypto'
import {nativePicker} from './native-picker.mjs'
import assert from 'node:assert/strict'
import {basename,join,resolve} from 'node:path'
import {readFile,copyFile,appendFile,unlink,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

const digest=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
const samples=resolve(devRoot,'智询设计/Word人机同写试点/outputs/word-cowriting-09/合成样本')
const out=resolve(import.meta.dirname,'../.evidence')
const files=['A-上会报告.docx','B-会议转录.txt'].map(name=>join(samples,name))
const expected=['9772a9052b75f7b588f00b4439434031fd9784815cee9eab8d4b503f90d0479c','33171d5dc5e271fa5fec6ee72013fb79b8d0bb88fb87695117cd199c4333f687']
async function selectText(editor,text,last=false){
  await editor.evaluate((el,{summary,last})=>{
    el.focus()
    const tree=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    const runs=[]
    let text=''
    while(tree.nextNode()){
      const node=tree.currentNode
      if(!node.length||node.parentElement.closest('.page-gap'))continue
      runs.push({node,start:text.length})
      text+=node.data
    }
    const at=last?text.lastIndexOf(summary):text.indexOf(summary)
    if(at<0)throw Error('Selected phrase not found in the current document')
    const first=runs.findLast(r=>r.start<=at)
    const end=runs.findLast(r=>r.start<at+summary.length)
    const selection=window.getSelection()
    selection.setBaseAndExtent(first.node,at-first.start,end.node,at+summary.length-end.start)
    const selected=selection.getRangeAt(0).cloneContents()
    selected.querySelectorAll('.page-gap').forEach(node=>node.remove())
    if(selected.textContent!==summary)throw Error('Selected range differs from requested text')
  },{summary:text,last})
}
export async function verifyWordEvidence({page,replay=false,draft=false}){
  assert.deepEqual(await Promise.all(files.map(digest)),expected)
  const neutral=resolve(import.meta.dirname,'../src/skills/committee-minutes/assets/template.docx')
  assert.equal(await digest(neutral),'9ac88b77aacbc1a990470fb96a4435c6d6f9f985ce65b7dde81e321ef5fe70a5')
  if(process.argv.includes('--word-toc')){
    const {verifyToc}=await import('./word-delivery-test.mjs')
    return verifyToc({page,out})
  }
  if(process.argv.includes('--word-fonts')){
    const {verifyWordFonts}=await import('./word-font-test.mjs')
    return verifyWordFonts({page,selectText,out,replay})
  }
  const repeat=process.argv.includes('--word-repeat')
  if(repeat||process.argv.includes('--word-manuscript')){
    const source=join(samples,'E-手写底稿.docx')
    const sha=await digest(source)
    assert.equal(sha,'6b6d8aaa621f282c0f768326c84b89280fdb4e45bf06be416dc29edabbb1ab26')
    const {verifyWordManuscript,repeatWordChecks}=await import('./word-sources-test.mjs')
    if(repeat){
      const inputs=[...files,join(samples,'C-上期范例.txt'),join(samples,'D-冲突记录.txt')]
      const hashes=[...expected,'021ddcd9aeb558590a3acd7598ffe7f2cf1e8a124ad0de1cfa06ccc151ec36bb','89a6af871cd3affc17ebc04b0ba838c816e4b63dc0ea523ea5e5f9ffaf4b8aa4']
      assert.deepEqual(await Promise.all(inputs.map(digest)),hashes)
      await repeatWordChecks({page,source,files:inputs,out,selectText,replay})
      assert.deepEqual(await Promise.all(inputs.map(digest)),hashes)
      assert.equal(await digest(source),sha)
      return
    }
    const copy=join(out,'draft-'+randomUUID()+'.docx')
    await copyFile(source,copy)
    try{
      await verifyWordManuscript({page,source:copy,files,out,selectText,replay})
      assert.equal(await digest(copy),sha)
    }finally{await unlink(copy)}
    assert.equal(await digest(source),sha)
    assert.deepEqual(await Promise.all(files.map(digest)),expected)
    return
  }
  if(process.argv.includes('--word-boundaries')){
    await page.locator('.zx-create:enabled').waitFor({timeout:60000})
    await fileAction(page)('新建 Word 文档')
    const frame=page.frameLocator('iframe.zx-office-frame:visible')
    const editor=frame.locator('.ProseMirror').first()
    const {verifyWordBoundaries}=await import('./word-sources-test.mjs')
    const conflict=join(samples,'D-冲突记录.txt')
    assert.equal(await digest(conflict),'89a6af871cd3affc17ebc04b0ba838c816e4b63dc0ea523ea5e5f9ffaf4b8aa4')
    return verifyWordBoundaries({page,frame,editor,selectText,out,files:[...files,conflict],replay})
  }
  await page.locator('.zx-actions nav').getByText('文字',{exact:true}).click()
  const home=page.locator('.wh-home')
  await home.locator('.wh-preview').filter({hasText:'技术架构委员会会议纪要'}).click()
  await home.getByRole('button',{name:'使用模板'}).click()
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  const editor=frame.locator('.ProseMirror').first()
  const target=editor.getByText('【会议结论及意见】',{exact:false}).first()
  await target.waitFor()
  assert.ok((await editor.innerText()).includes('【单位】技术架构委员会'),'Only a neutral master may be used')
  if(process.argv.includes('--word-author')){
    const {verifyWordAuthor}=await import('./word-author-test.mjs')
    return verifyWordAuthor({page,frame,editor,home,target,replay,selectText,out})
  }
  if(replay&&!process.argv.includes('--word-minutes-scope'))await editor.evaluate(()=>{
    const listeners=new Set()
    let injected=0
    Object.assign(window.desktop,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,messages}){
        const send=chunk=>listeners.forEach(fn=>fn({...chunk,requestId}))
        if(window.splitDecision){
          const input=window.splitDecision
          delete window.splitDecision
          send({type:'tool-call',toolCall:{id:crypto.randomUUID(),name:'replace_blocks',input}})
          send({type:'done',stopReason:'tool_calls'})
          window.splitDone=true
          return
        }
        if(window.splitDone){
          send({type:'delta',text:'请核对结论。'})
          send({type:'done',stopReason:'stop'})
          return
        }
        const tools=['replace_selection','add_comment','set_format']
        if(injected<tools.length){
          send({type:'tool-call',toolCall:{name:tools[injected++]}})
          return
        }
        const {材料}=JSON.parse(messages[0].text)
        const byRole=role=>材料.find(m=>m.用途===role)?.片段
        const proposal=byRole('申请')[2].id,decision=byRole('会议记录')?.[3]?.id??''
        send({type:'delta',text:JSON.stringify({status:decision?'difference':'missing',proposal,decision})})
        send({type:'done',stopReason:'stop'})
      },
      async aiStreamCancel(){}
    })
  })
  await editor.evaluate(()=>{
    const stream=window.desktop.aiStream
    window.probes=[]
    window.desktop.aiStream=request=>{
      const {system,messages,tools,zxRun}=request
      const body=JSON.stringify(messages)
      window.probes.push({one:messages.length===1,noHistory:!zxRun&&!body.includes('听取了项目组'),tools:tools?.length,
        proposal:body.includes('项目组申请'),record:body.includes('主持人总结'),
        minutes:system.split('汇报材料仅能证明汇报内容').length-1,review:system.split('优先修正逻辑断点').length-1})
      return stream(request)
    }
  })
  const probes=()=>editor.evaluate(()=>window.probes)
  const track=frame.locator('.ai-track-btn')
  if(await track.getAttribute('aria-pressed')==='true')await track.click()
  if(process.argv.includes('--word-layout')||process.argv.includes('--word-lock')){
    const {verifyMinutesDelivery}=await import('./word-delivery-test.mjs')
    return verifyMinutesDelivery({page,frame,editor,selectText,out,home,replay})
  }
  if(process.argv.includes('--word-minutes-scope')){
    assert.ok(replay||draft,'Use --integrated --live --word-draft')
    const {verifyMinutesScope}=await import('./word-minutes-test.mjs')
    return verifyMinutesScope({page,frame,editor,home,selectText,out,replay})
  }
  if(draft){
    const uploads=[]
    try{
      for(const [i,ext] of ['docx','txt'].entries()){
        const path=join(out,'cowriting-draft-'+randomUUID()+'.'+ext)
        await writeFile(path,await readFile(files[i]),{flag:'wx'})
        uploads.push(path)
      }
      return await verifyDraft({page,frame,editor,home,probes,uploads})
    }finally{await Promise.all(uploads.map(path=>unlink(path)))}
  }
  await target.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  const sentence='会议同意按申请范围上线。'
  const paragraph='会议听取了项目组汇报。'+sentence+'请项目组跟踪验证结果。'
  const ime=await page.context().newCDPSession(page)
  try{
    await ime.send('Input.imeSetComposition',{text:paragraph,selectionStart:paragraph.length,selectionEnd:paragraph.length})
    await ime.send('Input.insertText',{text:paragraph})
  }finally{await ime.detach()}
  await editor.getByText(paragraph,{exact:false}).first().waitFor()
  const accepted=()=>editor.evaluate(el=>{
    const copy=el.cloneNode(true)
    copy.querySelectorAll('.doc-del,.page-gap').forEach(node=>node.remove())
    return copy.textContent
  })
  const initial=await accepted()
  async function checkAdoption(){
    await editor.locator('.doc-del').first().waitFor({state:'attached'})
    assert.equal(await accepted(),initial.replace(sentence,suggestion))
  }
  const original=await editor.innerText()
  const panel=frame.locator('.ai-dock')
  const card=frame.locator('.zx-evidence')
  const chip=name=>panel.locator('.ai-attachment-card').filter({hasText:name})
  const choose=async()=>{
    await selectText(editor,sentence)
    const trigger=frame.locator('.zx-ask-group').getByText('核对依据')
    await trigger.waitFor()
    return trigger
  }
  assert.equal(await frame.locator('.zx-minutes').count(),0)
  await frame.getByRole('button',{name:'AI 校对',exact:true}).waitFor()
  assert.equal((await probes()).length,0)
  console.log('PASS synthetic keyboard input without automatic stream')
  assert.equal(await frame.locator('.zx-materials').count(),0)
  const drop=async()=>{
    const data=await Promise.all(files.map(async path=>({name:basename(path),bytes:[...await readFile(path)]})))
    await editor.evaluate((el,items)=>{
      const dataTransfer=new DataTransfer()
      for(const {bytes,name} of items)dataTransfer.items.add(new File([Uint8Array.from(bytes)],name))
      el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
    },data)
  }
  if(replay)await drop()
  else{
    const drag=await page.context().newCDPSession(page)
    const {x,y,width,height}=await panel.boundingBox()
    try{
      for(const type of ['dragEnter','dragOver','drop'])await drag.send('Input.dispatchDragEvent',{
        type,x:x+width/2,y:y+height/2,data:{items:[],files,dragOperationsMask:1}})
    }finally{await drag.detach()}
  }
  for(const f of files)await chip(basename(f)).waitFor()
  assert.equal(await editor.innerText(),original)
  await panel.screenshot({path:join(out,'cowriting-materials.png')})
  const preview=page.locator('[data-panel-document]')
  if(!replay){
    const input=panel.locator('textarea:visible').first()
    await input.fill('草稿无需发送')
    for(const [i,file] of files.entries()){
      await chip(basename(file)).getByRole('button',{name:/预览/}).click()
      if(i===0)await preview.locator('[data-pdf-page="1"] canvas').waitFor()
      else await preview.locator('[data-textpreview-plain]').filter({hasText:'主持人总结'}).waitFor()
      assert.equal(await preview.locator('strong').first().innerText(),basename(file))
    }
    await preview.getByRole('button',{name:'关闭',exact:true}).click()
    await preview.waitFor({state:'detached'})
    assert.equal(await input.inputValue(),'草稿无需发送')
    await input.fill('')
    assert.equal(await editor.innerText(),original)
    assert.equal((await probes()).length,0)
    console.log('PASS native DOCX and TXT preview without sending or editing')
    if(process.argv.includes('--attachment-preview')){
      assert.deepEqual(await Promise.all(files.map(digest)),expected)
      return
    }
  }
  console.log('PASS A01 drag to composer, unchanged target')
  const strict=frame.getByLabel('本次参考范围')
  const trigger=await choose()
  await strict.selectOption('selected')
  await trigger.click()
  await card.getByText(/请先切换/).waitFor()
  await card.getByText('关闭',{exact:true}).click()
  await contextCheck(editor,frame)
  await card.getByText(/请先切换/).waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+Alt+l')
  await card.getByText(/请先切换/).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await strict.inputValue(),'selected')
  await strict.selectOption('nearby')
  assert.equal((await probes()).length,0)
  console.log('PASS strict selection blocks evidence on toolbar, context menu and keyboard before sending')
  const run=async(record,review,viaMenu=false)=>{
    const count=(await probes()).length
    const start=performance.now()
    const trigger=await choose()
    if(viaMenu)await contextCheck(editor,frame)
    else await trigger.click()
    await card.waitFor()
    await card.getByText('停止',{exact:true}).waitFor({state:'hidden',timeout:100000})
    console.log('result',Math.round(performance.now()-start),'ms',await card.locator('strong').innerText(),(await probes()).at(-1))
    assert.equal(await editor.innerText(),original)
    assert.equal((await probes()).length,count+1)
    assert.deepEqual((await probes()).at(-1),{one:true,noHistory:true,tools:0,proposal:true,record,minutes:1,review})
  }
  if(replay){
    const dirty=page.locator('.zx-status').getByText('未保存',{exact:true})
    await dirty.waitFor()
    for(let i=0;i<3;i++){
      await run(true,0)
      await card.getByRole('button',{name:'重试'}).waitFor()
      await card.getByText('忽略',{exact:true}).click()
    }
    await dirty.waitFor()
    await page.keyboard.press('Control+z')
    await target.waitFor()
    await page.keyboard.press('Control+y')
    await editor.getByText(paragraph,{exact:false}).first().waitFor()
    assert.equal(await editor.innerText(),original)
    console.log('PASS B01 injected replacement, comment, formatting rejected')
  }
  if(!replay){
    await chip('B-会议转录.txt').locator('.zx-attachment-open').click()
    await preview.locator('[data-textpreview-plain]').waitFor()
  }
  await chip('B-会议转录.txt').locator('.ai-attachment-thumb-remove').click()
  await preview.waitFor({state:'detached'})
  await chip('B-会议转录.txt').waitFor({state:'detached'})
  await run(false,0)
  await card.getByText(/缺少可核实/).waitFor()
  assert.equal(await card.getByText('采用').count(),0)
  await card.getByText('忽略').click()
  console.log('PASS D02 no approval from proposal alone')
  await drop()
  await chip('B-会议转录.txt').waitFor()
  await run(true,0,true)
  const suggestion='会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。'
  assert.ok((await card.innerText()).includes(suggestion))
  for(const label of ['A-上会报告.docx · 第 3 段','B-会议转录.txt · 第 4 行'])await card.getByText(label).click()
  assert.match(await card.locator('mark').first().innerText(),/申请在 5 个系统/)
  assert.match(await card.locator('mark').last().innerText(),/主持人总结/)
  const cdp=await page.context().newCDPSession(page)
  try{
    for(const width of [1024,1440])for(const theme of ['dark','light']){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:false})
      await page.emulateMedia({colorScheme:theme})
      assert.equal(await card.count(),1)
      await card.screenshot({path:join(out,'cowriting-'+width+'-'+theme+'.png')})
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth))
    }
  }finally{await cdp.send('Emulation.clearDeviceMetricsOverride');await cdp.detach()}
  const scroll=()=>editor.evaluate(el=>{
    const offsets=[]
    for(let p=el;p;p=p.parentElement)if(p.scrollHeight>p.clientHeight)offsets.push(p.scrollTop)
    return offsets
  })
  // Wait for the iframe to finish repaginating after restoring the native viewport.
  await editor.evaluate(()=>document.fonts.ready.then(()=>new Promise(resolve=>{
    let size='',stable=0,frames=0
    function sample(){
      const current=[innerWidth,innerHeight,document.querySelector('.ProseMirror').getBoundingClientRect().top].join(',')
      stable=current===size?stable+1:0
      size=current
      if(stable>=10||++frames>=120)resolve()
      else requestAnimationFrame(sample)
    }
    sample()
  })))
  const before=await scroll()
  await page.keyboard.press('F6')
  assert.ok(await card.evaluate(el=>el===document.activeElement))
  await page.keyboard.press('Escape')
  await card.waitFor({state:'detached'})
  assert.ok(await editor.evaluate(el=>el.contains(document.activeElement)))
  assert.deepEqual(await scroll(),before)
  console.log('PASS right-click, evidence, keyboard return to editor without scrolling')
  assert.equal(await editor.innerText(),original)
  console.log('PASS D01 correct final decision and source locations, ignore unchanged')
  if(replay){
    await frame.locator('.ai-panel-collapse').click()
    await frame.locator('.ai-dock.collapsed').waitFor({state:'attached'})
    await run(true,0)
    await card.getByText('采用').click()
    await checkAdoption()
    await page.keyboard.press('Control+z')
    await editor.getByText(paragraph,{exact:false}).first().waitFor()
    assert.equal(await editor.innerText(),original)
    console.log('PASS C02 collapsed assistant with no manual skill')
    await run(true,0)
    await page.keyboard.insertText('人工保留。')
    await card.getByText(/原句已变化/).waitFor()
    assert.equal(await card.getByText('采用').count(),0)
    await card.getByText('关闭',{exact:true}).click()
    assert.equal(await editor.innerText(),original.replace(sentence,'人工保留。'))
    await page.keyboard.press('Control+z')
    await editor.getByText(paragraph,{exact:false}).first().waitFor()
    await frame.locator('.ai-rail').click()
    console.log('PASS hand edit invalidates the suggestion')
  }
  const plus=frame.locator('.ai-plus-btn:visible').first()
  await plus.click()
  const root=frame.locator('.ai-plus-item:not(.ai-plus-manage)')
  if(await root.count())await root.last().click()
  await frame.locator('.ai-plus-skill').filter({hasText:'审阅修改'}).first().click()
  await page.keyboard.press('Escape')
  await frame.locator('.ai-panel-collapse').click()
  await frame.locator('.ai-dock.collapsed').waitFor({state:'attached'})
  await run(true,1)
  if(replay){
    // Simulate a policy change in a second window without the local menu's event.
    const previous=await page.evaluate(()=>{
      const key='zx-office.skills.docs'
      const prior=localStorage.getItem(key)
      localStorage.setItem(key,JSON.stringify(['审阅修改']))
      return prior
    })
    try{
      await card.getByText('采用').click()
      await card.getByText('正文、权限或材料已变化，请重新选择。').waitFor()
      assert.equal(await editor.innerText(),original)
      await card.getByText('关闭',{exact:true}).click()
    }finally{
      await page.evaluate(prior=>{
        const key='zx-office.skills.docs'
        if(prior===null)localStorage.removeItem(key)
        else localStorage.setItem(key,prior)
      },previous)
    }
    console.log('PASS revoked manual rule blocked adoption without a local menu event')
    await run(true,1)
  }
  const count=(await probes()).length
  await card.getByText('采用').click()
  await checkAdoption()
  assert.equal((await probes()).length,count)
  await page.keyboard.press('Control+z')
  await editor.getByText(paragraph,{exact:false}).first().waitFor()
  assert.equal(await editor.innerText(),original)
  assert.deepEqual(await Promise.all(files.map(digest)),expected)
  console.log('PASS E01 C02 B02 D03 collapsed assistant, apply once, undo once, both originals intact')
  await page.keyboard.press('Control+y')
  await checkAdoption()
  const saved=join(out,'cowriting-'+randomUUID()+'.docx')
  const click=fileAction(page)
  await Promise.all([click('另存为'),nativePicker(saved)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  const sha=await digest(saved)
  await click('新建')
  await editor.getByText('【议题】',{exact:false}).first().waitFor({state:'detached'})
  await goHome(page)
  await home.getByRole('button',{name:'最近文件',exact:true}).click()
  await home.locator('.zx-file').filter({hasText:basename(saved)}).click()
  await checkAdoption()
  assert.ok((await accepted()).includes(paragraph.replace(sentence,suggestion)))
  assert.equal(await digest(saved),sha)
  console.log('PASS native save as, fresh document and reopen SHA256',sha)
}

async function contextCheck(editor,frame){
  const position=await editor.evaluate(el=>{
    const range=getSelection().getRangeAt(0)
    // With larger body fonts the selected line may sit below the visible page.
    range.startContainer.parentElement.scrollIntoView({block:'center',behavior:'instant'})
    const rect=range.getClientRects()[0]
    const bounds=el.getBoundingClientRect()
    return {x:rect.left+rect.width/2-bounds.left-el.clientLeft,y:rect.top+rect.height/2-bounds.top-el.clientTop}
  })
  await editor.click({button:'right',position})
  await frame.locator('.ctx-item').filter({hasText:'核对依据'}).click({timeout:4000})
}

async function verifyDraft({page,frame,editor,home,probes,uploads}){
  const panel=frame.locator('.ai-dock')
  const chips=panel.locator('.ai-attachment-card')
  // A page number can be rendered inside a sentence by the pagination widget.
  const body=()=>editor.evaluate(el=>{
    const copy=el.cloneNode(true)
    copy.querySelectorAll('.page-gap').forEach(node=>node.remove())
    return Array.from(copy.querySelectorAll('p'),node=>node.textContent).join('\n')
  })
  const original=await body()
  for(const [i,file] of uploads.entries()){
    assert.equal(await digest(file),expected[i])
    await frame.locator('.ai-plus-btn:visible').first().click()
    await Promise.all([frame.locator('.ai-plus-item').first().click(),nativePicker(file)])
    await chips.nth(i).waitFor({timeout:8000}).catch(async err=>{
      console.log('Attachment status',await frame.locator('.zx-evidence').allInnerTexts())
      throw err
    })
  }
  assert.equal(await body(),original)
  assert.equal((await probes()).length,0)
  assert.equal(await frame.locator('.zx-materials').count(),0)
  console.log('PASS two native file dialogs, no automatic generation')
  await panel.screenshot({path:join(out,'draft-attachments.png')})
  await editor.evaluate(()=>window.addEventListener('zx-minutes-receipt',({detail})=>{window.draftReceipt=detail},{once:true}))
  async function send(instruction){
    const start=Date.now()
    const composer=panel.locator('textarea:visible').first()
    await composer.fill(instruction)
    const writing=frame.locator('html[data-zx-writing]')
    await composer.press('Enter')
    try{
      // An exact local excerpt may finish before the first animation frame.
      await editor.evaluate(async()=>{
        for(let i=0;i<150;i++){
          if(window.draftReceipt||document.documentElement.hasAttribute('data-zx-writing'))return
          await new Promise(resolve=>setTimeout(resolve,100))
        }
        throw Error('未启动写作，也没有本地执行回执')
      })
      await writing.waitFor({state:'detached',timeout:180000})
    }finally{
      const receipt=await editor.evaluate(()=>{const r=window.draftReceipt;delete window.draftReceipt;return r})
      if(receipt)console.log('Draft receipt',Date.now()-start,'ms',JSON.stringify(receipt))
      console.log('Word model input', (await probes())?.at(-1))
      console.log('Word input scope',await editor.evaluate(()=>window.sent?.at(-1)))
      console.log('Reply', (await panel.innerText()).slice(-320))
    }
  }
  await send('请根据上传的上会报告和会议转录，起草一份完整的技术架构委员会会议纪要，直接填入当前模板。未提供的信息保留待填。')
  const text=await body()
  const summary='会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。'
  assert.ok(text.includes(summary)&&text.includes('星桥组件')&&/5\s*个系统/.test(text),text.slice(0,340))
  for(const field of ['单位','会议日期','主持人','参会人员'])assert.ok(text.includes('【'+field+'】'))
  assert.doesNotMatch(text,/纸舟|尚待(?:会议)?审议|【议题】|【汇报情况】|【会议结论及意见】/)
  assert.equal(await panel.locator('.ai-msg-user .ai-attachment-card').count(),2)
  assert.equal(await panel.locator('.ai-attachments .ai-attachment-card').count(),0)
  assert.equal(await frame.locator('.zx-minutes').count(),0)
  await panel.screenshot({path:join(out,'draft-message-files.png')})
  await editor.screenshot({path:join(out,'draft-written.png')})
  console.log('PASS one instruction, proposal distinct from decision, missing fields retained')
  await editor.click()
  await page.keyboard.press('Control+z')
  await editor.getByText('【会议结论及意见】',{exact:false}).first().waitFor()
  assert.equal(await body(),original)
  await page.keyboard.press('Control+y')
  await editor.getByText('会议仅同意',{exact:false}).first().waitFor()
  assert.ok((await body()).includes(summary))
  const beforeDetails=await body()
  const calls=(await probes()).length
  const detail='会议日期是2026年11月18日，期号是2026年第9期（总第104期），主持人方甲，记录人陈乙，单位云桥技术中心。请只填写会议日期、年度、期号、总期号、主持人、记录人和单位，其他内容不动。'
  const filled=beforeDetails.replace('【会议日期】','2026年11月18日').replace('【年度】','2026').replace('【期号】','9')
    .replace('【总期号】','104').replaceAll('【主持人】','方甲').replace('【记录人】','陈乙').replace('【单位】','云桥技术中心')
  const fill=async()=>{
    const input=panel.locator('textarea:visible').first()
    await input.fill(detail)
    await input.press('Enter')
    await editor.getByText('陈乙',{exact:false}).first().waitFor({timeout:12000})
    await frame.locator('html[data-zx-writing]').waitFor({state:'detached'})
    assert.equal(await body(),filled)
    assert.equal((await probes()).length,calls)
    assert.equal(await panel.locator('.ai-msg-user .ai-attachment-card').count(),2)
  }
  await fill()
  await editor.focus()
  await page.keyboard.press('Control+z')
  await editor.getByText('【记录人】',{exact:false}).first().waitFor()
  assert.equal(await body(),beforeDetails)
  await fill()
  await panel.screenshot({path:join(out,'draft-dialog.png')})
  console.log('PASS employee dialogue fills seven fields in eight positions, one undo, no extra model request')
  const saved=join(out,'cowriting-'+randomUUID()+'.docx')
  const click=fileAction(page)
  await Promise.all([click('另存为'),nativePicker(saved)])
  await page.getByText('未保存',{exact:true}).waitFor({state:'hidden'})
  const sha=await digest(saved)
  console.log('PASS undo/redo and native save',sha)
  await click('新建')
  await editor.getByText('陈乙',{exact:false}).first().waitFor({state:'detached'})
  await chips.first().waitFor({state:'detached'})
  assert.equal(await chips.count(),0)
  await goHome(page)
  await home.getByRole('button',{name:'最近文件',exact:true}).click()
  await home.locator('.zx-file').filter({hasText:basename(saved)}).click()
  await editor.getByText('会议仅同意',{exact:false}).first().waitFor()
  assert.ok((await body()).includes(summary))
  assert.equal(await body(),filled)
  await panel.locator('.ai-msg-historic .ai-attachment-card').nth(1).waitFor({state:'attached'})
  await panel.locator('.ai-msg-historic .zx-attachment-open').nth(1).click()
  const preview=page.locator('[data-panel-document]')
  await preview.locator('[data-textpreview-plain]').filter({hasText:'主持人总结'}).waitFor()
  await preview.getByRole('button',{name:'关闭',exact:true}).click()
  await panel.screenshot({path:join(out,'draft-reopened.png')})
  assert.equal(await panel.locator('.ai-attachments .ai-attachment-card').count(),0)
  assert.equal(await digest(saved),sha)
  assert.deepEqual(await Promise.all(uploads.map(digest)),expected)
  console.log('PASS isolated blank document, restored attachments on reopen and unmodified originals')
  await editor.evaluate(()=>{
    const stream=window.desktop.aiStream
    const history=window.desktop.zxHistory
    window.sent=[]
    window.reads=0
    window.desktop.zxHistory=request=>{
      if(request.op==='sources-read'){
        window.reads++
        window.sourceRequest=request
      }
      return history(request)
    }
    window.desktop.aiStream=request=>{
      const body=JSON.stringify(request.messages)
      window.sent.push({strict:!!request.zxSelectionOnly,noHistory:!!request.zxNoHistory,
        selectedDecision:body.includes('会议仅同意'),onlySelection:!body.includes('【参会人员】'),report:body.includes('申请事项'),minutes:body.includes('委员甲'),
        tools:(request.tools??[]).map(t=>t.name)})
      return stream(request)
    }
  })
  const select=async(text=summary)=>{
    await selectText(editor,text)
    await frame.locator('.zx-ask-group').waitFor()
  }
  const requests=()=>editor.evaluate(()=>window.sent)
  const box=frame.getByLabel('本次参考范围')
  await select()
  await box.selectOption('selected')
  await send('只回答选中结论允许在哪个环境开展验证，勿改正文。')
  const strict=await requests()
  assert.ok(strict.length&&strict.every(r=>r.strict&&!r.report&&!r.minutes&&r.onlySelection&&!r.tools.length))
  assert.equal(await editor.evaluate(()=>window.reads),0)
  if(await box.count())assert.equal(await box.inputValue(),'nearby')
  console.log('PASS strict no reads and no source text',strict.length)
  const before=await body()
  await select(summary.split('，')[0])
  await send('请按上传的转录仅改选中的半句。使用 replace_selection 把“会议仅同意”改成“会议决定仅允许”，其余逐字保留。')
  const edited=(await requests()).slice(strict.length)
  console.log('Selection requests',edited)
  assert.ok(edited.some(r=>r.tools.includes('replace_selection'))&&edited.every(r=>r.noHistory&&r.report&&r.minutes&&r.onlySelection&&r.tools.every(t=>t==='replace_selection')))
  assert.equal(await body(),before.replace(summary,summary.replace('会议仅同意','会议决定仅允许')))
  await editor.focus()
  await page.keyboard.press('Control+z')
  await editor.getByText('会议仅同意',{exact:false}).first().waitFor()
  assert.ok((await body()).includes(summary))
  assert.equal(await body(),before)
  console.log('PASS source-aware selection with exact surrounding text and one undo')
  const isolated=await editor.evaluate(async()=>{
    const req=window.sourceRequest
    delete window.sourceRequest
    if(!req?.workspace||!req.file||!req.id)return false
    const workspace=crypto.randomUUID()
    const other=await window.desktop.zxHistory({...req,workspace,op:'sources-list'})
    if(!Array.isArray(other)||other.length)return false
    try{await window.desktop.zxHistory({...req,workspace})}catch{return true}
    return false
  })
  assert.ok(isolated)
  console.log('PASS same file in a different workspace has no links and cannot reuse a read ticket')
  await panel.locator('.ai-plus-btn:visible').first().click()
  const active=panel.getByRole('menuitem',{name:/停止使用/})
  await active.nth(1).click()
  await active.nth(1).waitFor({state:'detached'})
  await panel.locator('.ai-plus-btn:visible').first().click()
  assert.equal(await chips.count(),2)
  const offset=(await requests()).length
  await send('只回答当前附件中的项目组申请涉及几个系统，不改正文。')
  const answer=await panel.locator('.ai-msg-assistant').last().innerText()
  assert.match(answer,/5\s*个|五个/)
  assert.doesNotMatch(answer,/会议决定|2\s*个系统|两个系统/)
  assert.ok((await requests()).slice(offset).every(r=>!r.selectedDecision))
  await panel.getByRole('button',{name:'新对话',exact:true}).click()
  await panel.locator('.ai-msg-user').first().waitFor({state:'detached'})
  assert.equal(await chips.count(),0)
  const next=(await requests()).length
  assert.ok(next>offset)
  await send('只回答当前上会报告的申请数量，不改正文。')
  const after=(await requests()).slice(offset)
  assert.ok((await requests()).length>next)
  console.log('After removal in original and new chats',after)
  assert.ok(after.every(r=>r.noHistory&&r.report&&!r.minutes&&!r.selectedDecision&&!r.tools.length))
  assert.equal(await body(),before)
  assert.deepEqual(await Promise.all(uploads.map(digest)),expected)
  assert.equal(await digest(saved),sha)
  console.log('PASS removed transcript omitted from next request and disk unchanged')
  const count=(await requests()).length
  const composer=panel.locator('textarea:visible').first()
  await appendFile(uploads[0],'synthetic-change')
  await composer.fill('请根据附件补充申请范围。')
  await composer.press('Enter')
  await panel.getByText(/未发送。请检查附件/).first().waitFor()
  assert.equal((await requests()).length,count)
  assert.equal(await body(),before)
  assert.deepEqual(await Promise.all(files.map(digest)),expected)
  console.log('PASS modified disposable file blocked before model, source hashes verified')
}
