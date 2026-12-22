import {requireKw as require} from './dev-paths.mjs'
import { OfficeService } from '../dist/index.js'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
const { _electron } = require('playwright')
const temp = await mkdtemp(join(tmpdir(),'zx-probe-'))
const service = new OfficeService(join(temp,'engine'),undefined,undefined,require('electron'))
const origin = 'dsh-app://app'
let app
try {
  const url = await service.start(origin)
  console.log('Word running')
  const entry=join(temp,'parent.cjs')
  await writeFile(entry,"const {app,BrowserWindow,protocol}=require('electron');protocol.registerSchemesAsPrivileged([{scheme:'dsh-app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);let win;app.whenReady().then(()=>{protocol.handle('dsh-app',()=>new Response('<body></body>',{headers:{'Content-Type':'text/html'}}));win=new BrowserWindow({width:1400,height:940,show:false});win.loadURL('dsh-app://app/')})")
  app = await _electron.launch({executablePath:require('electron'),args:['--user-data-dir='+join(temp,'parent'),entry]})
  const page=await app.firstWindow()
  page.on('pageerror',e=>console.log('error',e.message.slice(0,200)))
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().replace(/token=[^& ]+/g,'token=hidden').slice(0,160))})
  await page.evaluate(url=>{let f=document.createElement('iframe');f.src=url;f.style='width:100%;height:100%;border:0';document.body.append(f);window.log=[];window.addEventListener('message',e=>window.log.push(e.data))},url)
  const word=page.frameLocator('iframe')
  try { await word.locator('.ProseMirror').first().waitFor({timeout:12000}) }
  finally { console.log((await word.locator('body').innerText({timeout:3000})).slice(0,200),await page.evaluate(()=>window.log.slice(-3))) }
  const call = async (id,op,extra={}) => {
    await page.evaluate(payload=>{
      const el = document.querySelector('iframe')
      el.contentWindow.postMessage(payload,new URL(el.src).origin)
    },{ type:'zx-office:request',id,op,...extra })
    await page.waitForFunction(id=>window.log.some(v=>v.id===id),id,{timeout:5000})
    return page.evaluate(id=>window.log.find(v=>v.id===id),id)
  }
  // The editable surface mounts before the host finishes opening the draft.
  await page.waitForFunction(()=>window.log.some(event=>event.type==='zx-office'&&event.state?.ready))
  const editor=word.locator('.ProseMirror').first()
  await editor.click()
  await editor.focus()
  await page.keyboard.insertText('45 天内付款。')
  await editor.getByText('45 天内付款。',{exact:true}).first().waitFor({timeout:5000})
  const read = (await call('a','read',{index:0})).value
  assert.equal(read.text,'45 天内付款。')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('人工补充')
  const change = { key:read.key,find:'45 天',replace:'45 个自然日' }
  assert.match((await call('b','revise',change)).error,/文档已变化/)
  const next = (await call('c','read',{index:0})).value
  const updated = await call('d','revise',{...change,key:next.key})
  assert.equal(updated.value?.mutated,true,JSON.stringify({updated,next}))
  const revisions = (await call('e','revisions')).value.output
  assert.match(revisions,/智询/)
  assert.match(revisions,/45 个自然日/)
  assert.match((await call('f','read',{index:1})).value.text,/人工补充/)
  assert.match((await call('g','revise',{...change,key:next.key})).error,/文档已变化/)
  console.log('PASS: unsaved read, stale edit rejection, tracked revision, retained manual text, duplicate rejection')
} finally {
  await app?.close()
  service.close()
  await rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:400})
}
