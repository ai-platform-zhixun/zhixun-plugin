import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {version} from './version.mjs'
import {useLiveModel} from '../tests/live-office.mjs'
import {askEditor,checkWrite,waitForWrite} from './verify-web-write.mjs'
import {createFile,goHome} from './office-actions.mjs'
import {nativePicker} from './native-picker.mjs'
import {apply} from '../dist/index.js'
import {sessionHost} from '../tests/session-host.mjs'

export async function nativeTestHost(temp,electron,mode){
  const root=resolve(import.meta.dirname,'..')
  const archive=join(process.env.ZX_OFFICE_TEST_ARCHIVES||join(root,'release'),'zx-office-'+version+'.tgz')
  for(const file of ['dist/client.js','dist/index.js']){
    const installed=execFileSync('tar',['-xOf',archive,'package/'+file],{windowsHide:true,maxBuffer:64*1024*1024})
    assert.ok(installed.equals(await readFile(join(root,file))),'请先构建当前配套桌面包')
  }
  const {services,hooks}=sessionHost(),events=new Set()
  const workspace=async()=>({id:'finance'})
  services.workspaceRegistry.create=workspace
  services.workspaceRegistry.resolveByPath=workspace
  let route,stop
  services.connection={fetch:{register(input){route=input.fetch;return async()=>{}}}}
  let registry,close
  if(mode==='skills'){
    const {desktopPath}=await import('./dev-paths.mjs')
    const {buildRegistry}=await import('./verify-registry.mjs')
    const mod=await buildRegistry(desktopPath)
    registry=await mod.testRegistry()
    services.skills=registry.skills
    if(process.env.ZX_OFFICE_MATERIAL_TEST==='1'){
      const {materialProbe,slideProbe,sheetProbe}=await import('../tests/material-probe.mjs')
      services.llm={resolveCallConfig:async()=>({}),async *stream(input){
        const tools=sheetProbe(input)??slideProbe(input)
        if(tools){yield* tools;return}
        const text=materialProbe(input)
        assert.ok(text,'桌面材料专项仅允许合成任务')
        yield {type:'text-delta',index:0,text}
        yield {type:'finish',reason:{kind:'stop'}}
      }}
    }
    services.agentDefaultModel={currentSelection:()=>({provider:'offline',model:'alpha'})}
    close=registry.close
  }else{
    assert.equal(mode,'write')
    close=await useLiveModel(services,'write',event=>{events.add(event);console.log(event)})
  }
  const selection=services.agentDefaultModel.currentSelection()
  services.sessionController.modelCatalog=async()=>({
    managedSelection:true,default:selection,failures:[],
    groups:[{id:selection.provider,name:registry?'测试':'MiMo',models:[{id:selection.model,name:registry?'离线':'MiMo-V2.6-Flash'}]}]
  })
  const overrides={DSH_HOME:temp,DSH_OFFICE_ELECTRON:electron,ZX_OFFICE_MODE:'local-web-preview'}
  const previous=Object.entries(overrides).map(([key])=>[key,process.env[key]])
  try{
    Object.assign(process.env,overrides)
    apply({get:key=>services[key],on:(key,hook)=>{hooks[key]=hook},effect:fn=>{stop=fn()},logger:{warn:()=>{}}},registry?.config)
    assert.ok(route&&stop,'桌面插件接口未注册')
  }catch(error){
    await stop?.()
    await close()
    throw error
  }finally{
    for(const [key,value] of previous)if(value===undefined)delete process.env[key];else process.env[key]=value
  }
  async function install(page){
    await page.exposeFunction('officeRequest',async body=>{
      const response=await route(new Request('dsh-app://app/api/zx-office',{method:'POST',body,
        headers:{'content-type':'application/json',cookie:'isolated=1'}}))
      return {status:response.status,value:await response.json()}
    })
    await page.evaluate(()=>{
      window.zxLiveWorkspace={get:name=>name==='workspaces'?{list:{
        getSnapshot:()=>({items:[{workspaceId:'finance',title:'合成测试',sessionIds:[]}],archivedSessionIds:[]}),
        subscribe:()=>()=>{}
      }}:undefined}
      window.fetch=async(_,init)=>{
        const {value,status}=await window.officeRequest(init.body)
        return Response.json(value,{status})
      }
    })
  }
  return {events,install,remove:registry?.remove,async close(){try{await stop()}finally{await close()}}}
}

export async function verifyNativeWrites({page,app,out,click,modelHost}){
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0]
    win.setSkipTaskbar(true)
    win.setOpacity(0)
    win.showInactive()
  })
  const status=page.locator('.zx-status')
  const dirty=status.getByText('未保存',{exact:true})
  const clean=status.getByText('已保存',{exact:true})
  for(const [kind,ext,tool] of [['docs','docx','insert_content'],['sheets','xlsx','propose_operations'],['slides','pptx','apply_ops']]){
    const file=join(out,'dual-write-'+randomUUID()+'.'+ext)
    try{
      await createFile(page,kind)
      await page.waitForSelector('.zx-status fieldset:enabled')
      const frame=await (await page.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
      if(kind==='docs'){
        await frame.locator('.ProseMirror').first().click()
        await page.keyboard.type('KeepAllThree')
      }else if(kind==='sheets'){
        await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1').setValue(123))
      }else{
        const notes=frame.locator('.notes-pane textarea')
        await notes.fill('KeepAllThree')
        await notes.blur()
      }
      await dirty.waitFor()
      await Promise.all([click('另存为'),nativePicker(file)])
      await clean.waitFor()
      console.log('PASS desktop manual save',kind)
      await askEditor(frame,kind,true)
      await waitForWrite(page,frame,kind,true)
      await page.waitForSelector('.zx-status fieldset:enabled')
      await click('保存')
      await clean.waitFor()
      assert.ok(modelHost.events.has('LIVE model tool '+kind+' '+tool))
      assert.ok(modelHost.events.has('LIVE receipt '+kind))
      await checkWrite(file,kind,true)
      await goHome(page)
    }finally{await rm(file,{force:true,maxRetries:4})}
  }
}
