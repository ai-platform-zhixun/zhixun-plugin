import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {titledDeck} from '../scripts/verify-read-only.mjs'
import {change} from './save-as-visit.mjs'

export async function verifyRecoveries({page,editor,url,child,waitForForwarder,blank}){
  page.setDefaultTimeout(18000)
  const formats={docs:'docx',sheets:'xlsx',slides:'pptx'}
  const originals=new Map()
  const command=async(input,line)=>{
    let text=''
    const signal=AbortSignal.timeout(45000)
    child.stdin.write(input+'\n')
    while(!text.includes(line)){
      const [data]=await once(child.stdout,'data',{signal})
      text+=data.toString()
    }
    return text
  }
  async function waitForDrafts(){
    const start=Date.now()
    for(;;){
      const text=await command('check-drafts','draft-end')
      const missing=Object.values(formats).filter(ext=>!text.includes('draft-'+ext))
      if(!missing.length)break
      if(Date.now()-start>70000)throw Error('Missing recovery files '+missing.join(','))
      await sleep(1000)
    }
    console.log('PASS native Word, Excel and PowerPoint checkpoints after ms',Date.now()-start)
  }
  const list=()=>page.evaluate(async editor=>(await fetch(editor+'/files',{credentials:'include'})).json(),editor)
  const download=async(kind,id)=>Buffer.from(await page.evaluate(async({editor,id,kind})=>{
    const res=await fetch(editor+'/download?kind='+kind+'&id='+id,{credentials:'include'})
    if(!res.ok)throw Error('download '+res.status)
    return [...new Uint8Array(await res.arrayBuffer())]
  },{editor,id,kind}))
  let shell
  const openHome=async()=>{
    await page.goto(url)
    shell=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
    await shell.waitForSelector('.zx-open:enabled')
  }
  const home=async()=>{
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.waitForSelector('.zx-open:enabled')
  }
  const active=async()=>{
    await shell.waitForSelector('.zx-status fieldset:enabled')
    return (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
  }
  const recent=name=>shell.locator('.zx-file').filter({hasText:name}).first().click()
  const id=frame=>new URL(frame.url()).searchParams.get('id')
  const dirty=()=>shell.getByText('未保存',{exact:true}).waitFor()
  await openHome()
  for(const [kind,ext] of Object.entries(formats)){
    const bytes=kind==='slides'?titledDeck(blank(ext)):blank(ext)
    await shell.locator('input[type=file]').first().setInputFiles({name:'改稿.'+ext,mimeType:'application/octet-stream',buffer:bytes})
    const frame=await active()
    originals.set(kind,{bytes,key:id(frame)})
    await change(frame,kind)
    await dirty()
    await home()
  }
  await waitForDrafts()
  for(const [kind,{key,bytes}] of originals){
    assert.ok((await download(kind,key)).equals(bytes))
    assert.deepEqual(await page.evaluate(async({editor,kind,key})=>{
      const post=(id,credentials)=>fetch(editor+'/discard?id='+id+'&kind='+kind,{method:'POST',body:'',credentials}).then(res=>res.status)
      return [await post(key,'omit'),await post(crypto.randomUUID()+key.slice(-5),'include')]
    },{editor,kind,key}),[401,403])
  }
  assert.equal((await list()).length,3)
  console.log('PASS private drafts, unchanged published files and discard authorization')
  const start=Date.now()
  await command('restart','zx-office ready')
  await waitForForwarder()
  page.on('dialog',dialog=>dialog.accept())
  await openHome()
  const rows=await list()
  assert.equal(rows.length,6)
  console.log('PASS server restart and return to recent files ms',Date.now()-start)
  const temp=await mkdtemp(join(import.meta.dirname,'../.evidence/office-dual-runtime/verify-'))
  try{
    for(const [kind,ext] of Object.entries(formats)){
      const {key,bytes}=originals.get(kind)
      const row=rows.find(item=>item.kind===kind&&item.name.startsWith('改稿-恢复-'))
      assert.ok(row&&row.key!==key&&!row.delivery)
      assert.ok((await download(kind,key)).equals(bytes))
      await writeFile(join(temp,'manual.'+ext),await download(kind,row.key),{flag:'wx'})
      await recent(row.name)
      const frame=await active()
      assert.equal(id(frame),row.key)
      if(kind==='docs')await frame.locator('.ProseMirror').filter({hasText:'WebAcceptance'}).first().waitFor()
      if(kind==='sheets')await frame.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B1').getValue()===15)
      if(kind==='slides')await frame.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='WebAcceptance')
      await change(frame,kind,true)
      await dirty()
      await home()
      console.log('PASS recovery content and continued editing',kind)
    }
    if(process.argv.includes('--office')||process.env.ZX_OFFICE_MATERIAL_TEST==='1')
      execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-STA','-File',join(import.meta.dirname,'../scripts/verify-web-office.ps1'),temp],{windowsHide:true,stdio:'inherit'})
  }finally{await rm(temp,{recursive:true,force:true,maxRetries:4})}
  await waitForDrafts()
  for(const [kind,ext] of Object.entries(formats)){
    const row=rows.find(item=>item.kind===kind&&item.name.includes('-恢复-'))
    const before=await download(kind,row.key)
    if(kind==='sheets'){
      await recent('改稿.'+ext)
      await shell.getByRole('button',{name:'不保存',exact:true}).click()
      const frame=await active()
      assert.equal(id(frame),originals.get(kind).key)
      assert.ok((await download(kind,row.key)).equals(before))
    }else{
      await recent(row.name)
      await dirty()
      await shell.getByRole('button',{name:'保存',exact:true}).click()
      await shell.getByText('已保存',{exact:true}).waitFor()
      assert.ok(!(await download(kind,row.key)).equals(before))
    }
    await home()
  }
  await openHome()
  assert.equal((await list()).length,6)
  for(const [kind,{key,bytes}] of originals)assert.ok((await download(kind,key)).equals(bytes))
  console.log('PASS explicit discard and manual save clear checkpoints without extra copies')

  // Exercise browser loss separately, without stopping the service. Re-open
  // the published copies first to verify the previous save and discard.
  for(const kind of originals.keys()){
    const row=rows.find(item=>item.kind===kind&&item.name.includes('-恢复-'))
    await recent(row.name)
    const frame=await active()
    if(kind==='docs')await frame.locator('.ProseMirror').filter({hasText:'AnotherEdit'}).first().waitFor()
    if(kind==='sheets'){
      const value=await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('D4').getValue())
      assert.notEqual(value,904)
    }
    if(kind==='slides')await frame.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value.includes('AnotherEdit'))
    if(kind==='docs'){
      await frame.locator('.ProseMirror').first().click()
      await page.keyboard.press('Control+End')
      await page.keyboard.type('AfterTabLoss')
    }else await change(frame,kind,kind==='sheets')
    await dirty()
    await home()
  }
  await waitForDrafts()
  const context=page.context()
  await page.close({runBeforeUnload:false})
  page=await context.newPage()
  page.setDefaultTimeout(18000)
  await openHome()
  const more=(await list()).filter(item=>!rows.some(row=>row.key===item.key))
  assert.equal(more.length,3)
  for(const kind of originals.keys()){
    const row=more.find(item=>item.kind===kind)
    assert.ok(row.name.includes('-恢复-'))
    await recent(row.name)
    const frame=await active()
    assert.equal(id(frame),row.key)
    if(kind==='docs')await frame.locator('.ProseMirror').filter({hasText:'AfterTabLoss'}).first().waitFor()
    if(kind==='sheets')await frame.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('D4').getValue()===904)
    if(kind==='slides')await frame.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='WebAcceptance')
    await home()
  }
  console.log('PASS abrupt tab close and three independent recoveries in a new browser tab')
}
