// Verify the actual distribution, including the files needed on a clean server.
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {version} from '../scripts/version.mjs'
import {validateBundle} from '../src/web/host.mjs'
import {xlsxBinary} from '../scripts/xlsx-build.mjs'

export function verifyBundle(root,platform,report){
  const target=platform==='win32'?'windows-x64':'linux-x64'
  const suffix=platform==='win32'?'.exe':''
  const file=name=>readFileSync(join(root,name))
  const manifest=JSON.parse(file('build-manifest.json'))
  const web='zx-office-'+version+'-web.tgz'
  assert.equal(validateBundle(manifest,{name:'zx-office',version},platform,'x64'),target)
  assert.equal(createHash('sha256').update(file(web)).digest('hex'),report.artifacts[web])
  for(const name of ['server.cjs','launch.mjs','electron/LICENSE','electron/version','electron/electron'+suffix,'engine/'+xlsxBinary+suffix]){
    assert.ok(existsSync(join(root,name)),'missing '+target+' '+name)
  }
  assert.ok(!existsSync(join(root,'engine',xlsxBinary+(suffix?'':'.exe'))))
  console.log('PASS offline deployment',target)
}
