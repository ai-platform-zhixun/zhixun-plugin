import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {desktopPath,requireKw} from './dev-paths.mjs'

export async function verifyHosts(temp,desktop,web){
  const dsh=resolve(import.meta.dirname,'../../../../zhixun-web/dsh')
  const boot='packages/boot/app-boot'
  for(const [base,pkg,other] of [[desktopPath,desktop,web],[dsh,web,desktop]]){
    const dir=join(base,boot)
    // Desktop and Web now use the same RC2 evaluator. Compare the unadapted
    // desktop tarball against its original target, never build in that tree.
    const target=base===desktopPath?resolve(import.meta.dirname,'../../../../zhixun-desktop',boot):dir
    const {version}=JSON.parse(await readFile(join(target,'package.json'),'utf8'))
    const outfile=join(temp,'compat-'+version+'.mjs')
    // Compile the host's own compatibility evaluator, using the cached semver dependency.
    await requireKw('esbuild').build({entryPoints:[join(dir,'src/plugin-compatibility.ts')],
      outfile,bundle:true,format:'esm',platform:'node',target:'node24',
      nodePaths:[join(desktopPath,boot,'node_modules')]})
    const {evaluatePluginCompatibility}=await import(pathToFileURL(outfile).href)
    if(base===desktopPath){
      const rc2=JSON.parse(await readFile(join(dir,'package.json'),'utf8')).version
      const verdict=evaluatePluginCompatibility(desktop,{},rc2)
      console.log('Desktop',rc2,'unadapted package:',verdict?'incompatible, requires candidate review':'compatible')
    }
    assert.equal(evaluatePluginCompatibility(pkg,{},version),undefined,version+' 拒绝目标包')
    assert.ok(evaluatePluginCompatibility(other,{},version),version+' 未拒绝错误平台的包')
    console.log('PASS archive manifest comparison and wrong package rejection',version)
  }
}
