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
    const host=base===desktopPath?'desktop':'web'
    const {version}=JSON.parse(await readFile(join(dir,'package.json'),'utf8'))
    const outfile=join(temp,'compat-'+host+'-'+version+'.mjs')
    // Compile the host's own compatibility evaluator, using the cached semver dependency.
    await requireKw('esbuild').build({entryPoints:[join(dir,'src/plugin-compatibility.ts')],
      outfile,bundle:true,format:'esm',platform:'node',target:'node24',
      nodePaths:[join(desktopPath,boot,'node_modules')]})
    const {evaluatePluginCompatibility}=await import(pathToFileURL(outfile).href)
    // RC2 is shared. A version check alone cannot identify a desktop package.
    const folder=host==='desktop'?'dist':'lib'
    const compatible=manifest=>manifest.zhixunHost===host&&
      manifest.exports?.['.']==='./'+folder+'/index.js'&&
      manifest.exports?.['./client']==='./'+folder+'/client.js'&&
      evaluatePluginCompatibility(manifest,{},version)===undefined
    assert.ok(compatible(pkg),host+' 拒绝目标包')
    assert.ok(!compatible(other),host+' 未拒绝错误平台的包')
    assert.ok(!compatible({...other,zhixunHost:host}),host+' 入口不匹配')
    console.log('PASS archive host, entry and version',host,version)
  }
}
