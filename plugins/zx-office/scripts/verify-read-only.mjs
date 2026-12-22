import assert from 'node:assert/strict'
import {join} from 'node:path'
import {requireKw} from './dev-paths.mjs'

// A visible slide title distinguishes body text from the edited presenter notes.
export function titledDeck(bytes){
  const {zipSync,unzipSync,strToU8,strFromU8}=requireKw('fflate')
  const parts=unzipSync(bytes),path='ppt/slides/slide1.xml'
  const title='<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'+
    '<p:spPr><a:xfrm><a:off x="200000" y="200000"/><a:ext cx="5000000" cy="600000"/></a:xfrm>'+
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'+
    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>PreviewSlide</a:t></a:r></a:p></p:txBody></p:sp>'
  parts[path]=strToU8(strFromU8(parts[path]).replace('</p:spTree>',title+'</p:spTree>'))
  return Buffer.from(zipSync(parts))
}

export function trackConnection(){
  if(!['/docs/','/sheets/','/slides/'].includes(location.pathname))return
  const Socket=window.WebSocket
  window.WebSocket=class extends Socket {
    constructor(...args){
      super(...args)
      if(new URL(this.url).pathname===location.pathname)
        this.addEventListener('open',()=>{window.closeTestOfficeSocket=()=>this.close()},{once:true})
    }
  }
}

export async function verifyReadOnly({page,shell,frame,kind,editor,logs}){
  const id=new URL(frame.url()).searchParams.get('id')
  const results=await shell.evaluate(async({id,editor,kind})=>{
    const request=(kind,id,credentials='include')=>fetch(editor+'/preview?'+new URLSearchParams({id,kind}),{credentials}).then(r=>r.status)
    return [await request(kind,id,'omit'),await request(kind==='docs'?'slides':'docs',id),await request(kind,'../'+id)]
  },{kind,editor,id})
  assert.deepEqual(results,[401,403,403])
  const digest=()=>shell.evaluate(async url=>{
    const r=await fetch(url,{credentials:'include'})
    if(!r.ok)throw Error('工作副本不可用')
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())))
  },editor+'/download?kind='+kind+'&id='+id)
  const before=await digest()
  const open=shell.getByRole('button',{name:'只读预览',exact:true})
  const region=shell.getByRole('region',{name:'只读预览'})
  const retry=async()=>{
    await region.getByRole('button',{name:'重新打开编辑器'}).click()
    await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:15000})
    const current=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    assert.equal(new URL(current.url()).searchParams.get('id'),id)
    return current
  }
  const close=target=>target.evaluate(()=>window.closeTestOfficeSocket())
  if(kind==='docs'){
    await frame.locator('.ProseMirror').first().click()
    await page.keyboard.type('PendingPreview')
    await shell.getByText('未保存',{exact:true}).waitFor()
    await close(frame)
    const reconnect=shell.getByRole('button',{name:'重新连接'})
    await reconnect.waitFor()
    assert.equal(await open.count(),0)
    page.once('dialog',d=>d.dismiss())
    await reconnect.click()
    await frame.getByText('PendingPreview',{exact:false}).first().waitFor()
    page.once('dialog',d=>d.accept())
    await reconnect.click()
    await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:15000})
    frame=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await frame.getByText('WebAcceptance',{exact:false}).first().waitFor()
    console.log('PASS disconnected unsaved preview blocked and cancel preserves text')
  }
  await close(frame)
  await open.click()
  const article=region.locator('article')
  const waitForBody=()=>shell.waitForFunction(value=>document.querySelector('[aria-label="只读预览"] article')?.textContent.includes(value),
    {docs:'WebAcceptance',sheets:'A1　5',slides:'PreviewSlide'}[kind])
  await waitForBody()
  assert.equal(await region.locator('[contenteditable=true],input,textarea').count(),0)
  if(kind==='slides')assert.ok(!(await article.innerText()).includes('WebAcceptance'))
  assert.deepEqual(await digest(),before)
  const scheme=kind==='sheets'?'dark':'light'
  await page.emulateMedia({colorScheme:scheme})
  await page.setViewportSize({width:kind==='sheets'?1024:1366,height:850})
  assert.ok(await region.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await region.screenshot({path:join(logs,'read-only-'+kind+'-'+scheme+'.png')})
  if(kind==='sheets'){
    const stale=[]
    const watch=request=>{
      const url=new URL(request.url())
      if(url.origin===editor&&['/disk','/assistant'].includes(url.pathname)&&url.searchParams.get('id')===id)
        stale.push(url.pathname)
    }
    page.on('request',watch)
    try{
      await region.getByText('返回首页',{exact:true}).click()
      await shell.locator('.zx-file[data-kind=sheets]').click()
      await open.click()
      await waitForBody()
      assert.deepEqual(stale,[],'断开后不能请求活动编辑器的磁盘状态和模型')
    }finally{page.off('request',watch)}
    console.log('PASS disconnected revisit sends no disk or assistant request')
  }
  const current=await retry()
  assert.deepEqual(await digest(),before)
  if(kind==='docs')assert.ok(!(await current.locator('.ProseMirror').first().innerText()).includes('PendingPreview'))
  if(kind==='sheets')await current.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B1').getFormula()==='=A1*3')
  if(kind==='slides')await current.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='WebAcceptance')
  await page.emulateMedia({colorScheme:'light'})
  await page.setViewportSize({width:1366,height:850})
  console.log('PASS disconnected read-only, access guards, unchanged bytes and retry',kind)
}
