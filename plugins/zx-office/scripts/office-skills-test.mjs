import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

export async function verifyOfficeSkills({page,kind,out,app,shared=false,attach=false}){
  const frame=page.frameLocator('iframe.zx-office-frame:visible')
  if(app&&process.argv.includes('--demand'))return verifyDemand({page,frame,kind,app})
  const button=frame.locator('.ai-plus-btn:visible').first()
  const item=title=>frame.locator('.ai-plus-skill').filter({hasText:title}).first()
  const own={docs:'公文校核',sheets:'数据核对',slides:'集团汇报选版'}[kind]
  const open=async()=>{
    await button.click({timeout:20000})
    const root=frame.locator('.ai-plus-item:not(.ai-plus-manage)')
    if(await root.count())await root.last().click()
    await frame.locator('.ai-plus-manage').waitFor()
    await frame.getByText('正在读取技能…').waitFor({state:'hidden'})
    const alert=frame.locator('.ai-plus-pop [role=alert]')
    if(await alert.count())throw Error(await alert.innerText())
  }
  const close=async()=>button.click()
  const manage=frame.locator('.ai-plus-manage')
  for(const [scheme,width] of app?[['dark',1040],['light',1410]]:[['light',1366]]){
    if(app)await app.evaluate(({BrowserWindow},w)=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.setContentSize(w,810)
      win.showInactive()
    },width)
    await page.emulateMedia({colorScheme:scheme})
    await open()
    await item(own).waitFor()
    if(shared)await item('office-test-sample').waitFor({timeout:4000})
    const menu=frame.locator('.ai-plus-pop')
    const clip=await menu.boundingBox()
    assert.ok(clip&&clip.width>180&&clip.y>=0)
    const path=join(out,'skills-'+kind+'-'+scheme+'.png')
    if(app){
      const data=await app.evaluate(async({BrowserWindow},bounds)=>{
        const box=Object.fromEntries(Object.entries(bounds).map(([k,v])=>[k,Math.round(v)]))
        return (await BrowserWindow.getAllWindows()[0].webContents.capturePage(box)).toPNG().toString('base64')
      },clip)
      await writeFile(path,Buffer.from(data,'base64'))
    }else await page.screenshot({clip,path})
    await manage.click()
    await item(own).click()
    await frame.locator('.ai-plus-skill[aria-checked=false]').filter({hasText:own}).waitFor()
    await close()
    await open()
    assert.equal(await item(own).count(),0)
    await manage.click()
    await item(own).click()
    await frame.locator('.ai-plus-skill[aria-checked=true]').filter({hasText:own}).waitFor()
    await manage.click()
    await item(own).click()
    assert.equal(await item(own).getAttribute('aria-checked'),'true')
    if(!attach)await item(own).click()
    await close()
    if(process.argv.includes('--hints')){
      const draft=frame.locator('.ai-input-box textarea:visible,.ai-composer textarea:visible').first()
      await draft.fill({slides:'请为集团汇报选择版式',docs:'检查这份请示的主送机关',sheets:'查找订单号重复的行和空值'}[kind])
      const hint=frame.locator('.zx-skill-hint')
      await page.waitForTimeout(400)
      assert.equal(await hint.count(),0)
      await open()
      await item(own).click()
      await close()
      await hint.filter({hasText:own}).waitFor({timeout:4000})
      if(app){
        const bounds=await hint.boundingBox()
        assert.ok(bounds&&bounds.y>=0&&bounds.width>180)
        const data=await app.evaluate(async({BrowserWindow},rect)=>{
          const clip=Object.fromEntries(Object.entries(rect).map(([k,v])=>[k,Math.round(v)]))
          return (await BrowserWindow.getAllWindows()[0].webContents.capturePage(clip)).toPNG().toString('base64')
        },bounds)
        await writeFile(join(out,'hint-'+kind+'-'+scheme+'.png'),Buffer.from(data,'base64'))
      }
      await hint.filter({hasText:'本次使用'}).waitFor()
      await open()
      assert.equal(await item(own).getAttribute('aria-checked'),'true')
      await item(own).click()
      await close()
      await draft.fill('')
      await hint.waitFor({state:'detached'})
      await draft.fill('不要使用'+own)
      assert.equal(await hint.count(),0)
      await draft.fill('')
    }
    console.log('PASS skill picker',kind,scheme,width)
  }
}

async function verifyDemand({page,frame,kind,app}){
  if(kind==='sheets'){
    await app.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0]
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.showInactive()
    })
    await frame.locator('#univer-container').waitFor({timeout:30000})
    await page.locator('.zx-book-title').filter({hasText:/xlsx/i}).waitFor()
    await frame.locator('#univer-container').evaluate(async el=>{
      for(let i=0;i<100;i++){
        if(el.ownerDocument.defaultView.__genofficeDebug?.univerAPI?.getActiveWorkbook()?.getActiveSheet())return
        await new Promise(resolve=>setTimeout(resolve,100))
      }
      throw Error('未检测到已加载的测试工作表')
    })
  }
  const {discoverOffice}=await import('../src/office-route.ts')
  const requests=[]
  await page.exposeFunction('discoverOffice',async input=>{
    assert.equal(input.kind,kind)
    requests.push(input.select)
    return discoverOffice({},undefined,input,new AbortController().signal)
  })
  await page.evaluate(()=>{
    const previous=window.fetch
    window.fetch=async (url,init)=>{
      const input=JSON.parse(init?.body||'{}')
      if(input.op!=='officeDiscover')return previous(url,init)
      return Response.json({value:await window.discoverOffice(input)})
    }
  })
  const input=frame.locator(kind==='sheets'?'.ai-composer textarea:visible':'.ai-dock textarea:visible').first()
  const entries=await discoverOffice({},undefined,{kind,query:'核对资料',hidden:[],select:[]},new AbortController().signal)
  const {officeSkills}=await import('../src/office-skills.ts')
  const name=entries[0].name
  const body=await officeSkills({},undefined,kind,name,true)
  const policy=process.argv.includes('--run-policy')
  await input.evaluate((_,{kind,body,policy})=>{
    const api=kind==='docs'?window.desktop:kind==='slides'?window.slidesApi:window.desktopApi
    const listeners=new Set()
    const turns=window.testTurns=[]
    window.receipts=[]
    window.addEventListener('zx-office-receipt',event=>window.receipts.push(event.detail))
    Object.assign(api,{
      onAiStream(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
      async aiStream({requestId,tools,system,messages}){
        const emit=c=>listeners.forEach(fn=>fn({...c,requestId}))
        turns.push({offered:tools.map(t=>t.name),tool:tools?.some(t=>t.name==='load_office_skill'),loaded:system.includes(body),leaked:JSON.stringify(messages).includes(body)})
        if(turns.length===1)emit({type:'tool-call',toolCall:{name:'load_office_skill',id:crypto.randomUUID(),input:{ids:[1]}}})
        else if(policy&&turns.length===2)emit({type:'tool-call',toolCall:{name:'unlisted_write',id:crypto.randomUUID(),input:{}}})
        else emit({type:'delta',text:policy?'已修改并保存文档。':'合成样本检查结束'})
        emit({type:'done'})
      }
    })
  },{kind,body,policy})
  if(kind==='sheets')await input.click()
  await input.fill('请核对当前内容的数据与格式，只回复检查结果。')
  if(kind==='sheets')await frame.locator('.ai-send-btn:visible').first().click()
  else await input.press('Enter')
  try{
    await frame.getByText(policy?'本次仅查看，未修改或保存文件':'合成样本检查结束',{exact:false}).first().waitFor()
  }catch(error){
    console.log('Demand probe',kind,requests,await input.evaluate(()=>window.testTurns),
      (await frame.locator(kind==='sheets'?'.copilot':'.ai-dock').first().innerText()).slice(-170))
    throw error
  }
  assert.deepEqual(requests,[[],[name]])
  const turns=await input.evaluate(()=>window.testTurns)
  assert.equal(turns[0].tool,true)
  assert.deepEqual(turns.map(t=>t.loaded),policy?[false,true,true]:[false,true])
  if(policy){
    const [receipt]=await input.evaluate(()=>window.receipts)
    assert.equal(receipt.editor,kind)
    assert.equal(receipt.readOnly,true)
    assert.equal(receipt.errors,1)
    assert.equal(receipt.changes,0)
    assert.equal(receipt.calls,2)
    assert.equal(receipt.status,'done')
    for(const turn of turns)assert.ok(turn.offered.every(tool=>/^(load_office_skill|read_|get_|list_|find_cells)/.test(tool)||kind==='sheets'&&['aggregate_range','trace_precedents','trace_dependents','load_guide','compare_attached_workbooks','reconcile_receivables','audit_staff_records'].includes(tool)))
    assert.equal(await frame.getByText('已修改并保存文档。',{exact:true}).count(),0)
    console.log('PASS read-only tools, rejected forged write, corrected claim, receipt',kind)
  }
  assert.ok(turns.every(t=>!t.leaked))
  console.log('PASS on-demand skill discovery and ephemeral instructions',kind)
}
