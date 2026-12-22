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
 const web=readFileSync(join(office,'src/web/client.tsx'),'utf8')
 for(const symbol of ['Home','FilePanel','OfficeView'])assert.ok(web.includes('import {'+symbol),symbol)
 for(const file of readdirSync(join(office,'src'),{recursive:true}).filter(f=>/\.tsx?$/.test(f))){
  assert.doesNotMatch(readFileSync(join(office,'src',file),'utf8'),/from ['"](?:\.\.\/){3,}(?:apps|packages|zhixun-desktop|zhixun-web)\//,file)
 }
})
test('a local desktop compatibility entry must resolve to the common source',()=>{
 const legacy=resolve(import.meta.dirname,'../../zhixun-desktop/plugin-project/zx-office')
 if(existsSync(legacy))assert.equal(realpathSync(legacy),realpathSync(office))
})
