import assert from 'node:assert/strict'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {goHome,createFile} from './office-actions.mjs'

async function send(frame,request){
  return frame.evaluate(input=>new Promise((resolve,reject)=>{
    const id='office-skill-test-'+crypto.randomUUID()
    const origin=location.protocol==='http:'?'dsh-app://app':document.querySelector('meta[name=zx-parent]').content
    const end=()=>{clearTimeout(timeout);removeEventListener('message',reply)}
    const reply=event=>{
      if(event.source!==parent||event.origin!==origin||event.data?.type!=='zx-skills-result'||event.data.id!==id)return
      end()
      resolve(event.data)
    }
    const timeout=setTimeout(()=>{end();reject(Error('技能目录未回复'))},10000)
    addEventListener('message',reply)
    parent.postMessage({type:'zx-skills',id,...input},origin)
  }),request)
}

export async function verifySkillPolicy(frame,kind,logs,host){
  const manual='office-test-sample',automatic='office-test-auto'
  const denied=['office-test-private','office-test-blocked']
  const {value:catalog}=await send(frame,{})
  const names=catalog.entries.map(item=>item.name)
  const pair=process.env.ZX_OFFICE_SKILL_PAIR
  if(pair){
    assert.match(pair,/^[a-f0-9-]{36}$/)
    const digest=createHash('sha256').update(JSON.stringify({
      entries:catalog.entries,bindings:catalog.bindings,hidden:catalog.hidden,unavailable:catalog.unavailable
    })).digest('hex')
    await writeFile(join(logs,'skills-'+host+'-'+kind+'.json'),JSON.stringify({pair,digest,count:names.length}))
  }
  assert.equal(catalog.unavailable,false)
  assert.ok(names.includes(manual)&&names.includes(automatic))
  assert.ok(!JSON.stringify(catalog).includes('合成核对规则'))
  for(const name of denied){
    assert.ok(!names.includes(name))
    assert.ok((await send(frame,{name})).error)
  }
  assert.equal((await send(frame,{name:manual})).value,'合成核对规则 '+manual)
  const query='核对合成数字的单位'
  const selected=await send(frame,{query,select:[manual,automatic,'office-test-private']})
  assert.deepEqual(selected.value,[{name:automatic,body:'合成核对规则 '+automatic}])
  const button=frame.locator('.ai-plus-btn:visible').first()
  const item=name=>frame.locator('.ai-plus-skill').filter({hasText:name}).first()
  const manage=frame.locator('.ai-plus-manage')
  const open=async()=>{
    await button.click()
    const root=frame.locator('.ai-plus-item:not(.ai-plus-manage)')
    if(await root.count())await root.last().click()
    await manage.waitFor()
    await item(automatic).waitFor()
  }
  await open()
  await item(manual).waitFor()
  await frame.locator('.ai-plus-pop').first().screenshot({path:join(logs,'skills-'+host+'-'+kind+'.png')})
  await manage.click()
  await item(manual).click()
  await frame.locator('.ai-plus-skill[aria-checked=false]').filter({hasText:manual}).waitFor()
  await button.click()
  assert.ok((await send(frame,{name:manual})).error)
  await open()
  assert.equal(await item(manual).count(),0)
  await manage.click()
  await item(manual).click()
  await frame.locator('.ai-plus-skill[aria-checked=true]').filter({hasText:manual}).waitFor()
  await manage.click()
  await item(manual).click()
  assert.equal(await item(manual).getAttribute('aria-checked'),'true')
  await item(manual).click()
  await button.click()
  assert.equal((await send(frame,{name:manual})).value,'合成核对规则 '+manual)
  console.log('PASS registry permissions, manual pick, disable, restore and automatic selection',host,kind)
}

export async function verifySkillGuards(page,frame,kind){
  const url=new URL(frame.url())
  const result=await page.evaluate(async({kind,origin,id})=>{
    async function call(target,editor,credentials='include'){
      const response=await fetch(origin+'/skills?kind='+kind+'&id='+target,{
        credentials,method:'POST',body:JSON.stringify({kind:editor,op:'officeSkills',name:'office-test-sample'})
      })
      return response.status
    }
    return [await call(id,kind,'omit'),await call(id,kind==='docs'?'slides':'docs'),
      await call(id.replace(/^./,c=>c==='f'?'e':'f'),kind)]
  },{kind,origin:url.origin,id:url.searchParams.get('id')})
  assert.deepEqual(result,[401,403,403])
  console.log('PASS skill request guards',kind)
}

export async function verifyNativeRegistry({page,app,modelHost}){
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  for(const kind of ['docs','sheets','slides']){
    await createFile(page,kind)
    await page.waitForSelector('.zx-status fieldset:enabled')
    const frame=await (await page.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await verifySkillPolicy(frame,kind,join(import.meta.dirname,'../.evidence/office-dual-runtime'),'desktop')
    if(kind==='docs'&&process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
      const {verifyDesktopMaterials}=await import('../tests/web-materials-visit.mjs')
      await verifyDesktopMaterials(page,frame)
    }
    if(kind==='sheets'&&process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
      const {verifySheetSources}=await import('../tests/web-sheet-visit.mjs')
      await verifySheetSources(frame,page,'desktop')
    }
    if(kind==='slides'&&process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
      const {verifySlideSources}=await import('../tests/web-materials-visit.mjs')
      await verifySlideSources(frame,'desktop')
    }
    if(kind==='slides')await verifyRemoval(frame,'desktop',modelHost.remove)
    await goHome(page)
  }
}

export async function verifyRemoval(frame,host,remove){
  const name='office-test-revoke'
  assert.equal((await send(frame,{name})).value,'合成核对规则 '+name)
  await remove()
  assert.ok((await send(frame,{name})).error)
  const {value:catalog}=await send(frame,{})
  assert.ok(!catalog.entries.some(item=>item.name===name))
  console.log('PASS registry removal applied without restarting',host)
}
