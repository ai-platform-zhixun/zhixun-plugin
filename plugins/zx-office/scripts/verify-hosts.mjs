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
    const {version}=JSON.parse(await readFile(join(dir,'package.json'),'utf8'))
    const outfile=join(temp,'compat-'+version+'.mjs')
    // Compile the host's own compatibility evaluator, using the cached semver dependency.
    await requireKw('esbuild').build({entryPoints:[join(dir,'src/plugin-compatibility.ts')],
      outfile,bundle:true,format:'esm',platform:'node',target:'node24',
      nodePaths:[join(desktopPath,boot,'node_modules')]})
    const {evaluatePluginCompatibility}=await import(pathToFileURL(outfile).href)
    assert.equal(evaluatePluginCompatibility(pkg,{},version),undefined,version+' 拒绝目标包')
    assert.ok(evaluatePluginCompatibility(other,{},version),version+' 未拒绝错误平台的包')
    console.log('PASS DSH compatibility and wrong package rejection',version)
  }
}
