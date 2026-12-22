import {createRequire} from 'node:module'
import {isAbsolute,join} from 'node:path'
import {readFileSync} from 'node:fs'

// Only the Linux administrator may configure the installed, private engine.
// An absent setting preserves deployments using the standalone file service.
export const name='zx-office'
export const inject=process.env.ZX_OFFICE_LINUX_BUNDLE?['llm','agentDefaultModel','sessions','modelController','sessionController','workspaceRegistry']:[]
export async function apply(ctx,config={}){
  const bundle=process.env.ZX_OFFICE_LINUX_BUNDLE
  if(!bundle)return
  if(process.platform!=='linux'||!isAbsolute(bundle))throw Error('需要 Linux 配套引擎的绝对目录。')
  const manifest=JSON.parse(readFileSync(join(bundle,'build-manifest.json'),'utf8'))
  const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'))
  if(manifest.plugin.version!==pkg.version||pkg.name!==name)throw Error('文档插件与 Linux 引擎版本不一致。')
  const {startOffice}=createRequire(import.meta.url)(join(bundle,'server.cjs'))
  const stop=await startOffice(ctx,config)
  try{ctx.effect(()=>stop,'文档工作台 Linux 服务')}
  catch(error){await stop();throw error}
}
