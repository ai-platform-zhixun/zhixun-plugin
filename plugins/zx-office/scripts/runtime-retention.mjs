/** Reclaim only unpacked build outputs that can be recovered byte for byte from the release. */
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {lstat,readFile,readdir,realpath,rmdir,unlink,writeFile} from 'node:fs/promises'
import {basename,dirname,join,relative,resolve,sep} from 'node:path'
import {promisify} from 'node:util'
import {requireKw} from './dev-paths.mjs'

const run=promisify(execFile)
const versionPattern=/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/
const compare=new Intl.Collator('en',{numeric:true}).compare
const skip=()=>{}
const warning=(version,error)=>console.warn('Office 构建副本保留',version,error.message)

async function identity(path,directory=false){
  const info=await lstat(path,{bigint:true})
  if(info.isSymbolicLink()||relative(path,await realpath(path))!==''||
      !(directory?info.isDirectory():info.isFile()&&info.nlink===1n))throw Error('不可信路径 '+path)
  return [info.dev,info.ino,info.ctimeNs,info.size].join('/')
}

async function exists(path){
  try{await lstat(path);return true}
  catch(error){if(error.code==='ENOENT')return false;throw error}
}

async function hash(path){
  const digest=createHash('sha256')
  for await(const bytes of createReadStream(path))digest.update(bytes)
  return digest.digest('hex')
}

async function release(root,v){
  const dir=join(root,'release')
  await identity(dir,true)
  const desktop='zx-office-'+v+'.tgz',web='zx-office-'+v+'-web.tgz',linux='zx-office-engine-'+v+'-linux-x64.tar.gz'
  const report=join(dir,'zx-office-'+v+'-comparison.json')
  const snapshot=new Map([[report,await identity(report)]])
  const {version,artifacts}=JSON.parse(await readFile(report,'utf8'))
  if(version!==v)throw Error('归档版本不符')
  for(const file of [desktop,web,linux]){
    const path=join(dir,file)
    snapshot.set(path,await identity(path))
    if(await hash(path)!==artifacts[file])throw Error('归档有变化 '+file)
  }
  return {desktop:join(dir,desktop),linux:join(dir,linux),snapshot,digest:await hash(report)}
}

// Bind each successful acceptance to the exact comparison report. Never update a prior receipt in place.
async function rollbackVersion(runtime,version,current,versions){
  const name='.zx-accepted-'+version+'-'+current.digest
  try{await writeFile(join(runtime,name),'',{flag:'wx'})}
  catch(error){if(error.code!=='EEXIST')throw error}
  const accepted=new Map()
  for(const file of await readdir(runtime)){
    const match=/^\.zx-accepted-(\d+\.\d+\.\d+)-([a-f0-9]{64})$/.exec(file)
    if(!match||compare(match[1],version)>=0)continue
    const [,v,sha]=match
    if(!accepted.has(v))accepted.set(v,new Set())
    accepted.get(v).add(sha)
  }
  const previous=[...accepted.keys()].sort(compare).at(-1)??versions.at(-1)
  if(!previous||!versions.some(v=>compare(v,previous)<0))return
  const rollback=await release(dirname(runtime),previous)
  await unchanged(rollback.snapshot)
  if(accepted.has(previous)&&!accepted.get(previous).has(rollback.digest))throw Error('回滚归档已替换')
  return {previous,rollback}
}

async function unchanged(snapshot){
  for(const [path,id] of snapshot){
    if(await identity(path)!==id)throw Error('验收期间归档有变化 '+path)
  }
}

// Read the locked engine's tar implementation without extracting any archive path.
// The Linux archive also contains shared JS files omitted from the Windows package.
async function contents(pair){
  const tar=requireKw('tar')
  const files=new Map()
  for(const [file,prefix] of [[pair.desktop,'package/dist/engine/'],[pair.linux,'engine/']]){
    const seen=new Set()
    let invalid=false
    await tar.t({file,strict:true,onReadEntry(entry){
      if(!entry.path.startsWith(prefix)||entry.type==='Directory')return
      const key=entry.path.slice(prefix.length)
      if(entry.type!=='File'||seen.has(key)||key.split('/').some(p=>!p||p==='.'||p==='..')){invalid=true;return}
      seen.add(key)
      const digest=createHash('sha256')
      entry.on('data',bytes=>digest.update(bytes))
      entry.on('end',()=>{
        if(!files.has(key))files.set(key,new Set())
        files.get(key).add(digest.digest('hex'))
      })
    }})
    if(invalid||!seen.size)throw Error('引擎归档目录异常')
  }
  return files
}

async function idle(paths){
  if(process.platform!=='win32')return false
  const shell=join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe')
  const script=[
    "$ErrorActionPreference='Stop'",
    '$dirs=$env:ZX_GUARD_DIRS | ConvertFrom-Json',
    '$busy=Get-CimInstance Win32_Process | Where-Object {',
    '  $line=($_.ExecutablePath+" "+$_.CommandLine).Replace("/", "\\")',
    '  foreach($dir in $dirs){if($line.IndexOf($dir,[StringComparison]::OrdinalIgnoreCase) -ge 0){return $true}}',
    '  $_.Name -in @("node.exe","wsl.exe") -and $line -match "(pack-all|build-linux|pack-web|scripts[\\\\/]engine)\\.mjs"',
    '}',
    '@($busy).Count',
  ].join("\n")
  const {stdout}=await run(shell,['-NoProfile','-NonInteractive','-Command',script],{
    windowsHide:true,timeout:15000,env:{...process.env,ZX_GUARD_DIRS:JSON.stringify(paths)},
  })
  return stdout.trim()==='0'
}

async function references(root,versions){
  const sources=['.']
  if(basename(root)==='zx-office'&&basename(dirname(root))==='plugins'){
    for(const dir of ['zhixun-desktop/docs','zhixun-desktop/scripts','zhixun-desktop/apps/desktop/scripts',
      'zhixun-web/docs','../AI_Project_Dev/智询设计','../AI_Project_Dev/outputs']){
      const path=resolve(root,'../../..',dir)
      if(await exists(path))sources.push(path)
    }
  }
  const args=['--no-config','--hidden','--no-ignore','--no-filename','-iowF',
    '-g','*.{md,mdx,ps1,cmd,bat,sh,json,jsonc,txt,yml,yaml,mjs,cjs,js,ts,tsx,py}',
    '-g','!**/{.git,node_modules,engine,third-party,runtime,release,dist,local-data,user-data}/**']
  for(const v of versions)for(const name of ['native-brand-'+v,'linux-x64/'+v,'linux-x64\\'+v,'linux-x64\\\\'+v]){
    args.push('-e',name)
  }
  try{
    const {stdout}=await run('rg',[...args,'--',...sources],{cwd:root,windowsHide:true,timeout:60000})
    return new Set(stdout.split(/\r?\n/).map(match=>match.match(/\d+\.\d+\.\d+$/)?.[0]))
  }catch(error){
    if(error.code===1)return new Set()
    throw Error('无法核实历史构建引用',{cause:error})
  }
}

async function inspect(base,archives){
  const files=[],dirs=[]
  async function walk(path){
    const id=await identity(path,true)
    for(const entry of await readdir(path,{withFileTypes:true})){
      const child=join(path,entry.name)
      if(entry.isSymbolicLink()||/^(?:\.keep|\.git|\.env|\.evidence|local-data|user-data|rollback)$/i.test(entry.name))throw Error('含受保护内容')
      if(entry.isDirectory()){await walk(child);continue}
      const key=relative(base,child).split(sep).join('/')
      const file=await identity(child)
      if(!archives.get(key)?.has(await hash(child)))throw Error('文件不在同版归档中 '+key)
      files.push([child,file])
    }
    dirs.push([path,id])
  }
  await walk(base)
  return {files,dirs}
}

async function retire(root,v,current,rollback,isIdle){
  const runtime=join(root,'runtime')
  const stage=join(runtime,'linux-x64',v)
  const win=join(runtime,'native-brand-'+v),linux=join(stage,'engine')
  if(!await exists(win)&&!await exists(linux))return
  const pinned=async()=>await exists(join(stage,'.keep'))||await exists(join(win,'.keep'))||await exists(join(linux,'.keep'))
  if(await pinned())return
  await identity(stage,true)
  const manifest=join(stage,'build-manifest.json')
  const stamp=await identity(manifest)
  const meta=JSON.parse(await readFile(manifest,'utf8'))
  if(meta.plugin?.name!=='zx-office'||meta.plugin.version!==v||meta.target!=='linux-x64'||
    meta.sharedRuntime!=='runtime/native-brand-'+v)throw Error('构建清单不匹配')
  const pair=await release(root,v)
  const archived=await contents(pair)
  const trees=[]
  for(const base of [win,linux])if(await exists(base))trees.push(await inspect(base,archived))
  if(!await isIdle([win,stage]))throw Error('仍有进程使用或无法核实占用')
  for(const snapshot of [current.snapshot,rollback.snapshot,pair.snapshot])await unchanged(snapshot)
  if(await identity(manifest)!==stamp||await pinned())throw Error('版本状态已变化')
  // Validate BOTH trees before touching either. Never delete recursively, even if a new file appears.
  for(const tree of trees){
    for(const [dir,id] of tree.dirs)if(await identity(dir,true)!==id)throw Error('目录已变化')
    await unchanged(tree.files)
  }
  for(const tree of trees){
    for(const [file,id] of tree.files){
      if(await identity(file)!==id)throw Error('构建文件已变化')
      await unlink(file)
    }
    for(const [dir] of tree.dirs)await rmdir(dir)
  }
  console.log('Office 已清理历史构建副本',v)
}

/** Capture before the first assertion, call the returned function only after successful teardown. */
export async function beginRuntimeAcceptance(root,version,{idle:isIdle=idle}={}){
  try{
    if(!versionPattern.test(version))throw Error('版本号无效')
    await identity(root,true)
    const current=await release(root,version)
    const packageFile=join(root,'package.json')
    current.snapshot.set(packageFile,await identity(packageFile))
    return async (exitCode=process.exitCode)=>{
      if(exitCode)return
      try{
        await unchanged(current.snapshot)
        const pkg=JSON.parse(await readFile(packageFile,'utf8'))
        if(pkg.name!=='zx-office'||pkg.version!==version)throw Error('工作区版本已变化')
        const runtime=join(root,'runtime')
        await identity(runtime,true)
        await identity(join(runtime,'linux-x64'),true)
        const versions=(await readdir(join(root,'release')))
          .map(name=>/^zx-office-(\d+\.\d+\.\d+)-comparison\.json$/.exec(name)?.[1])
          .filter(v=>v&&versionPattern.test(v)&&compare(v,version)<0).sort(compare)
        const anchor=await rollbackVersion(runtime,version,current,versions)
        if(!anchor)return
        const {previous,rollback}=anchor
        const candidates=[]
        for(const v of versions){
          if(compare(v,previous)>=0)continue
          if(await exists(join(runtime,'native-brand-'+v))||await exists(join(runtime,'linux-x64',v,'engine')))candidates.push(v)
        }
        if(!candidates.length)return
        const pins=await references(root,candidates)
        for(const v of candidates){
          if(pins.has(v))continue
          try{await retire(root,v,current,rollback,isIdle)}
          catch(error){warning(v,error)}
        }
      }catch(error){warning(version,error)}
    }
  }catch(error){warning(version,error);return skip}
}
