import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {verifyOfficeMark} from './office-brand.mjs'
import {kw,requireKw} from './dev-paths.mjs'

const root=resolve(import.meta.dirname,'..')
const {build}=requireKw('esbuild')
export async function buildClient(outfile,platform){
  if(!['desktop','web'].includes(platform))throw Error('未知办公插件宿主')
  const {minutesPages}=await import('./minutes-pages.mjs')
  await build({
    absWorkingDir:root,nodePaths:[resolve(kw,'node_modules')],bundle:true,logLevel:'warning',
    entryPoints:['src/client.tsx'],outfile,platform:'browser',format:'cjs',target:'chrome86',
    define:minutesPages,jsx:'automatic',external:['react','react/jsx-runtime'],loader:{'.css':'text','.png':'dataurl'},
    banner:{js:"window.__ModuleLoader__.load({ id:'zx-office', factory(require) {const module={exports:{}};const exports=module.exports;const ZX_OFFICE_WEB="+(platform==='web')+";"},
    footer:{js:'return module.exports; } });'}
  })
  verifyOfficeMark(await readFile(resolve(root,outfile),'utf8'))
}
