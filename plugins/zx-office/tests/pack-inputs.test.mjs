import {spawnSync} from 'node:child_process'
import {version} from '../scripts/version.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,renameSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packInputs} from '../scripts/pack-inputs.mjs'

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'zx-office-inputs-'))
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
  for(const name of ['engine/apps','third-party','src/web','src/templates','scripts','release','dist'])mkdirSync(join(root,name),{recursive:true})
  const write=(name,value)=>writeFileSync(join(root,name),value)
  for(const name of ['src/web/service.ts','scripts/engine.mjs','package.json','cordis.patch.yml','README.md'])write(name,'A')
  return {root,write}
}

test('pack rejects server-only edits even when the shared panel is unchanged',t=>{
  const {root,write}=fixture(t)
  const before=packInputs(root)
  assert.match(before,/^[a-f0-9]{64}$/)
  write('dist/client.js','built')
  write('release/file.tgz','packed')
  assert.equal(packInputs(root,before),before)
  write('src/web/service.ts','B')
  assert.throws(()=>packInputs(root,before),/构建输入已变化/)
})

test('pack includes local assets, input paths and build scripts',t=>{
  const {root,write}=fixture(t)
  const first=packInputs(root)
  write('src/templates/local.docx',Buffer.from([0,255]))
  const second=packInputs(root)
  assert.notEqual(first,second)
  renameSync(join(root,'src/templates/local.docx'),join(root,'src/templates/master.docx'))
  assert.throws(()=>packInputs(root,second),/构建输入已变化/)
  const third=packInputs(root)
  write('scripts/engine.mjs','B')
  assert.throws(()=>packInputs(root,third),/构建输入已变化/)
})

test('pack does not follow input links into unrelated directories',t=>{
  const {root}=fixture(t)
  symlinkSync(join(root,'dist'),join(root,'src/linked'),'junction')
  assert.throws(()=>packInputs(root),/链接/)
})

test('normal verification rejects stale inputs before extracting archives',t=>{
  const {root,write}=fixture(t)
  write('zx-office-'+version+'-comparison.json',JSON.stringify({version,inputSha256:'0'.repeat(64)}))
  const result=spawnSync(process.execPath,[join(import.meta.dirname,'../scripts/verify-packages.mjs'),'--check'],{
    env:{...process.env,ZX_OFFICE_TEST_ARCHIVES:root},encoding:'utf8',windowsHide:true
  })
  assert.equal(result.status,1)
  assert.match(result.stderr,/构建输入已变化/)
})

test('changes in engine sources, dependency lock or third party invalidate the pair',t=>{
  const {root,write}=fixture(t)
  for(const name of ['engine/apps/main.ts','engine/package-lock.json','third-party/NOTICE']){
    const before=packInputs(root)
    write(name,'changed')
    assert.throws(()=>packInputs(root,before),/构建输入已变化/)
  }
})
