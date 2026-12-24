import {verifyBundle} from '../tests/web-bundles.mjs'
import {mkdir} from 'node:fs/promises'
import {verifyPair,sourceHash,xlsxCrate,xlsxBinary} from './xlsx-build.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
import {mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {packInputs} from './pack-inputs.mjs'
import {version} from './version.mjs'
import {verifyOfficeMark} from './office-brand.mjs'

const checking=process.argv.includes('--check')
const root=resolve(import.meta.dirname,'..')
const archived=checking&&process.argv.includes('--paired')
const release=checking&&process.env.ZX_OFFICE_TEST_ARCHIVES||resolve(import.meta.dirname,'../release')
const path=join(release,'zx-office-'+version+'-comparison.json')
if(archived)assert.equal(resolve(release),join(root,'release','paired',version))
const previous=checking?JSON.parse(await readFile(path,'utf8')):undefined
const inputs=checking?previous.inputSha256:process.argv[2]
if(!archived){
  assert.match(inputs??'',/^[a-f0-9]{64}$/,'缺少构建输入摘要，请运行 npm.cmd run pack:all')
  packInputs(root,inputs)
}
const temp=await mkdtemp(join(release,'compare-'))
const desktop='zx-office-'+version+'.tgz',web='zx-office-'+version+'-web.tgz',linux='zx-office-engine-'+version+'-linux-x64.tar.gz'
const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
const json=async file=>JSON.parse(await readFile(join(temp,file),'utf8'))
try{
  const report={version,artifacts:{},renderers:{}}
  for(const file of [desktop,web,linux]){
    const archive=join(release,file)
    report.artifacts[file]=await hash(archive)
    execFileSync('tar',['-xzf',archive,'-C',temp],{windowsHide:true})
    if(file===linux)continue
    const pkg=await json('package/package.json')
    assert.equal(pkg.version,version)
    assert.equal(pkg.name,'zx-office')
    const client=await readFile(join(temp,'package',pkg.exports['./client']),'utf8')
    if(!archived)verifyOfficeMark(client)
    for(const marker of ['zx-office','zx-start','zx-status','zx-office:request','zx-office:recover'])assert.ok(client.includes(marker),marker)
    const flag='const ZX_OFFICE_WEB='+(file===web)+';'
    assert.ok(client.split('\n',1)[0].endsWith(flag),'宿主标识错误')
    const digest=createHash('sha256').update(client.replace(flag,'')).digest('hex')
    if(file===desktop)report.clientSha256=digest
    else{
      assert.equal(digest,report.clientSha256,'两个插件的主面板代码不一致')
      console.log('PASS shared client',digest)
    }
    if(file===desktop){
      assert.equal(pkg.exports['.'],'./dist/index.js')
      await rename(join(temp,'package'),join(temp,'desktop'))
    }else{
      assert.equal(pkg.engines.dsh,'0.3.0-rc.2')
      assert.deepEqual((await readdir(join(temp,'package'),{recursive:true})).map(path=>path.replaceAll('\\','/')).sort(),['cordis.patch.yml','lib','lib/client.js','lib/index.js','package.json'])
    }
  }
  if(checking){
    const {verifyHosts}=await import('./verify-hosts.mjs')
    await verifyHosts(temp,await json('desktop/package.json'),await json('package/package.json'))
  }
  const windows='zx-office-engine-'+version+'-windows-x64.tar.gz'
  const server=join(temp,'windows')
  await mkdir(server)
  report.artifacts[windows]=await hash(join(release,windows))
  execFileSync('tar',['-xzf',join(release,windows),'-C',server],{windowsHide:true})
  verifyBundle(server,'win32',report)
  verifyBundle(temp,'linux',report)
  for(const file of ['server.cjs','launch.mjs','blank.docx','blank.xlsx','blank.pptx','engine/baseline.txt'])
    assert.equal(await hash(join(server,file)),await hash(join(temp,file)),file)
  assert.equal(await hash(join(server,'engine',xlsxBinary+'.exe')),await hash(join(temp,'desktop/dist/engine',xlsxBinary+'.exe')))
  const rules=await readdir(join(temp,'skills'),{recursive:true,withFileTypes:true})
  const files=rules.filter(file=>file.isFile())
  assert.equal(files.length,5)
  for(const file of files){
    const path=join(file.parentPath,file.name)
    assert.equal(await hash(path),await hash(join(temp,'desktop/dist',path.slice(temp.length+1))))
  }
  console.log('PASS bundled skills',files.length)
  const engine=join(temp,'engine'),win=join(temp,'desktop/dist/engine')
  const manifest=await json('build-manifest.json')
  assert.equal(manifest.plugin.version,version)
  assert.equal(await hash(join(temp,manifest.artifacts[0].path)),manifest.artifacts[0].sha256)
  assert.equal((await readFile(join(win,'baseline.txt'),'utf8')).trim(),manifest.engine.revision)
  const source=archived?previous.xlsxPair?.source:sourceHash(xlsxCrate)
  report.xlsxPair=verifyPair(manifest.xlsxPair,await hash(join(win,xlsxBinary+'.exe')),await hash(join(engine,xlsxBinary)),source)
  console.log('PASS same XLSX source and both packaged binaries',source)
  const entries=await readdir(engine,{recursive:true})
  assert.ok(!entries.some(file=>/\.exe$/i.test(file)))
  for(const area of ['docs/out/renderer','sheets/out/renderer','slides/out/renderer','shell/web-preloads']){
    const inspect=async base=>{
      const folder=join(base,area)
      const files=(await readdir(folder,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()&&!f.name.endsWith('.map')).map(f=>join(f.parentPath,f.name).slice(folder.length+1)).sort()
      assert.ok(files.length)
      const digest=createHash('sha256')
      for(const file of files)digest.update(file).update(await hash(join(folder,file)))
      return {count:files.length,sha256:digest.digest('hex')}
    }
    const result=await inspect(win)
    assert.deepEqual(await inspect(engine),result,area)
    assert.deepEqual(await inspect(join(server,'engine')),result,'Windows Web '+area)
    report.renderers[area]=result
    console.log('PASS',area,result.count)
  }
  if(inputs!==undefined)report.inputSha256=inputs
  for(const [file,digest] of Object.entries(report.artifacts)){
    assert.equal(await hash(join(release,file)),digest,'核对期间归档发生变化 '+file)
  }
  if(!archived)packInputs(root,inputs)
  if(checking)assert.deepEqual(report,previous,'双包已变化，请重新运行 pack:all')
  else await writeFile(path,JSON.stringify(report,null,2)+'\n')
}finally{await rm(temp,{recursive:true,force:true,maxRetries:4})}
