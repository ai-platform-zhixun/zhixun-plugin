import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {version} from './version.mjs'
import {beginRuntimeAcceptance} from './runtime-retention.mjs'

const cwd=resolve(import.meta.dirname,'..')
const paired=process.argv.includes('--paired')
const archives=paired?join(cwd,'release/paired',version):join(cwd,'release')
const live=process.argv.includes('--live-write')
if(live&&(process.platform!=='win32'||!process.env.MIMO_API_KEY))
  throw Error('双端真实写入专项需要 Windows 验收机和已授权的 MiMo 开发凭据。')
const record=join(archives,'zx-office-'+version+'-comparison.json')
const baseline=await readFile(record,'utf8')
const finish=paired?undefined:await beginRuntimeAcceptance(cwd,version)
const env={...process.env,ZX_OFFICE_TEST_ARCHIVES:archives,npm_config_offline:'true'}
delete env.MIMO_API_KEY
delete env.ZX_OFFICE_MATERIAL_TEST
if(!live&&process.argv.includes('--office'))env.ZX_OFFICE_MATERIAL_TEST='1'
delete env.ZX_KIND
delete env.ZX_KERNEL_DIR
function run(...args){
  const childEnv=args.includes('--live-write')?{...env,MIMO_API_KEY:process.env.MIMO_API_KEY}:env
  execFileSync(process.execPath,args,{cwd,env:childEnv,stdio:'inherit',windowsHide:true})
}
run('scripts/verify-packages.mjs','--check',...(paired?['--paired']:[]))
run('scripts/portable-test.mjs','--packaged')
const logs=join(cwd,'.evidence/office-dual-runtime')
if(!live){
  await mkdir(logs,{recursive:true})
  env.ZX_OFFICE_SKILL_PAIR=randomUUID()
}
run('scripts/native-test.mjs',live?'--live-write':'--host-skills')
run('scripts/verify-web.mjs','--compare-home',...(live?['--live-write']:[]),...(process.argv.includes('--office')?['--office']:[]))
if(!live){
  run('scripts/home-test.mjs','--tasks','--draft','--reply-options')
  run('scripts/verify-web.mjs','--deliveries')
  run('scripts/verify-web.mjs','--save-as')
  run('scripts/verify-web.mjs','--recoveries')
}
if(!live)for(const kind of ['docs','sheets','slides']){
  const catalog=async host=>JSON.parse(await readFile(join(logs,'skills-'+host+'-'+kind+'.json'),'utf8'))
  const desktop=await catalog('desktop')
  assert.equal(desktop.pair,env.ZX_OFFICE_SKILL_PAIR)
  assert.deepEqual(await catalog('web'),desktop,'技能名称、顺序、说明、绑定或状态不同 '+kind)
  console.log('PASS identical paired skill catalog and bindings',kind,desktop.count)
}
run('scripts/verify-packages.mjs','--check',...(paired?['--paired']:[]))
assert.equal(await readFile(record,'utf8'),baseline,'验收期间双包已被替换')
await finish?.()
console.log('PASS zx-office',version,'双包与单用户 Web 文件回归')
