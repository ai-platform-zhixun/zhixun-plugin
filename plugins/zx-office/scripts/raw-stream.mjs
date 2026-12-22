import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {kw,requireKw} from './dev-paths.mjs'

export function rawPrelude(){
  if(requireKw('pako/package.json').version!=='1.0.11')throw Error('请复核 pako 版本和流式接口。')
  return requireKw('esbuild').buildSync({
    absWorkingDir:resolve(import.meta.dirname,'..'),entryPoints:['src/web/raw-stream.ts'],
    bundle:true,write:false,minify:true,format:'iife',platform:'browser',target:'chrome86',
    alias:{pako:resolve(kw,'node_modules/pako')}
  }).outputFiles[0].text
}

export function rawLicense(){
  const source=readFileSync(requireKw.resolve('pako/lib/zlib/inflate.js'),'utf8')
  const notice=source.slice(source.indexOf('// (C)'),source.indexOf('var utils'))
  if(!notice.includes('This notice may not be removed'))throw Error('缺少 zlib 许可声明。')
  return '\npako 1.0.11\n'+readFileSync(requireKw.resolve('pako/LICENSE'),'utf8')+'\n'+notice+'\n'
}
