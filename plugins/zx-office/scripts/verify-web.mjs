import {disableRawStream} from '../tests/zip-stream.mjs'
import {trackConnection,verifyReadOnly,titledDeck} from './verify-read-only.mjs'
import {measureHome} from './compare-home.mjs'
import {verifyWrite} from './verify-web-write.mjs'
import {verifyAssistant} from './verify-web-assistant.mjs'
import assert from 'node:assert/strict'
import {connect as tlsConnect} from 'node:tls'
import {setTimeout as delay} from 'node:timers/promises'
import {createServer} from 'node:https'
import {request} from 'node:http'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'
import {X509Certificate,createHash,randomBytes} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile,mkdir} from 'node:fs/promises'
import {resolve,join,dirname} from 'node:path'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {staticOfficeFixture} from './verify-static-office.mjs'
import {version} from './version.mjs'
import {requireKw} from './dev-paths.mjs'
const root=resolve(import.meta.dirname,'..'),web=resolve(root,'../../../zhixun-web/zhixun')
const archives=process.env.ZX_OFFICE_TEST_ARCHIVES||join(root,'release')
const live=process.argv.includes('--live')
const writeLive=process.argv.includes('--live-write')
const online=live||writeLive
if(writeLive&&(!process.env.MIMO_API_KEY||process.env.ZX_KIND||live||process.argv.includes('--standalone')))
  throw Error('真实写入专项要求已授权的 MiMo 开发凭据、托管模式和三个编辑器。')
if(live&&(!process.env.MIMO_API_KEY||process.argv.includes('--standalone')||process.argv.includes('--office')))
  throw Error('真实模型短句专项需要 MiMo 开发凭据和托管模式，请单独执行。')
const credential=online?process.env.MIMO_API_KEY:undefined
// Only the isolated provider host gets this key. Child processes inherit the sanitized environment.
delete process.env.MIMO_API_KEY
const office=process.argv.includes('--office')
if(office&&(process.env.ZX_KIND||process.platform!=='win32'))throw Error('需要 Windows 和三个完整编辑器用例')
const logs=join(root,'.evidence/office-dual-runtime')
await mkdir(logs,{recursive:true})
const temp=await mkdtemp(join(logs,'verify-'))
const linux=p=>'/mnt/'+p[0].toLowerCase()+p.slice(2).replaceAll('\\','/')
const run=(command,...args)=>execFileSync(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe']})
const windows=process.argv.includes('--windows')
const platform=windows?'Windows':'Linux'
const bundle=join(archives,'zx-office-engine-'+version+'-'+platform.toLowerCase()+'-x64.tar.gz')
const local=p=>import(pathToFileURL(resolve(web,p)))
let f,browser,server,child,page,host
try{
  process.chdir(web)
  const kernel=resolve(process.env.ZX_KERNEL_DIR||join(temp,'kernel'))
  const {build}=await local('node_modules/vite/dist/node/index.js')
  const {default:configure}=await local('vite.config.mjs')
  const config=configure({command:'serve',mode:'production',isPreview:true})
  if(!process.env.ZX_KERNEL_DIR || !requireKw('node:fs').existsSync(join(kernel,'kernel.iife.js')))await build({...config,configFile:false,publicDir:false,logLevel:'error',build:{target:'chrome86',cssTarget:'chrome86',
    outDir:kernel,lib:{entry:resolve('tests/fixtures/workbench-http-kernel.mjs'),name:'WorkbenchFixture',formats:['iife'],fileName:'kernel'}}})
  const {fixture}=await local('tests/fixtures/chat-workbench-server.mjs')
  f=await fixture(resolve('dist'),kernel,null,'文档工作台',false)
  const profile=join(temp,'package.json')
  await writeFile(profile,JSON.stringify({name:'office-test-host',private:true}))
  const npm=process.env.npm_execpath||join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  run(process.execPath,npm,'install','--prefix',temp,'--offline','--ignore-scripts','--legacy-peer-deps',
    '--no-audit','--no-fund','--no-save',join(archives,'zx-office-'+version+'-web.tgz'))
  const installed=createRequire(profile)
  const pkg=installed('zx-office/package.json')
  assert.equal(pkg.version,version)
  assert.equal(pkg.peerDependencies.react,JSON.parse(await readFile(join(web,'node_modules/react/package.json'),'utf8')).version)
  const client=await readFile(installed.resolve('zx-office/client'))
  console.log('PASS offline Web installation and client export',version)
  if(writeLive)f.ttl=600000 // Real provider latency must fit inside the isolated test visit.
  f.bench.plugins=[{name:'zx-office'}]
  f.bench.name='文档工作台'
  f.publish=(path,search,res)=>{
    assert.equal(path,'plugins/zx-office/client.js')
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(client)
  }
  const secret=randomBytes(32).toString('hex')
  const port=24000+Math.floor(Math.random()*8000),editor='https://editor.example.test:'+port
  const nativePath=windows?p=>p:linux
  run(...(windows?['openssl']:['wsl.exe','-d','Ubuntu','--exec','openssl']),'req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=app.example.test','-addext','subjectAltName=DNS:app.example.test,DNS:editor.example.test','-keyout',nativePath(join(temp,'key.pem')),'-out',nativePath(join(temp,'cert.pem')))
  const authority=join(temp,'launch.mjs')
  await writeFile(authority,run('tar','-xOf',bundle,'launch.mjs'))
  const {createLauncher}=await import(pathToFileURL(authority).href)
  server=createServer({key:await readFile(join(temp,'key.pem')),cert:await readFile(join(temp,'cert.pem'))},(req,res)=>{
    const upstream=request(new URL(req.url,f.url),{headers:req.headers,method:req.method},reply=>{
      res.writeHead(reply.statusCode,reply.headers)
      reply.pipe(res)
    })
    upstream.on('error',()=>res.destroy())
    req.pipe(upstream)
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  host='https://app.example.test:'+server.address().port
  const launch=createLauncher({parent:host,editor,key:secret,mainId:'org',userId:'fixture',workbenchId:f.bench.workbenchId,
    ca:await readFile(join(temp,'cert.pem')),lookup:(name,options,callback)=>{
      assert.equal(name,'editor.example.test')
      if(options.all)callback(null,[{address:'127.0.0.1',family:4}])
      else callback(null,'127.0.0.1',4)
    }})
  const verifyRelease=staticOfficeFixture(f,launch)
  const hosted=!process.argv.includes('--standalone')
  const models=join(temp,'models.mjs')
  if(hosted){
    if(!online){
      const {buildRegistry}=await import('./verify-registry.mjs')
      await buildRegistry(resolve(web,'../dsh'),join(temp,'registry.mjs'))
    }
    const boundary=join(root,'tests/web-model-boundary.mjs')
    await requireKw('esbuild').build({
      entryPoints:[resolve(web,'../dsh/packages/api/settings-controller/src/models.ts')],outfile:models,
      bundle:true,platform:'node',format:'esm',target:'node24',tsconfigRaw:{compilerOptions:{experimentalDecorators:true}},
      alias:Object.fromEntries(['brand','typert-protocol','credentials'].map(name=>['@deepseek-ai/dsh-'+name,boundary]))
    })
  }
  const env={ZX_OFFICE_PARENT:host,ZX_OFFICE_EDITOR:editor,ZX_OFFICE_PORT:String(port),ZX_OFFICE_KEY:secret,
    ZX_OFFICE_TLS_KEY:nativePath(join(temp,'key.pem')),ZX_OFFICE_TLS_CERT:nativePath(join(temp,'cert.pem')),ZX_CHANNEL_TRACE:'1'}
  if(online)env.MIMO_API_KEY=credential
  // Only the offline first visit may enable the local material pilot.
  env.ZX_WORD_EVIDENCE=online?'0':'1'
  if(windows){
    if(online)throw Error('Windows acceptance uses the offline fixture')
    const runtime=join(temp,'windows')
    await mkdir(runtime)
    run('tar','-xzf',bundle,'-C',runtime)
    const driver=join(root,'tests/windows-web.mjs')
    child=spawn(process.execPath,[driver,installed.resolve('zx-office'),models,hosted?'hosted':'standalone'],{
      cwd:runtime,windowsHide:true,env:{...process.env,...env,ZX_OFFICE_DATA:join(temp,'data'),ZX_OFFICE_BUNDLE:runtime,
        ZX_OFFICE_LINUX_BUNDLE:'',ZX_OFFICE_LINUX_ELECTRON:''}})
  }else child=spawn('wsl.exe',['-d','Ubuntu','--exec','bash','-ec',`
    export PATH="$HOME/.local/bin:$PATH"
    unset ZX_OFFICE_LINUX_ELECTRON ZX_OFFICE_BUNDLE
    export ZX_OFFICE_DATA="$(mktemp -d /tmp/zx-office-verify-XXXXXXXX)"
    trap 'if [[ "$ZX_OFFICE_DATA" =~ ^/tmp/zx-office-verify-[[:alnum:]]{8}$ ]]; then rm -rf -- "$ZX_OFFICE_DATA"; fi' EXIT
    cd "$ZX_OFFICE_DATA"
    tar -xzf "$1"
    chmod +x engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar
    generation=0
    while true; do
      probe="$6"
      if [[ "$generation" != 0 ]]; then export ZX_WORD_EVIDENCE=0; fi
      if [[ "$probe" == "write" && "$generation" != 1 ]]; then probe=offline; fi
      generation=$((generation+1))
      if [[ "$probe" == "offline" ]]; then export -n MIMO_API_KEY; else export MIMO_API_KEY; fi
      if [[ "$2" == "hosted" ]]; then
        node "$3" "$4" "$5" "$probe" </dev/null &
      else
        node server.cjs </dev/null &
      fi
      pid=$!
      mode=stop
      while read -r mode; do
        if [[ "$mode" == "check-drafts" ]]; then
          for ext in docx xlsx pptx; do
            if [[ -n "$(find files -type f -path "*/.draft/*.$ext" -size +0c -print -quit)" ]]; then echo "draft-$ext"; fi
          done
          echo "draft-end"
        elif [[ "$mode" == "withdraw-test-skill" && "$2" == "hosted" && "$probe" == "offline" ]]; then
          kill -USR2 "$pid"
        elif [[ "$mode" =~ ^replace-([0-9a-f-]{36}[.](docx|xlsx|pptx))$ ]]; then
          id="\${BASH_REMATCH[1]}"
          cp "files/$id/original" "files/$id/test-change"
          mv "files/$id/test-change" "files/$id/$id"
        else
          break
        fi
      done
      kill -TERM "$pid" 2>/dev/null || true
      wait "$pid" || true
      [[ "$mode" == "restart" ]] || break
    done
  `,'zx-test',linux(bundle),
    hosted?'hosted':'standalone',linux(join(root,'tests/linux-office-host.mjs')),linux(installed.resolve('zx-office')),linux(models),writeLive?'write':live?'live':'offline'],{windowsHide:true,
    env:{...process.env,...env,WSLENV:[process.env.WSLENV,...Object.keys(env)].filter(Boolean).join(':')}})
  const channels=new Set()
  child.stderr.on('data',data=>{if(!online&&!data.includes(0))console.warn(data.toString().slice(-420))})
  await new Promise((ok,fail)=>{
    const limit=setTimeout(()=>fail(Error(platform+' 启动超时')),50000)
    child.once('exit',code=>{clearTimeout(limit);fail(Error(platform+' 退出 '+code))})
    child.stdout.on('data',data=>{
      for(const line of data.toString().trim().split('\n'))if(!channels.has(line)&&(!online||/^LIVE (?:model tool|receipt|request|error|deny) [a-z]{3,15}(?: [a-z_-]+)?$/.test(line)||line==='zx-office ready'||line==='PASS Linux host disposal')){channels.add(line);console.log(line)}
      if(data.includes('zx-office ready')){clearTimeout(limit);ok()}
    })
  })
  const cert=new X509Certificate(await readFile(join(temp,'cert.pem')))
  // A fresh WSL listener can announce readiness before the Windows forwarder binds.
  // Verify the same TLS endpoint as Chrome before requesting a one-time grant.
  const waitForForwarder=async()=>{
    const deadline=Date.now()+15000
    const ca=cert.toString()
    for(;;){
      const socket=tlsConnect({host:'127.0.0.1',port,servername:new URL(editor).hostname,ca})
      try{
        await once(socket,'secureConnect',{signal:AbortSignal.timeout(2000)})
        assert.equal(socket.getPeerCertificate().fingerprint256,cert.fingerprint256)
        return
      }catch(error){
        if(Date.now()>=deadline||!['ECONNREFUSED','ECONNRESET','ABORT_ERR'].includes(error.code))throw error
        console.log('Waiting for WSL TLS forwarder',error.code)
      }finally{socket.destroy()}
      await delay(150)
    }
  }
  await waitForForwarder()
  const fingerprint=createHash('sha256').update(cert.publicKey.export({type:'spki',format:'der'})).digest('base64')
  browser=await requireKw('playwright').chromium.launch({executablePath:process.env.ZX_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--ignore-certificate-errors-spki-list='+fingerprint,'--no-proxy-server','--host-resolver-rules=MAP *.example.test 127.0.0.1']})
  console.log('Chrome',browser.version())
  const context=await browser.newContext({viewport:{width:1366,height:850}})
  await context.addInitScript(()=>{if(location.pathname==='/sheets/')window.__genofficeDebugHooks=true;if(window===parent)sessionStorage.setItem('zhixun.token','fixture')})
  if(process.argv.includes('--no-raw-stream')){
    await context.addInitScript(disableRawStream)
    console.log('Testing without native deflate-raw')
  }
  if(!online)await context.addInitScript(trackConnection)
  page=await context.newPage()
  page.setDefaultTimeout(9500)
  const sockets=new Set()
  page.on('websocket',socket=>{
    const url=new URL(socket.url())
    if(url.host!==new URL(editor).host||!['/docs/','/sheets/','/slides/'].includes(url.pathname))return
    sockets.add(socket)
    socket.on('close',()=>sockets.delete(socket))
  })
  const rejected=[]
  page.on('response',response=>{
    const url=new URL(response.url())
    if(url.pathname!=='/assistant'||url.searchParams.has('probe'))return
    const input=JSON.parse(response.request().postData()||'{}')
    const event=[url.searchParams.get('kind'),String(input.op),response.status()]
    if(process.env.ZX_ASSISTANT_TRACE)console.log('assistant',...event)
    if(!response.ok())rejected.push(event)
  })
  if(process.env.ZX_ASSISTANT_TRACE)page.on('websocket',socket=>{
    const path=new URL(socket.url()).pathname
    if(!['/docs/','/sheets/','/slides/'].includes(path))return
    console.log('opening socket',path)
    socket.once('framereceived',()=>console.log('connected',path))
    socket.on('close',()=>console.log('closed',path))
  })
  page.on('pageerror',e=>console.warn('page',e.message.slice(0,155)))
  page.on('response',r=>{if(r.status()>=400)console.warn('http',r.status(),new URL(r.url()).pathname)})
  page.on('requestfailed',r=>console.warn('net',new URL(r.url()).pathname,r.failure().errorText))
  page.on('console',m=>{if(m.type()==='error')console.warn('console',m.text().slice(0,175))})
  if(process.argv.includes('--recoveries')){
    if(online||!hosted)throw Error('异常恢复回归仅使用单人模拟宿主。')
    const {verifyRecoveries}=await import('../tests/web-recovery-visit.mjs')
    const archive=bundle
    await verifyRecoveries({page,editor,url:f.url.replace(new URL(f.url).origin,host),child,waitForForwarder,
      blank:ext=>run('tar','-xOf',archive,'blank.'+ext)})
    assert.deepEqual(f.errors,[])
  }else if(process.argv.includes('--save-as')){
    if(online||!hosted)throw Error('另存为回归仅使用单人模拟宿主。')
    const {verifySaveAs}=await import('../tests/save-as-visit.mjs')
    const archive=bundle
    await verifySaveAs({page,editor,url:f.url.replace(new URL(f.url).origin,host),logs,temp,
      blank:ext=>run('tar','-xOf',archive,'blank.'+ext)})
    assert.deepEqual(f.errors,[])
  }else if(process.argv.includes('--deliveries')){
    const {visitDeliveries}=await import('../tests/web-delivery-visit.mjs')
    const archive=bundle
    await visitDeliveries({page,f,host,editor,version,blank:ext=>run('tar','-xOf',archive,'blank.'+ext)})
    assert.deepEqual(f.errors,[])
  }else{
  await page.goto(f.url.replace(new URL(f.url).origin,host))
  const shell=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
  await shell.waitForSelector('.zx-open:enabled')
  console.log('DSH HOME')
  await shell.evaluate(()=>window.addEventListener('message',e=>{if(e.data?.state?.path&&!e.data.state.path.startsWith('/office/'))throw Error('unexpected path')}))
  const homes=[]
  for(const [width,scheme] of [[1024,'dark'],[1366,'light']]){
    await page.setViewportSize({width,height:850})
    await page.emulateMedia({colorScheme:scheme})
    await shell.locator('.zx-start').screenshot({path:join(logs,version+'-web-home-'+scheme+'.png')})
    homes.push(await measureHome(shell,scheme))
    assert.ok(await shell.locator('.zx-actions').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  if(process.argv.includes('--compare-home')){
    const baseline=join(temp,'home.json'),client=join(temp,'desktop.js')
    await writeFile(baseline,JSON.stringify(homes))
    await writeFile(client,execFileSync('tar',['-xOf',join(archives,'zx-office-'+version+'.tgz'),'package/dist/client.js'],{windowsHide:true,maxBuffer:32*1024*1024}))
    execFileSync(process.execPath,['scripts/home-test.mjs','--first-visit','--paired-home',baseline,client],{cwd:root,windowsHide:true,stdio:'inherit'})
  }
  const check=await page.evaluate(async editor=>{
    const send=async(path,body,credentials='include')=>(await fetch(editor+path,{method:body?'POST':'GET',body,credentials})).status
    return [await send('/files',undefined,'omit'),await send('/exchange','invalid'),await send('/files?name=bad.docx','invalid'),await send('/download?kind=docs&id=bad')]
  },editor)
  assert.deepEqual(check,[401,403,400,400])
  console.log('PASS login, grant, invalid OOXML and path guards')
  const archive=bundle
  for(const [kind,ext] of Object.entries({docs:'docx',sheets:'xlsx',slides:'pptx'})){
    if(process.env.ZX_KIND&&!process.env.ZX_KIND.includes(kind))continue
    try{
    const blank=run('tar','-xOf',archive,'blank.'+ext)
    const payload=!online&&kind==='slides'?titledDeck(blank):blank
    const input=shell.locator('input[type=file]').first()
    await input.setInputFiles({name:'test.'+ext,mimeType:'application/octet-stream',buffer:payload})
    const frame=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await shell.waitForSelector('.zx-status fieldset:enabled',{timeout:11000})
    console.log('READY',kind)
    const guarded=await shell.evaluate(async({kind,id,editor,hosted})=>{
      const call=(file,credentials)=>fetch(editor+'/assistant?probe&kind='+kind+'&id='+file,{
        method:'POST',credentials,body:JSON.stringify({op:'officeModels'})
      }).then(response=>response.status)
      return [await call(id,'omit'),await call(id.replace(/^[a-f0-9]+/,v=>v==='00000000'?'11111111':'00000000'),'include'),
        ...hosted?[]:[await call(id,'include')]]
    },{kind,id:new URL(frame.url()).searchParams.get('id'),editor,hosted})
    assert.deepEqual(guarded,hosted?[401,403]:[401,403,403])
    console.log('PASS assistant permission and document guards',kind)
    const skills=await frame.evaluate(async()=>{
      const id='test-skill-'+Date.now()
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('未收到技能目录')),6000)
        const receive=e=>{
          if(e.source!==parent||e.data?.type!=='zx-skills-result'||e.data.id!==id)return
          removeEventListener('message',receive)
          clearTimeout(timer)
          resolve(e.data.value?.entries?.map(item=>item.name))
        }
        addEventListener('message',receive)
        parent.postMessage({type:'zx-skills',id},document.querySelector('meta[name=zx-parent]').content)
      })
    })
    assert.ok(skills?.length&&!skills.includes('开源技术准入评估')&&!skills.includes('技术架构委员会会议纪要'),'内置技能目录无效')
    console.log('PASS skills',kind,skills.length)
    if(hosted&&!online){
      const {verifySkillPolicy,verifySkillGuards,verifyRemoval}=await import('./verify-host-skills.mjs')
      await verifySkillGuards(page,frame,kind)
      await verifySkillPolicy(frame,kind,logs,'web')
      if(kind==='slides')await verifyRemoval(frame,'web',async()=>{
        const confirmation=once(child.stdout,'data',{signal:AbortSignal.timeout(5000)})
        child.stdin.write('withdraw-test-skill\n')
        let [line]=await confirmation
        const signal=AbortSignal.timeout(5000)
        while(!line.includes('registry removed'))[line]=await once(child.stdout,'data',{signal})
      })
    }else assert.ok(!skills.includes('office-test-sample'))
    assert.equal(await frame.evaluate(()=>new Promise(resolve=>{
      const url=new URL(location.href)
      url.protocol='wss:'
      const other=new WebSocket(url)
      other.onopen=()=>{resolve('allowed');other.close()}
      other.onclose=()=>resolve('rejected')
    })),'rejected','同类第二个连接不得挤掉当前编辑器')
    if(kind==='docs'){const body=frame.locator('.ProseMirror').first();await body.click();await page.keyboard.type('WebAcceptance')}
    if(kind==='sheets')await frame.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1:B1').setValues([[5,'=A1*3']]))
    if(kind==='slides'){const notes=frame.locator('.notes-pane textarea');await notes.fill('WebAcceptance');await notes.blur()}
    await shell.getByText('未保存',{exact:true}).waitFor()
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.locator('.zx-file[data-kind='+kind+']').first().click({timeout:5000})
    assert.equal(await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame(),frame,'返回首页丢失编辑器')
    await shell.getByRole('button',{name:'文件操作'}).click()
    await shell.locator('.zx-status').getByRole('button',{name:'新建',exact:true}).click()
    const dialog=shell.getByRole('dialog',{name:'保存当前修改？'})
    await dialog.getByText('取消',{exact:true}).click()
    console.log('PASS resume dirty and cancel new',kind)
    await shell.getByText('未保存',{exact:true}).waitFor()
    await shell.getByRole('button',{name:'保存',exact:true}).click()
    await shell.getByText('已保存',{exact:true}).waitFor()
    const download=page.waitForEvent('download')
    await shell.getByText('下载副本',{exact:true}).click()
    const file=await download
    if(office)await file.saveAs(join(temp,'manual.'+ext))
    assert.equal(file.suggestedFilename(),'test.'+ext)
    const zip=await requireKw('jszip').loadAsync(await readFile(await file.path()))
    const xml=await zip.file({docs:'word/document.xml',sheets:'xl/worksheets/sheet1.xml',slides:'ppt/notesSlides/notesSlide1.xml'}[kind]).async('string')
    assert.ok(xml.includes(kind==='sheets'?'A1*3':'WebAcceptance'),'missing saved edit')
    const original=await page.evaluate(async ({editor,kind})=>{
      const get=path=>fetch(editor+path,{credentials:'include'})
      const rows=await (await get('/files')).json()
      const row=rows.find(r=>r.kind===kind)
      return Array.from(new Uint8Array(await (await get('/download?original&id='+row.key+'&kind='+kind)).arrayBuffer()))
    },{editor,kind})
    assert.ok(payload.equals(Buffer.from(original)),'原件发生变化')
    console.log('downloaded',ext,'verified, original intact')
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.locator('.zx-file[data-kind='+kind+']').first().click()
    await shell.waitForSelector('.zx-status fieldset:enabled')
    const restored=await (await shell.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    if(kind==='docs')await restored.getByText('WebAcceptance',{exact:false}).first().waitFor()
    if(kind==='sheets')await restored.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B1').getFormula()==='=A1*3')
    if(kind==='slides')await restored.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='WebAcceptance')
    console.log('reopened',ext)
    if(live)await (await import('./verify-web-live.mjs')).liveSample(restored,kind)
    else await verifyAssistant(restored,kind,hosted)
    if(!online){
      const {verifyMaterials}=await import('../tests/web-materials-visit.mjs')
      await verifyMaterials({frame:restored,shell,kind,enabled:hosted&&kind==='docs',logs})
      if(kind==='sheets'){
        const {verifySheetSources}=await import('../tests/web-sheet-visit.mjs')
        await verifySheetSources(restored,shell,hosted?'web':'standalone',logs,office?temp:undefined)
      }
    }
    await shell.getByText('返回首页',{exact:true}).click()
    await shell.waitForSelector('.zx-open:enabled')
    }catch(e){console.error('FAIL',kind,e.message.slice(0,170));process.exitCode=1;await shell.getByText('返回首页',{exact:true}).click({timeout:2000});await shell.waitForSelector('.zx-open:enabled')}
  }
  if(live&&!process.exitCode){
    assert.deepEqual(rejected,[])
    await verifyRelease(page,editor,sockets,false)
  }
  if(!live&&!process.exitCode&&!process.env.ZX_KIND){
    const waitLine=async line=>{
      const signal=AbortSignal.timeout(45000)
      while(true){
        const [data]=await once(child.stdout,'data',{signal})
        if(data.includes(line))return waitForForwarder()
      }
    }
    child.stdin.write('restart\n')
    await waitLine('zx-office ready')
    await page.reload()
    const after=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
    await after.waitForSelector('.zx-open:enabled')
    assert.equal(await after.locator('.zx-file').count(),3)
    for(const kind of ['docs','sheets','slides']){
      await after.locator('.zx-file[data-kind='+kind+']').click()
      await after.waitForSelector('.zx-status fieldset:enabled')
      const reopened=await (await after.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
      if(kind==='docs')await reopened.getByText('WebAcceptance',{exact:false}).first().waitFor()
      if(kind==='sheets')await reopened.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('B1').getFormula()==='=A1*3')
      if(kind==='slides')await reopened.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='WebAcceptance')
      if(!online&&hosted&&kind==='sheets'){
        await reopened.waitForFunction(()=>{
          const book=window.__genofficeDebug.univerAPI.getActiveWorkbook()
          return book.getSheets().some(sheet=>sheet.getSheetName()==='合并明细')
        },null,{timeout:10000})
        console.log('PASS merged Excel sheet survives '+platform+' restart')
      }
      if(!online&&kind==='docs'){
        const {verifyMaterials}=await import('../tests/web-materials-visit.mjs')
        await verifyMaterials({frame:reopened,shell:after,kind,enabled:false,logs})
      }
      console.log('PASS '+platform+' restart',kind)
      if(!online)await verifyReadOnly({page,shell:after,frame:reopened,kind,editor,logs})
      await after.getByText('返回首页',{exact:true}).click()
    }
    assert.equal(await after.locator('.zx-office-frame').count(),3)
    for(const [kind,title] of Object.entries({docs:'Word 文档',sheets:'Excel 工作簿',slides:'PPT 演示文稿'})){
      await after.getByRole('button',{name:'新建',exact:true}).click()
      await after.getByRole('menuitem',{name:title}).click()
      await after.waitForSelector('.zx-status fieldset:enabled')
      const fresh=await (await after.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
      if(kind==='docs'){
        await fresh.locator('.ProseMirror').first().click()
        await page.keyboard.type('KeepAllThree')
      }
      if(kind==='sheets')await fresh.evaluate(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1').setValue(123))
      if(kind==='slides'){
        const notes=fresh.locator('.notes-pane textarea')
        await notes.fill('KeepAllThree')
        await notes.blur()
      }
      await after.getByText('未保存',{exact:true}).waitFor()
      await after.getByText('返回首页',{exact:true}).click()
      console.log('PASS new',title)
    }
    await after.waitForSelector('.zx-open:enabled')
    assert.equal(await after.locator('.zx-file.zx-resume').filter({hasText:'未保存'}).count(),3)
    if(!online&&hosted){
      const {visitHistory}=await import('../tests/workbench-history-visit.mjs')
      await visitHistory(after,logs,'dirty')
    }
    for(const kind of ['slides','sheets','docs']){
      await after.locator('.zx-file.zx-resume[data-kind='+kind+']').click()
      await after.waitForSelector('.zx-status fieldset:enabled')
      const active=await (await after.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
      if(kind==='docs')await active.locator('.ProseMirror').getByText('KeepAllThree').first().waitFor()
      if(kind==='sheets')await active.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1').getValue()===123)
      if(kind==='slides')await active.waitForFunction(()=>document.querySelector('.notes-pane textarea')?.value==='KeepAllThree')
      await after.getByRole('button',{name:'保存',exact:true}).click()
      await after.getByText('已保存',{exact:true}).waitFor()
      await after.getByText('返回首页',{exact:true}).click()
    }
    console.log('PASS three concurrent unsaved edits and duplicate connection guards')
    const modified=[]
    if(hosted)for(const kind of ['docs','sheets','slides']){
      try{modified.push(await verifyWrite(page,after,kind,office?temp:null,writeLive))}
      catch(error){console.error('FAIL model write',kind,error.message.slice(0,135));process.exitCode=1}
    }
    if(writeLive)for(const [kind,tool] of Object.entries({docs:'insert_content',sheets:'propose_operations',slides:'apply_ops'})){
      assert.ok(channels.has('LIVE model tool '+kind+' '+tool),'缺少真实模型工具返回 '+kind)
      assert.ok(channels.has('LIVE receipt '+kind),'缺少编辑器回执 '+kind)
    }
    await after.locator('.zx-card-docs').click()
    await after.getByText('我的模板',{exact:true}).click()
    await after.getByText('新建个人模板',{exact:true}).click()
    await after.locator('input[name=title]').fill('验收模板')
    await after.locator('textarea[name=body]').fill('# 个人模板验收\n正文样本')
    await after.getByText('保存模板',{exact:true}).click()
    await after.locator('.wh-preview[title="验收模板"]').click()
    await after.getByText('使用模板',{exact:true}).click()
    const draft=await (await after.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
    await draft.locator('.ProseMirror').getByText('正文样本').first().waitFor()
    await after.getByRole('button',{name:'保存',exact:true}).click()
    await after.getByText('已保存',{exact:true}).waitFor()
    console.log('PASS personal template')
    if(hosted&&!process.exitCode){
      child.stdin.write('restart\n')
      await waitLine('zx-office ready')
      await page.reload()
      const replay=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
      for(const {kind,name} of modified){
        await replay.waitForSelector('.zx-open:enabled')
        await replay.locator('.zx-file[data-kind='+kind+']').filter({hasText:name}).click()
        await replay.waitForSelector('.zx-status fieldset:enabled')
        const editor=await (await replay.waitForSelector('.zx-office-frame:not([hidden])')).contentFrame()
        if(kind==='docs')await editor.locator('.ProseMirror').getByText('OfficeToolWrite').first().waitFor()
        if(kind==='sheets')await editor.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('C3').getValue()===79)
        if(kind==='slides')await editor.waitForFunction(live=>{
          const notes=document.querySelector('.notes-pane textarea')?.value
          return live?notes?.includes('OfficeToolWrite')&&notes.includes('周四'):notes==='OfficeToolWrite'
        },writeLive)
        if(writeLive&&kind==='docs'){
          const text=await editor.locator('.ProseMirror').first().innerText()
          assert.ok(text.includes('KeepAllThree')&&text.includes('周三'))
        }
        if(writeLive&&kind==='sheets')await editor.waitForFunction(()=>window.__genofficeDebug.univerAPI.getActiveWorkbook().getActiveSheet().getRange('A1').getValue()===123)
        if(!online)await (await import('./verify-web-conflict.mjs')).verifyConflict(page,replay,editor,kind,child)
        await replay.getByText('返回首页',{exact:true}).click()
        console.log('PASS tool output after '+platform+' restart',kind)
      }
    }
    if(office&&!process.exitCode)execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-STA','-File',
      join(root,'scripts/verify-web-office.ps1'),temp,...(hosted&&!online?['-WithMerged']:[]),...(hosted?['-WithTools']:[]),...(writeLive?['-LiveWrite']:[])],{windowsHide:true,stdio:'inherit'})
    assert.deepEqual(rejected,[],'助手请求出现意外失败')
    if(!process.exitCode)await verifyRelease(page,editor,sockets,!hosted)

  }
  }
} catch(error){
  if(!online)for(const frame of page?.frames()??[])console.log(new URL(frame.url()||'about:blank').pathname,(await frame.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(-250))
  throw error
} finally{
  await browser?.close()
  if(child&&child.exitCode===null){child.stdin.end('stop\n');await once(child,'exit')}
  server?.closeAllConnections()
  server?.close()
  f?.close()
  await rm(temp,{recursive:true,force:true,maxRetries:4})
}
