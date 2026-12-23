import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {requireKw} from '../scripts/dev-paths.mjs'
import {beginRuntimeAcceptance} from '../scripts/runtime-retention.mjs'

const tar=requireKw('tar')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
async function put(path,content){
  await mkdir(dirname(path),{recursive:true})
  await writeFile(path,content)
}
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'zx-retain-'))
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}))
  const runtime=join(root,'runtime'), release=join(root,'release')
  await put(join(root,'package.json'),JSON.stringify({name:'zx-office',version:'0.30.11'}))
  await mkdir(release)
  const versions={}
  for(const v of ['0.30.9','0.30.10','0.30.11']){
    const win=join(runtime,'native-brand-'+v), stage=join(runtime,'linux-x64',v), linux=join(stage,'engine')
    const manifest=JSON.stringify({plugin:{name:'zx-office',version:v},target:'linux-x64',sharedRuntime:'runtime/native-brand-'+v})
    await put(join(stage,'build-manifest.json'),manifest)
    await put(join(win,'shell/app.js'),'windows '+v)
    await put(join(win,'shared.js'),'shared')
    await put(join(linux,'shell/app.js'),'linux '+v)
    await put(join(linux,'shared.js'),'shared')
    const packed=join(root,'inputs',v)
    await put(join(packed,'package/dist/engine/shell/app.js'),'windows '+v)
    const artifacts={}
    for(const [file,cwd,files] of [
      ['zx-office-'+v+'.tgz',packed,['package']],
      ['zx-office-'+v+'-web.tgz',packed,['package']],
      ['zx-office-engine-'+v+'-linux-x64.tar.gz',stage,['engine','build-manifest.json']],
    ]){
      const archive=join(release,file)
      await tar.c({file:archive,cwd,gzip:true},files)
      artifacts[file]=sha(await readFile(archive))
    }
    const report=join(release,'zx-office-'+v+'-comparison.json')
    await put(report,JSON.stringify({version:v,artifacts}))
    versions[v]={win,linux,stage,report,archive:join(release,'zx-office-'+v+'.tgz')}
  }
  const old=versions['0.30.9'],previous=versions['0.30.10'],current=versions['0.30.11']
  const start=(options={})=>beginRuntimeAcceptance(root,'0.30.11',{idle:async()=>true, ...options})
  return {root,start,old,previous,current}
}

test('removes only a proven old pair after success and keeps manifests, archives and rollback',async t=>{
  const {root,start,old,previous,current}=await fixture(t)
  const vendor=join(root,'runtime/sheets-vendor/keep')
  await put(vendor,'offline')
  const finish=await start()
  assert.ok(existsSync(old.win))
  await finish()
  for(const path of [old.win,old.linux])assert.equal(existsSync(path),false)
  for(const path of [old.report,old.archive,join(old.stage,'build-manifest.json'),vendor,
    previous.win,previous.linux,current.win,current.linux])assert.ok(existsSync(path),path)
  await (await start())()
  assert.ok(existsSync(previous.linux))
})

test('a package-only version cannot evict the prior accepted rollback',async t=>{
  const {root,old,start}=await fixture(t)
  await put(join(root,'package.json'),JSON.stringify({name:'zx-office',version:'0.30.9'}))
  await (await beginRuntimeAcceptance(root,'0.30.9'))()
  await put(join(root,'package.json'),JSON.stringify({name:'zx-office',version:'0.30.11'}))
  await (await start())()
  assert.ok(existsSync(old.win)&&existsSync(old.linux))
})

test('real Windows ownership check allows idle copies', {skip:process.platform!=='win32'},async t=>{
  const {root,old}=await fixture(t)
  await (await beginRuntimeAcceptance(root,'0.30.11'))()
  assert.equal(existsSync(old.win),false)
})

for(const mode of ['failure','busy','pin','extra','changed','archive','rollback','current','reference','junction','replaced','repin','race']){
  test('preserves both sides on '+mode,async t=>{
    const {root,start,old,previous,current}=await fixture(t)
    const finish=await start({idle:async()=>{
      if(mode==='repin')await put(join(old.stage,'.keep'),'')
      if(mode==='race')await put(join(old.linux,'shared.js'),'changed during scan')
      return mode!=='busy'
    }})
    if(mode==='pin')await put(join(old.stage,'.keep'),'')
    if(mode==='extra')await put(join(old.linux,'local-data/user.txt'),'user')
    if(mode==='changed')await put(join(old.win,'shell/app.js'),'modified')
    if(mode==='archive')await put(old.archive,'corrupt')
    if(mode==='rollback')await rm(previous.archive)
    if(mode==='current')await put(current.archive,'replaced')
    if(mode==='reference')await put(join(root,'docs/repeat.md'),'runtime\\native-brand-0.30.9\\shell')
    if(mode==='junction')await symlink(current.win,join(old.win,'nested'),'junction')
    if(mode==='replaced')await put(current.report,'{}')
    await finish(mode==='failure'?1:0)
    for(const path of [old.win,old.linux,current.win,current.linux])assert.ok(existsSync(path),path)
  })
}
