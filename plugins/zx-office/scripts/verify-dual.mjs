import {execFileSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {version} from './version.mjs'

const cwd=resolve(import.meta.dirname,'..')
const archives=process.argv.includes('--paired')?join(cwd,'release/paired',version):join(cwd,'release')
const record=join(archives,'zx-office-'+version+'-comparison.json')
const baseline=await readFile(record,'utf8')
const env={...process.env,ZX_OFFICE_TEST_ARCHIVES:archives,npm_config_offline:'true'}
delete env.ZX_KIND
delete env.ZX_KERNEL_DIR
function run(...args){
  execFileSync(process.execPath,args,{cwd,env,stdio:'inherit',windowsHide:true})
}
run('scripts/verify-packages.mjs','--check')
run('scripts/portable-test.mjs','--packaged')
run('scripts/verify-web.mjs','--compare-home',...(process.argv.includes('--office')?['--office']:[]))
run('scripts/verify-packages.mjs','--check')
assert.equal(await readFile(record,'utf8'),baseline,'验收期间双包已被替换')
console.log('PASS zx-office',version,'双包与单用户 Web 文件回归')
