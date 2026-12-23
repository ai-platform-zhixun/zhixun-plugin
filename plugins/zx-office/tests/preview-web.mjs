// Interactive local smoke test. No real login, enterprise data or model.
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
import {homedir} from 'node:os'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {staticOfficeFixture} from '../scripts/verify-static-office.mjs'
import {version as current} from '../scripts/version.mjs'
import {requireKw} from '../scripts/dev-paths.mjs'
const smoke=process.argv.includes('--smoke')
const version=process.argv.slice(2).find(arg=>arg!=='--smoke')||current
assert.match(version,/^\d+\.\d+\.\d+$/)
delete process.env.MIMO_API_KEY
const runId=randomBytes(12).toString('hex')
const root=resolve(import.meta.dirname,'..'),web=resolve(root,'../../../zhixun-web/zhixun')
const archives=join(root,'release')
const receipt=JSON.parse(await readFile(join(archives,'zx-office-'+version+'-comparison.json'),'utf8'))
for(const file of ['zx-office-'+version+'-web.tgz','zx-office-engine-'+version+'-linux-x64.tar.gz']){
  const hash=createHash('sha256').update(await readFile(join(archives,file))).digest('hex')
  assert.equal(hash,receipt.artifacts[file])
}
const logs=join(root,'.evidence/office-dual-runtime')
await mkdir(logs,{recursive:true})
const temp=await mkdtemp(join(logs,'preview-'))
const downloads=smoke?join(temp,'downloads'):join(homedir(),'Downloads','智询试用-'+runId.slice(0,8))
const linux=p=>'/mnt/'+p[0].toLowerCase()+p.slice(2).replaceAll('\\','/')
const run=(command,...args)=>execFileSync(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe']})
const local=p=>import(pathToFileURL(resolve(web,p)))
let f,browser,server,child,page,host
try{
  process.chdir(web)
  const kernel=join(temp,'kernel')
  const {build}=await local('node_modules/vite/dist/node/index.js')
  const {default:configure}=await local('vite.config.mjs')
  const config=configure({command:'serve',mode:'production',isPreview:true})
  await build({...config,configFile:false,publicDir:false,logLevel:'error',build:{target:'chrome86',cssTarget:'chrome86',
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
  f.ttl=4*3600000
  f.bench.plugins=[{name:'zx-office'}]
  f.bench.name='文档工作台'
  f.publish=(path,search,res)=>{
    assert.equal(path,'plugins/zx-office/client.js')
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(client)
  }
  const secret=randomBytes(32).toString('hex')
  const port=24000+Math.floor(Math.random()*8000),editor='https://editor.example.test:'+port
  run('wsl.exe','-d','Ubuntu','--exec','openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=app.example.test','-addext','subjectAltName=DNS:app.example.test,DNS:editor.example.test','-keyout',linux(join(temp,'key.pem')),'-out',linux(join(temp,'cert.pem')))
  const authority=join(temp,'launch.mjs')
  await writeFile(authority,run('tar','-xOf',join(archives,'zx-office-engine-'+version+'-linux-x64.tar.gz'),'launch.mjs'))
  const {createLauncher}=await import(pathToFileURL(authority).href)
  server=createServer({key:await readFile(join(temp,'key.pem')),cert:await readFile(join(temp,'cert.pem'))},(req,res)=>{
    const target=new URL(req.url,f.url)
    if(req.headers.host!==new URL(host).host||target.origin!==new URL(f.url).origin)return res.writeHead(403).end()
    const upstream=request(target,{headers:req.headers,method:req.method},reply=>{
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
  staticOfficeFixture(f,launch)
  const env={ZX_OFFICE_PARENT:host,ZX_OFFICE_EDITOR:editor,ZX_OFFICE_PORT:String(port),ZX_OFFICE_KEY:secret,
    ZX_OFFICE_TLS_KEY:linux(join(temp,'key.pem')),ZX_OFFICE_TLS_CERT:linux(join(temp,'cert.pem'))}
  child=spawn('wsl.exe',['-d','Ubuntu','--exec','bash','-ec',[
    'set -eu',
    'umask 077',
    'export PATH="$HOME/.local/bin:$PATH"',
    'export ZX_OFFICE_LINUX_ELECTRON="$HOME/.local/zhixun-electron/44.7.0/electron"',
    'export ZX_OFFICE_DATA="$HOME/.local/share/zhixun-office-preview/$2"',
    'mkdir -p "$HOME/.local/share/zhixun-office-preview"',
    'if [[ $3 == trial ]]; then mkdir "$ZX_OFFICE_DATA"; fi',
    'stage="$(mktemp -d /tmp/zx-office-preview-XXXXXXXX)"',
    'trap \'if [[ "$stage" =~ ^/tmp/zx-office-preview-[[:alnum:]]{8}$ ]]; then rm -rf -- "$stage"; fi\' EXIT',
    'if [[ $3 == smoke ]]; then export ZX_OFFICE_DATA="$stage/synthetic"; fi',
    'cd "$stage"',
    'tar -xzf "$1"',
    'chmod +x engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar',
    'node server.cjs </dev/null &',
    'pid=$!',
    'read -r mode || true',
    'kill -TERM "$pid" 2>/dev/null || true',
    'wait "$pid" || true'
  ].join('\n'),'office-preview',linux(join(archives,'zx-office-engine-'+version+'-linux-x64.tar.gz')),runId,smoke?'smoke':'trial'],{windowsHide:true,
    env:{...process.env,...env,WSLENV:[process.env.WSLENV,...Object.keys(env)].filter(Boolean).join(':')}})
  child.stderr.resume()
  const signal=AbortSignal.timeout(60000)
  while(child.exitCode===null){
    const [chunk]=await once(child.stdout,'data',{signal})
    if(chunk.includes('zx-office ready'))break
  }
  child.stdout.resume()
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
  browser=await requireKw('playwright').chromium.launch({headless:smoke,executablePath:process.env.ZX_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--ignore-certificate-errors-spki-list='+fingerprint,'--no-proxy-server','--host-resolver-rules=MAP *.example.test 127.0.0.1']})
  console.log('Chrome',browser.version())
  const context=await browser.newContext({viewport:null})
  await context.addInitScript(origin=>{if(window===parent&&location.origin===origin)sessionStorage.setItem('zhixun.token','fixture')},host)
  page=await context.newPage()
  let sequence=0
  const pending=new Set()
  page.on('download',download=>{
    const filename=download.suggestedFilename().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(-140)
    const target=join(downloads,String(++sequence)+'-'+filename)
    const saving=mkdir(downloads,{recursive:true}).then(()=>download.saveAs(target)).then(()=>{
      console.log('Download saved in',downloads)
      return target
    }).catch(()=>{
      console.warn('下载失败，请使用另存为并同时保存到本机。')
      return null
    })
    pending.add(saving)
    void saving.finally(()=>pending.delete(saving))
  })
  await page.goto(f.url.replace(new URL(f.url).origin,host))
  const shell=await (await page.waitForSelector('.workbench-deck-page[data-visible="true"] iframe')).contentFrame()
  await shell.waitForSelector('.zx-open:enabled')
  await page.evaluate(v=>{document.title='智询文档工作台 '+v+' · 本机试用'},version)
  if(smoke){
    const bytes=run('tar','-xOf',join(archives,'zx-office-engine-'+version+'-linux-x64.tar.gz'),'blank.docx')
    await shell.locator('input[type=file]').first().setInputFiles({name:'test.docx',mimeType:'application/octet-stream',buffer:bytes})
    await shell.waitForSelector('.zx-status fieldset:enabled')
    const event=page.waitForEvent('download')
    await shell.getByRole('button',{name:'下载副本',exact:true}).click()
    await event
    await Promise.all(pending)
    assert.deepEqual(await readFile(join(downloads,'1-test.docx')),bytes)
    console.log('PASS local Web trial and downloaded bytes',version)
  }else{
    console.log('READY',version,'Linux data ~/.local/share/zhixun-office-preview/'+runId)
    await page.bringToFront()
    await new Promise(resolve=>{page.once('close',resolve);browser.once('disconnected',resolve)})
    await Promise.all(pending)
  }
}finally{
  await browser?.close()
  if(child&&child.exitCode===null){child.stdin.end('stop\n');await once(child,'exit')}
  server?.closeAllConnections()
  server?.close()
  f?.close()
  await rm(temp,{recursive:true,force:true,maxRetries:4})
}
