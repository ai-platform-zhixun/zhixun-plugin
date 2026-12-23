import {mkdtemp,readFile,rm,access} from 'node:fs/promises'
import {constants} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {version} from '../scripts/version.mjs'

const root=resolve(import.meta.dirname,'..')
const dir=await mkdtemp(join(tmpdir(),'zx-deploy-'))
try{
  const windows=process.platform==='win32'
  const target=windows?'windows-x64':'linux-x64'
  const destination=join(dir,version+'-'+target)
  const output=execFileSync(process.execPath,[join(root,'deploy/install-web.mjs'),join(root,'release','zx-office-'+version+'-comparison.json'),dir],
    {windowsHide:true,encoding:'utf8'})
  assert.ok(output.includes('ZX_OFFICE_BUNDLE='+destination))
  const manifest=JSON.parse(await readFile(join(destination,'build-manifest.json'),'utf8'))
  assert.equal(manifest.target,target)
  await access(join(destination,manifest.artifacts[0].path),constants.X_OK)
  await access(join(destination,'electron',windows?'electron.exe':'electron'),constants.X_OK)
  console.log('PASS actual offline installation',target)
}finally{await rm(dir,{recursive:true,force:true,maxRetries:5})}
