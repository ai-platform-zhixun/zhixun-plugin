// Run with a trusted comparison report and artifacts from the same offline release.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {access,chmod,copyFile,lstat,mkdir,mkdtemp,readFile,rename,rm,unlink} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'

async function digest(path){
  const hash=createHash('sha256')
  for await(const block of createReadStream(path))hash.update(block)
  return hash.digest('hex')
}

async function install(report,base){
  if(!report||!base)throw Error('用法 node install-web.mjs <comparison.json> <私有安装根目录>')
  const windows=process.platform==='win32'
  if((!windows&&process.platform!=='linux')||process.arch!=='x64')throw Error('需要 Windows 或 Linux x64')
  const target=windows?'windows-x64':'linux-x64'
  const {version,artifacts}=JSON.parse(await readFile(report,'utf8'))
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('版本号无效')
  const filename='zx-office-engine-'+version+'-'+target+'.tar.gz'
  const web='zx-office-'+version+'-web.tgz'
  const parent=resolve(base),destination=join(parent,version+'-'+target)
  await mkdir(parent,{recursive:true,mode:0o700})
  if(!(await lstat(parent)).isDirectory())throw Error('请使用私有本地目录')
  const staging=await mkdtemp(join(parent,'.install-'))
  let moved=false
  try{
    const archive=join(staging,'payload.tar.gz')
    await copyFile(join(dirname(resolve(report)),filename),archive)
    if(await digest(archive)!==artifacts[filename])throw Error('服务包摘要不匹配')
    const current=await lstat(destination).catch(error=>{if(error.code!=='ENOENT')throw error})
    if(current)throw Error('目标版本已存在，拒绝覆盖 '+destination)
    execFileSync('tar',['-xzf',archive,'-C',staging],{windowsHide:true})
    await unlink(archive)
    const info=JSON.parse(await readFile(join(staging,'build-manifest.json'),'utf8'))
    if(info.target!==target||info.platform!==process.platform||info.arch!=='x64'||info.protocol?.version!==1||
      info.plugin?.name!=='zx-office'||info.plugin.version!==version||await digest(join(staging,web))!==artifacts[web])
      throw Error('插件、协议或平台不匹配')
    const ext=windows?'.exe':''
    const native='engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar'+ext
    const entry=info.artifacts.find(file=>file.path===native)
    if(!entry||entry.sha256!==await digest(join(staging,native)))throw Error('表格程序摘要不匹配')
    const electron=join(staging,'electron','electron'+ext)
    for(const path of ['server.cjs','launch.mjs'])await access(join(staging,path))
    await access(electron)
    if(!windows){
      await chmod(electron,0o755)
      await chmod(join(staging,native),0o755)
    }
    await rename(staging,destination)
    moved=true
    console.log('ZX_OFFICE_BUNDLE='+destination)
    console.log('DSH Web 插件 '+join(destination,web))
  }finally{
    if(!moved)await rm(staging,{force:true,recursive:true,maxRetries:4})
  }
}
install(...process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1})
