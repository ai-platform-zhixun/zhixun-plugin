import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,realpathSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
const office=resolve(import.meta.dirname,'../plugins/zx-office')
test('one source tree provides both packages',()=>{
 const manifest=JSON.parse(readFileSync(join(office,'package.json')))
 assert.equal(manifest.name,'zx-office')
 assert.ok(manifest.scripts['pack:desktop'])
 assert.ok(manifest.scripts['pack:web'])
 assert.ok(manifest.scripts['pack:all'])
 for(const script of ['build.mjs','pack-web.mjs']){
  const source=readFileSync(join(office,'scripts',script),'utf8')
  assert.ok(source.includes("from './build-client.mjs'")&&source.includes('await buildClient('),script)
 }
 assert.equal(existsSync(join(office,'src/web/client.tsx')),false)
 assert.ok(readFileSync(join(office,'scripts/build-client.mjs'),'utf8').includes("entryPoints:['src/client.tsx']"))
 for(const file of readdirSync(join(office,'src'),{recursive:true}).filter(f=>/\.tsx?$/.test(f))){
  assert.doesNotMatch(readFileSync(join(office,'src',file),'utf8'),/from ['"](?:\.\.\/){3,}(?:apps|packages|zhixun-desktop|zhixun-web)\//,file)
 }
})
test('a local desktop compatibility entry must resolve to the common source',()=>{
 const legacy=resolve(import.meta.dirname,'../../zhixun-desktop/plugin-project/zx-office')
 if(existsSync(legacy))assert.equal(realpathSync(legacy),realpathSync(office))
})

test('verification checks both actual packages and cannot silently pass a partial Web run',()=>{
 const manifest=JSON.parse(readFileSync(join(office,'package.json')))
 assert.equal(manifest.scripts['verify:dual'],'node scripts/verify-dual.mjs')
 const check=readFileSync(join(office,'scripts/verify-dual.mjs'),'utf8')
 for(const item of ['verify-packages.mjs','--check','portable-test.mjs','--packaged','verify-web.mjs','ZX_KIND'])assert.ok(check.includes(item),item)
})

test('host verification loads the installed Web client through package exports',()=>{
 const run=readFileSync(join(office,'scripts/verify-web.mjs'),'utf8')
 assert.ok(run.includes("resolve('zx-office/client')"))
 assert.ok(run.includes("'--offline'")&&run.includes("'--ignore-scripts'"))
 assert.ok(readFileSync(join(office,'scripts/verify-packages.mjs'),'utf8').includes('verifyHosts('))
})
