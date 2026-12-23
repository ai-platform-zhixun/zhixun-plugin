import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp,rm,writeFile,readFile,mkdir,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'

const deploy=join(import.meta.dirname,'../deploy/install-web.mjs')
const digest=data=>createHash('sha256').update(data).digest('hex')
test('selects the native archive offline, verifies before install and never overwrites a version',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'zx-install-'))
  try{
    const out=join(dir,'install')
    const report=join(dir,'comparison.json')
    const target=(process.platform==='win32'?'windows':'linux')+'-x64'
    const archive='zx-office-engine-1.2.3-'+target+'.tar.gz'
    const web='zx-office-1.2.3-web.tgz'
    const filename=join(dir,archive)
    const run=()=>execFileSync(process.execPath,[deploy,report,out],{encoding:'utf8',windowsHide:true,stdio:'pipe'})
    const native=process.platform==='win32'?'.exe':''
    await mkdir(join(dir,'electron'))
    await mkdir(join(dir,'engine/sheets/native/xlsx-engine/target/release'),{recursive:true})
    const binary='engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar'+native
    for(const f of [web,binary,'electron/electron'+native,'server.cjs','launch.mjs'])await writeFile(join(dir,f),'sample')
    await writeFile(join(dir,'build-manifest.json'),JSON.stringify({target,platform:process.platform,arch:'x64',protocol:{version:1},plugin:{name:'zx-office',version:'1.2.3'},artifacts:[{path:binary,sha256:digest('sample')}]}))
    execFileSync('tar',['-czf',filename,'-C',dir,web,'server.cjs','launch.mjs','build-manifest.json','engine','electron'],{windowsHide:true})
    const artifacts={[archive]:digest(await readFile(filename)),[web]:digest('sample')}
    await writeFile(report,JSON.stringify({version:'1.2.3',artifacts}))
    assert.match(run(),/ZX_OFFICE_BUNDLE/)
    assert.throws(run,/已存在/)
    await writeFile(filename,'corrupt')
    assert.throws(run,/摘要/)
    assert.equal((await readdir(out)).length,1)
  }finally{await rm(dir,{recursive:true,force:true})}
})
