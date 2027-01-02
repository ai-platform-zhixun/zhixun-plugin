import {createRequire} from 'node:module'
import {join,posix,win32} from 'node:path'
import {readFileSync} from 'node:fs'

export const name='zx-office'
// The runtime may host the assistant separately. Older hosts ignore this flag.
export const officeAssistantProtocol=1
export function bundleDirectory(env,platform){
  const legacy=env.ZX_OFFICE_LINUX_BUNDLE
  const bundle=env.ZX_OFFICE_BUNDLE||legacy
  if(!bundle)return
  if(legacy&&(platform!=='linux'||legacy!==bundle))throw Error('Linux 引擎配置冲突')
  if(platform==='linux' ? !posix.isAbsolute(bundle) :
    platform!=='win32'||!win32.isAbsolute(bundle)||!/^[a-z]:[\\/]/i.test(bundle))
    throw Error('请配置本平台私有引擎的绝对路径')
  return bundle
}

export function validateBundle(manifest,pkg,platform,arch){
  const target=platform==='win32'?'windows-x64':platform==='linux'?'linux-x64':null
  if(!target||arch!=='x64'||manifest.target!==target||manifest.arch!==arch||manifest.platform!==platform)
    throw Error('文档工作台引擎与服务器平台不匹配')
  if(pkg.name!==name||manifest.plugin?.name!==name||manifest.plugin.version!==pkg.version||manifest.protocol?.version!==1)
    throw Error('文档插件与引擎版本或协议不一致')
  return target
}

export function fileCapability(ctx,required){
  const files=ctx.workspaceFiles
  if(typeof files?.request==='function')return files.request.bind(files)
  if(required)throw Error('企业文件区未接入，无法启动文档工作台。')
}

// Enterprise workers receive only a host-owned file capability. The native
// DSH service path keeps the existing optional model integration.
const enterprise=process.env.ZX_OFFICE_MODE==='enterprise'
export const inject=enterprise?['workspaceFiles']:process.env.ZX_OFFICE_BUNDLE||process.env.ZX_OFFICE_LINUX_BUNDLE
  ?['llm','agentDefaultModel','sessions','modelController','sessionController','workspaceRegistry']:[]
export async function apply(ctx,config={}){
  const bundle=bundleDirectory(process.env,process.platform)
  if(!bundle){
    if(enterprise)throw Error('企业文档引擎未配置')
    return
  }
  const requestFile=fileCapability(ctx,enterprise)
  const manifest=JSON.parse(readFileSync(join(bundle,'build-manifest.json'),'utf8'))
  const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
  validateBundle(manifest,pkg,process.platform,process.arch)
  const {startOffice}=createRequire(import.meta.url)(join(bundle,'server.cjs'))
  const stop=await startOffice(enterprise&&!ctx.llm?undefined:ctx,config,requestFile)
  try{ctx.effect(()=>stop,'文档工作台 Web 服务')}
  catch(error){await stop();throw error}
}
