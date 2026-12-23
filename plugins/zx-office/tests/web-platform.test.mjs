import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as host from '../src/web/host.mjs'
import * as runtime from '../src/web-runtime.ts'
import {resolveOfficeMode} from '../src/runtime-mode.ts'
import {mkdtemp,rm,writeFile,link} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {documentBytes} from '../src/web/working-file.ts'

const pkg={name:'zx-office',version:'1.0.0'}
const manifest={plugin:pkg,target:'windows-x64',platform:'win32',arch:'x64',protocol:{version:1}}
test('DSH checks OS, arch, protocol and plugin before starting a private bundle',()=>{
  assert.equal(host.validateBundle(manifest,pkg,'win32','x64'),'windows-x64')
  assert.equal(host.validateBundle({...manifest,target:'linux-x64',platform:'linux'},pkg,'linux','x64'),'linux-x64')
  for(const bad of [{platform:'linux'},{target:'linux-x64'},{arch:'arm64'},{protocol:{version:2}},{plugin:{...pkg,version:'0.1'}}])
    assert.throws(()=>host.validateBundle({...manifest,...bad},pkg,'win32','x64'))
  assert.throws(()=>host.validateBundle(manifest,pkg,'darwin','x64'))
  assert.throws(()=>host.validateBundle(manifest,pkg,'win32','arm64'))
})
test('legacy Linux bundle and external mode work, conflicting settings fail closed',()=>{
  assert.equal(host.bundleDirectory({},'win32'),undefined)
  assert.equal(host.bundleDirectory({ZX_OFFICE_LINUX_BUNDLE:'/srv/office'},'linux'),'/srv/office')
  assert.equal(host.bundleDirectory({ZX_OFFICE_BUNDLE:'C:\\office'},'win32'),'C:\\office')
  assert.throws(()=>host.bundleDirectory({ZX_OFFICE_LINUX_BUNDLE:'/srv/office'},'win32'))
  assert.throws(()=>host.bundleDirectory({ZX_OFFICE_BUNDLE:'relative'},'win32'))
  assert.throws(()=>host.bundleDirectory({ZX_OFFICE_BUNDLE:'/other',ZX_OFFICE_LINUX_BUNDLE:'/one'},'linux'))
})
test('Windows Web is explicit, desktop default remains intact',()=>{
  assert.equal(resolveOfficeMode({},'win32'),'windows-desktop')
  assert.equal(resolveOfficeMode({ZX_OFFICE_MODE:'windows-web',ZX_OFFICE_BUNDLE:'C:\\office'},'win32'),'windows-web')
  assert.throws(()=>resolveOfficeMode({ZX_OFFICE_MODE:'windows-web'},'linux'))
  assert.throws(()=>resolveOfficeMode({ZX_OFFICE_MODE:'windows-web'},'win32'))
})
test('Windows engine only inherits runtime variables and requires a PE32+ AMD64 image',()=>{
  const env=runtime.linuxEngineEnvironment({Path:'bin',SystemRoot:'C:\\Windows',APPDATA:'profile',ZX_OFFICE_KEY:'secret',NODE_OPTIONS:'x',DISPLAY:':0'},'win32')
  assert.deepEqual(env,{Path:'bin',SystemRoot:'C:\\Windows',APPDATA:'profile'})
  const h=Buffer.alloc(512)
  h.write('MZ');h.writeUInt32LE(128,60);h.write('PE\0\0',128);h.writeUInt16LE(0x8664,132);h.writeUInt16LE(0x20b,152)
  assert.equal(runtime.windowsArchitecture(h),'x64')
  for(const offset of [0,60,128,132,152]){
    const bad=Buffer.from(h);bad[offset]^=1
    assert.throws(()=>runtime.windowsArchitecture(bad))
  }
  assert.throws(()=>runtime.windowsArchitecture(Buffer.alloc(8)))
})
test('private working files refuse a second hard link',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'zx-working-'))
  try{
    const file=join(temp,'private')
    await writeFile(file,'example')
    assert.equal(String(await documentBytes(file)),'example')
    await link(file,join(temp,'alias'))
    await assert.rejects(documentBytes(file))
  }finally{await rm(temp,{recursive:true,force:true})}
})
