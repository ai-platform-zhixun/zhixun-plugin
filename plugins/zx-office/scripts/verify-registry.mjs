import {resolve} from 'node:path'
import {requireKw} from './dev-paths.mjs'

// Resolve each host's own DSH implementation. No filesystem skill provider
// or employee directory is mounted in either test environment.
export async function buildRegistry(root,outfile){
  const source={
    cordis:'vendor/cordis',cosmokit:'vendor/cosmokit',schemastery:'vendor/schemastery',
    'dsh-error':'packages/util/error','dsh-util-values':'packages/util/values',
    'dsh-scope':'packages/core/scope','dsh-skill':'packages/skill/skill'
  }
  const alias=Object.fromEntries(Object.entries(source).map(([name,folder])=>[
    '@deepseek-ai/'+name,resolve(root,folder,'src/index.ts')
  ]))
  const result=await requireKw('esbuild').build({
    entryPoints:[resolve(import.meta.dirname,'../tests/registry-host.mjs')],
    bundle:true,platform:'node',target:'node24',format:'esm',alias,
    tsconfigRaw:{compilerOptions:{experimentalDecorators:true}},
    outfile,write:!!outfile,logLevel:'silent'
  }).catch(error=>{throw Error(error.errors?.map(item=>item.text).join(', ')||error.message)})
  if(!outfile)return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
}
