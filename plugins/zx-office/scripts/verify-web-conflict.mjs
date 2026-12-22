import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {requireKw} from './dev-paths.mjs'

export async function verifyConflict(page,shell,frame,kind,child){
  const url=new URL(frame.url()),id=url.searchParams.get('id'),origin=url.origin
  assert.match(id,/^[0-9a-f-]{36}\.(docx|xlsx|pptx)$/)
  const guards=await page.evaluate(async({origin,id,kind})=>{
    const statuses=[]
    for(const endpoint of ['disk','editing']){
      const path=origin+'/'+endpoint+'?kind='+kind+'&id='
      statuses.push((await fetch(path+id,{credentials:'omit'})).status)
      statuses.push((await fetch(path+id.slice(0,-5).replace(/^./,c=>c==='f'?'e':'f')+id.slice(-5),{credentials:'include'})).status)
    }
    return statuses
  },{origin,id,kind})
  assert.deepEqual(guards,[401,403,401,403])
  const inspect=()=>page.evaluate(async({origin,id,kind})=>{
    const get=async path=>{
      const response=await fetch(origin+path,{credentials:'include',cache:'no-store'})
      if(!response.ok)throw Error('检查工作副本失败 '+response.status)
      return response
    }
    async function hash(key,original=false){
      const bytes=await (await get('/download?kind='+kind+'&id='+key+(original?'&original':''))).arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
    }
    const state=await (await get('/disk?kind='+kind+'&id='+id)).json()
    const rows=await (await get('/files')).json()
    const copy=rows.find(row=>row.key===state?.copy?.key)
    return {source:await hash(id),original:await hash(id,true),copy:copy&&await hash(copy.key),name:copy?.name}
  },{origin,id,kind})
  const before=await inspect()
  assert.notEqual(before.source,before.original)
  assert.equal(before.copy,undefined)
  if(kind==='docs'){
    await frame.locator('.ProseMirror').first().click()
    await page.keyboard.type('ProtectMine')
  }else if(kind==='sheets'){
    await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('D4').setValue(904))
  }else{
    const notes=frame.locator('.notes-pane textarea')
    await notes.fill('ProtectMine')
    await notes.blur()
  }
  await shell.getByText('未保存',{exact:true}).waitFor()
  child.stdin.write('replace-'+id+'\n')
  const alert=shell.getByRole('alert').filter({hasText:'文件已在其他应用中修改'})
  await alert.waitFor({timeout:12000})
  const width=kind==='sheets'?1024:1366,scheme=kind==='sheets'?'dark':'light'
  await page.setViewportSize({width,height:850})
  await page.emulateMedia({colorScheme:scheme})
  await alert.screenshot({path:join(import.meta.dirname,'../.evidence/office-dual-runtime', 'conflict-'+kind+'-'+scheme+'.png')})
  assert.ok(await alert.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'文件冲突提示超出窗口')
  const saveCopy=kind==='sheets'
  const download=saveCopy?page.waitForEvent('download'):undefined
  if(saveCopy)await alert.getByRole('button',{name:'另存副本'}).click()
  else if(kind==='docs')await shell.getByRole('button',{name:'保存',exact:true}).click()
  else await alert.getByRole('button',{name:'另存后载入新版本'}).click()
  if(kind==='slides'){
    await shell.getByRole('status').filter({hasText:'已载入服务器上的新版本。'}).waitFor({timeout:20000})
    const rows=await page.evaluate(async origin=>(await fetch(origin+'/files',{credentials:'include'})).json(),origin)
    const backup=rows.find(row=>row.kind==='slides'&&row.name.includes('-另存-'))
    assert.ok(backup)
    const bytes=await page.evaluate(async({id,origin})=>Array.from(new Uint8Array(await (await fetch(origin+'/download?kind=slides&id='+id,{credentials:'include'})).arrayBuffer())),{id:backup.key,origin})
    await check(Buffer.from(bytes),kind)
  }else{
    await shell.getByRole('alert').filter({hasText:'当前编辑已另存为'}).waitFor()
    const saved=await inspect()
    assert.equal(saved.source,before.original)
    assert.equal(saved.original,before.original)
    assert.match(saved.name,/-另存-/)
    const result=download||page.waitForEvent('download')
    if(!download)await shell.getByText('下载副本',{exact:true}).click()
    const bytes=await readFile(await (await result).path())
    assert.equal(createHash('sha256').update(bytes).digest('hex'),saved.copy)
    await check(bytes,kind)
    await shell.getByRole('button',{name:'载入新版本',exact:true}).click()
    await shell.getByRole('status').filter({hasText:'已载入服务器上的新版本。'}).waitFor({timeout:20000})
  }
  const current=await inspect()
  assert.equal(current.source,before.original)
  assert.equal(current.original,before.original)
  assert.equal(current.copy,undefined)
  if(kind==='docs')assert.doesNotMatch(await frame.locator('.ProseMirror').first().innerText(),/ProtectMine|KeepAllThree/)
  if(kind==='sheets')assert.notEqual(await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('D4').getValue()),904)
  if(kind==='slides')assert.notEqual(await frame.locator('.notes-pane textarea').inputValue(),'ProtectMine')
  console.log('PASS external change, separate edited copy, preserved source and reload',kind)
}

async function check(bytes,kind){
  const zip=await requireKw('jszip').loadAsync(bytes)
  const file={docs:'word/document.xml',sheets:'xl/worksheets/sheet1.xml',slides:'ppt/notesSlides/notesSlide1.xml'}[kind]
  const xml=await zip.file(file).async('string')
  assert.ok(kind==='sheets'?/<c\b[^>]*\br="D4"[^>]*>\s*<v>904<\/v>/.test(xml):xml.includes('ProtectMine'))
}
