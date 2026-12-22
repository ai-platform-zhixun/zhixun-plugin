import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {packInputs} from './pack-inputs.mjs'
import {version} from './version.mjs'

if(process.platform!=='win32'||!process.env.npm_execpath)throw Error('请在已配置 WSL 的 Windows 构建机执行 npm.cmd run pack:all')
const cwd=resolve(import.meta.dirname,'..')
const initial=packInputs(cwd)
console.log('Plugin input SHA-256',initial)
function run(cmd,args){
  execFileSync(cmd,args,{cwd,windowsHide:true,stdio:'inherit',env:{...process.env,npm_config_offline:'true'}})
  packInputs(cwd,initial)
}
const task=name=>run(process.execPath,[process.env.npm_execpath,'run',name])
task('engine')
task('native:sheets')
run('wsl.exe',['-d',process.env.ZX_WSL_DISTRO||'Ubuntu','--exec','bash','-ec',
  'export PATH="$HOME/.local/bin:$PATH"; node scripts/build-linux.mjs --target linux-x64'])
task('pack:desktop')
task('pack:web')
run(process.execPath,['scripts/verify-packages.mjs',initial])
console.log('zx-office '+version+' 两个宿主包和 Linux 配套引擎已通过归档核对')
