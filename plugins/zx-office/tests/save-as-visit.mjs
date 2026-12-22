import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join,basename} from 'node:path'
import {requireKw} from '../scripts/dev-paths.mjs'
import {X509Certificate} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile} from 'node:fs/promises'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {titledDeck} from '../scripts/verify-read-only.mjs'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const editFrame=async shell=>(await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
const key=frame=>new URL(frame.url()).searchParams.get('id')
export async function change(frame,kind,second=false){
  if(kind==='docs'){
    await frame.locator('.ProseMirror').first().click()
    await frame.page().keyboard.type(second?'AnotherEdit':'WebAcceptance')
  }else if(kind==='sheets'){
    await frame.evaluate(second=>{
      const sheet=window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet()
      if(second)sheet.getRange('D4').setValue(904)
      else sheet.getRange('A1:B1').setValues([[5,'=A1*3']])
    },second)
  }else{
    const notes=frame.locator('.notes-pane textarea')
    await notes.fill(second?'WebAcceptance AnotherEdit':'WebAcceptance')
    await notes.blur()
  }
}

export async function verifySaveAs(options){
  if(!process.argv.includes('--system-picker'))return visit(options)
  const cert=new X509Certificate(await readFile(join(options.temp,'cert.pem')))
  const fingerprint=createHash('sha256').update(cert.publicKey.export({type:'spki',format:'der'})).digest('base64')
  const {chromium}=requireKw('playwright')
  const server=await chromium.launchServer({headless:false,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--ignore-certificate-errors-spki-list='+fingerprint,'--no-proxy-server','--host-resolver-rules=MAP *.example.test 127.0.0.1',
      '--window-position=-30000,-30000','--disable-background-networking','--zx-office-test='+basename(options.temp)]})
  try{
    const browser=await chromium.connect(server.wsEndpoint())
    const page=await browser.newPage()
    page.setDefaultTimeout(18000)
    await page.addInitScript(()=>{
      if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true
      if(window===parent)sessionStorage.setItem('zhixun.token','fixture')
    })
    await visit({...options,page,pid:server.process().pid})
    console.log('PASS real Chrome Windows file chooser and disk writes')
  }finally{await server.close()}
}

async function visit({page,editor,url,logs,temp,blank,pid}){
  await page.goto(url)
  const shell=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
  await shell.waitForSelector('.zx-open:enabled')
  const localNames=[]
  page.on('request',req=>{
    const address=new URL(req.url())
    if(address.origin===editor&&address.pathname==='/save-as'&&req.postData()?.includes('private-local-'))localNames.push(true)
  })
  // Select a real, ephemeral browser filesystem handle without opening a
  // system picker on the operator's desktop.
  if(!pid)await shell.evaluate(()=>{
    window.showSaveFilePicker=async options=>{
      if(!navigator.userActivation.isActive)throw Error('missing user gesture')
      if(window.pickMode==='cancel')throw new DOMException('cancel','AbortError')
      const name='private-local-'+options.suggestedName
      if(window.pickMode==='deny')return {name,createWritable:async()=>{throw new DOMException('denied','NotAllowedError')}}
      const root=await navigator.storage.getDirectory()
      return await root.getFileHandle(name,{create:true})
    }
  })
  const list=()=>page.evaluate(async editor=>(await fetch(editor+'/files',{credentials:'include'})).json(),editor)
  const hash=(id,kind,original=false)=>page.evaluate(async({editor,id,kind,original})=>{
    const res=await fetch(editor+'/download?kind='+kind+'&id='+id+(original?'&original':''),{credentials:'include'})
    if(!res.ok)throw Error('download '+res.status)
    const value=await crypto.subtle.digest('SHA-256',await res.arrayBuffer())
    return [...new Uint8Array(value)].map(x=>x.toString(16).padStart(2,'0')).join('')
  },{editor,id,kind,original})
  const dialog=shell.getByRole('dialog',{name:'另存为',exact:true})
  const input=dialog.getByLabel('新文件名')
  const launch=()=>shell.locator('.zx-status').getByRole('button',{name:'另存为',exact:true}).click()
  const confirm=()=>dialog.getByRole('button',{name:'另存为',exact:true}).click()
  async function choose(ext,cancel=false){
    if(!pid)return confirm()
    const command=promisify(execFile)('pwsh.exe',['-NoProfile','-NonInteractive','-File',join(import.meta.dirname,'save-as-picker.ps1'),
      '-Owner',String(process.pid),'-Browser',String(pid),'-Directory',temp,'-Extension',ext,...(cancel?['-Cancel']:[])],
      {windowsHide:true,timeout:17000})
    await Promise.all([confirm(),command])
  }
  const dirty=shell.getByText('未保存',{exact:true})
  for(const [kind,ext] of Object.entries({docs:'docx',sheets:'xlsx',slides:'pptx'})){
    const payload=kind==='slides'?titledDeck(blank(ext)):blank(ext)
    const name='原文件.'+ext,copy='核对版.'+ext
    await page.setViewportSize({width:kind==='docs'?1024:1366,height:850})
    await page.emulateMedia({colorScheme:kind==='docs'?'dark':'light'})
    await shell.locator('input[type=file]').first().setInputFiles({name,mimeType:'application/octet-stream',buffer:payload})
    await shell.waitForSelector('.zx-status fieldset:enabled')
    const frame=await editFrame(shell),before=key(frame)
    await change(frame,kind)
    await dirty.waitFor()
    const count=(await list()).length
    const denied=await shell.evaluate(async({editor,kind,before})=>{
      const post=(id,credentials)=>fetch(editor+'/save-as?id='+id+'&kind='+kind,{method:'POST',body:'{}',credentials}).then(res=>res.status)
      return [await post(before,'omit'),await post('not-a-file','include')]
    },{editor,kind,before})
    assert.deepEqual(denied,[401,403])
    await launch()
    await input.fill('../bad.'+ext)
    await confirm()
    await dialog.getByRole('alert').waitFor()
    await input.fill(copy)
    await dialog.getByRole('checkbox').check()
    await shell.evaluate(()=>window.pickMode='cancel')
    await choose(ext,true)
    await dialog.waitFor({state:'hidden'})
    await dirty.waitFor()
    assert.equal((await list()).length,count)
    assert.equal(await hash(before,kind),digest(payload))
    console.log('PASS invalid path, no grant and cancelled local save preserve unsaved edits',kind)
    await shell.evaluate(()=>window.pickMode='write')
    await launch()
    await input.fill(copy)
    await dialog.getByRole('checkbox').check()
    await dialog.screenshot({path:join(logs,'save-as-'+kind+'.png'),animations:'disabled'})
    await choose(ext)
    await shell.getByText('已另存为「'+copy+'」。',{exact:true}).or(shell.getByRole('status').filter({hasText:copy})).first().waitFor({timeout:18000})
    const active=await editFrame(shell),after=key(active)
    assert.notEqual(before,after)
    const rows=await list()
    assert.equal(rows.length,count+1)
    assert.equal(rows.find(item=>item.key===after).name,copy)
    const bytes=pid?await readFile(join(temp,'private-local-'+ext+'.'+ext)):Buffer.from(await shell.evaluate(async copy=>{
      const root=await navigator.storage.getDirectory()
      const file=await (await root.getFileHandle('private-local-'+copy)).getFile()
      return [...new Uint8Array(await file.arrayBuffer())]
    },copy))
    assert.equal(digest(bytes),await hash(after,kind))
    assert.notEqual(digest(bytes),digest(payload))
    await writeFile(join(temp,'manual.'+ext),bytes,{flag:'wx'})
    await change(active,kind,true)
    await dirty.waitFor()
    await shell.getByRole('button',{name:'保存',exact:true}).click()
    await shell.getByText('已保存',{exact:true}).waitFor()
    assert.notEqual(await hash(after,kind),digest(bytes))
    assert.equal(await hash(after,kind,true),digest(bytes))
    assert.equal(await hash(before,kind),digest(payload))
    assert.equal(await hash(before,kind,true),digest(payload))
    console.log('PASS separate named file, browser writer, original intact, follow-up targets new file',kind)
    await launch()
    await input.fill(name)
    await confirm()
    await shell.getByRole('status').filter({hasText:'已有同名工作副本'}).waitFor()
    assert.equal((await list()).length,count+1)
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.waitForSelector('.zx-open:enabled')
    await shell.locator('.zx-file').filter({hasText:copy}).first().click()
    await shell.waitForSelector('.zx-status fieldset:enabled')
    const again=await editFrame(shell)
    assert.equal(key(again),after)
    if(kind==='docs')await again.getByText('AnotherEdit',{exact:false}).first().waitFor()
    if(kind==='sheets')await again.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('D4').getValue()===904)
    if(kind==='docs'&&!pid){
      const earlier=await hash(after,kind)
      await again.locator('.ProseMirror').first().click()
      await page.keyboard.type('SeparateBeforeSwitch')
      await dirty.waitFor()
      for(const cancel of [true,false]){
        await shell.getByRole('button',{name:'文件操作'}).click()
        await shell.locator('.zx-status').getByRole('button',{name:'新建',exact:true}).click()
        await shell.getByRole('button',{name:'另存为并新建',exact:true}).click()
        if(cancel){
          await dialog.getByRole('button',{name:'取消'}).click()
          await dirty.waitFor()
          assert.equal(key(await editFrame(shell)),after)
          assert.equal((await list()).length,count+1)
        }else{
          await input.fill('切换前保留')
          await confirm()
          await shell.locator('.zx-status strong').filter({hasText:'未命名'}).waitFor({timeout:18000})
          await shell.waitForSelector('.zx-status fieldset:enabled')
          const retained=(await list()).find(row=>row.name==='切换前保留.docx')
          assert.ok(retained)
          assert.notEqual(await hash(retained.key,kind),earlier)
          assert.equal(await hash(after,kind),earlier)
          assert.notEqual(key(await editFrame(shell)),retained.key)
        }
      }
      console.log('PASS cancel save-as during New and confirmed save-as before switching')
    }
    if(kind==='sheets'&&!pid){
      await launch()
      await input.fill('清洁副本.xlsx')
      await confirm()
      await shell.getByRole('status').filter({hasText:'清洁副本.xlsx'}).waitFor({timeout:15000})
      const fork=key(await editFrame(shell))
      assert.notEqual(fork,after)
      assert.equal(await hash(fork,kind),await hash(after,kind))
      console.log('PASS unchanged workbook saves as an identical independent copy')
    }
    if(kind==='slides'){
      await again.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value.includes('AnotherEdit'))
      if(!pid){
        await shell.evaluate(()=>window.pickMode='deny')
        await launch()
        await input.fill('未写入本机.pptx')
        await dialog.getByRole('checkbox').check()
        await confirm()
        await shell.getByRole('status').filter({hasText:'本机写入未确认'}).waitFor({timeout:16000})
        const download=page.waitForEvent('download')
        await shell.getByText('下载副本',{exact:true}).click()
        assert.equal((await download).suggestedFilename(),'未写入本机.pptx')
        await shell.evaluate(()=>window.showSaveFilePicker=undefined)
        await launch()
        assert.equal(await dialog.getByRole('checkbox').count(),0)
        await dialog.getByRole('button',{name:'取消'}).click()
        console.log('PASS failed local write keeps confirmed copy, download retries, old browser fallback')
      }
    }
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.waitForSelector('.zx-open:enabled')
  }
  assert.deepEqual(localNames,[])
  if(process.argv.includes('--office')||process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
    execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-STA','-File',
      join(import.meta.dirname,'../scripts/verify-web-office.ps1'),temp],{windowsHide:true,stdio:'inherit'})
  }
}
