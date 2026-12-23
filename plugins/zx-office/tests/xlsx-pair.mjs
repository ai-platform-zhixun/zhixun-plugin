// Exercise the two archived executables against exactly the same source bytes.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {join,relative,resolve} from 'node:path'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {version} from '../scripts/version.mjs'
import {fileHash,xlsxBinary,verifyPair,sourceHash,xlsxCrate} from '../scripts/xlsx-build.mjs'

const root=resolve(import.meta.dirname,'..')
const release=join(root,'release')
const XLSX=createRequire(resolve(root,'../../../zhixun-web/zhixun/package.json'))('xlsx')
const profile=await mkdtemp(join(release,'xlsx-check-'))
const local=name=>'./'+relative(root,join(profile,name)).replaceAll('\\','/')
const readArchive=(archive,file)=>execFileSync('tar',['-xOf',join(release,archive),file],{
  windowsHide:true,maxBuffer:32*1024*1024
})
async function check(linux){
  const cmd=linux?'wsl.exe':join(profile,'sidecar.exe')
  const args=linux?['-d',process.env.ZX_WSL_DISTRO||'Ubuntu','--exec',local('sidecar')]:[]
  const child=spawn(cmd,args,{cwd:root,windowsHide:true,stdio:['pipe','pipe','inherit'],timeout:45000})
  const done=once(child,'close')
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  let serial=0
  async function request(command,data){
    const requestId=String(++serial)
    child.stdin.write(JSON.stringify({version:1,requestId,command,...data})+'\n')
    const row=await lines.next()
    assert.equal(row.done,false,command+' missing reply')
    const answer=JSON.parse(row.value)
    assert.equal(answer.requestId,requestId)
    assert.ok(answer.ok,answer.error?.message)
    return answer.result
  }
  try{
    const path=local('probe.xlsx'),sheet='核对'
    const range={startRow:0,endRow:0,startColumn:0,endColumn:4}
    const opened=await request('open',{path,locale:'zh'})
    const sessionId=opened.sessionId,sheetId=opened.sheets[0].id
    const original=await request('read_range',{sessionId,sheetId,range})
    assert.ok(JSON.stringify(original).includes('00123'))
    const formulas=await request('read_formula_cells',{sessionId,sheetId})
    assert.ok(JSON.stringify(formulas).includes('B1*3'))
    const read=async edits=>(await request('recalc_cells',{path,edits,reads:[{sheet,range}]})).cells
    const initial=await read([])
    const edited=await read([{sheet,row:0,column:1,input:'9'}])
    for(const [cells,total] of [[initial,15],[edited,27]]){
      const at=col=>cells.find(item=>item.column===col)
      assert.equal(at(2).number,total)
      assert.equal(at(3).boolean,total>20)
      assert.equal(at(4).isError,true)
    }
    await request('close',{sessionId})
    return {initial,edited}
  }finally{
    child.stdin.end()
    const [code]=await done
    assert.equal(code,0)
  }
}
try{
  const windows='zx-office-'+version+'.tgz',linux='zx-office-engine-'+version+'-linux-x64.tar.gz'
  const report=JSON.parse(await readFile(join(release,'zx-office-'+version+'-comparison.json'),'utf8'))
  for(const name of [windows,linux])assert.equal(fileHash(join(release,name)),report.artifacts[name])
  await writeFile(join(profile,'sidecar.exe'),readArchive(windows,'package/dist/engine/'+xlsxBinary+'.exe'))
  await writeFile(join(profile,'sidecar'),readArchive(linux,'engine/'+xlsxBinary),{mode:0o755})
  verifyPair(report.xlsxPair,fileHash(join(profile,'sidecar.exe')),fileHash(join(profile,'sidecar')),sourceHash(xlsxCrate))
  const book=XLSX.utils.book_new()
  const sheet=XLSX.utils.aoa_to_sheet([['00123',5,{t:'n',f:'B1*3',v:999},{t:'b',f:'C1>20',v:true},{t:'n',f:'1/0',v:0}]])
  XLSX.utils.book_append_sheet(book,sheet,'核对')
  const source=join(profile,'probe.xlsx')
  XLSX.writeFile(book,source)
  const before=fileHash(source)
  const desktop=await check(false)
  assert.equal(fileHash(source),before)
  assert.deepEqual(await check(true),desktop)
  assert.equal(fileHash(source),before)
  console.log('PASS archived Windows and Linux XLSX, leading zero, stale cache, formula 15 to 27, boolean, error, source unchanged')
}finally{await rm(profile,{recursive:true,force:true,maxRetries:4})}
