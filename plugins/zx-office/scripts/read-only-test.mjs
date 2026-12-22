import {requireKw} from './dev-paths.mjs'
import {apply} from '../dist/index.js'
import {chooseFile} from '../src/catalog.ts'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const JSZip=requireKw('jszip')
const dir=await mkdtemp(join(tmpdir(),'zx-preview-'))
const profile=join(dir,'zx-office','word-preview')
const home=process.env.DSH_HOME
process.env.DSH_HOME=dir
let dispose,route
try{
  apply({
    on(){},effect(run){dispose=run()},
    get(name){
      assert.equal(name,'connection')
      return {fetch:{register(options){route=options.fetch;return ()=>{}}}}
    }
  })
  async function call(op,file){
    const r=await route(new Request('http://127.0.0.1/api/zx-office',{
      method:'POST',headers:{'Content-Type':'application/json',cookie:'isolated=1'},
      body:JSON.stringify({op,file,origin:'dsh-app://app'})
    }))
    return {status:r.status,...await r.json()}
  }
  const unauthenticated=await route(new Request('http://127.0.0.1/api/zx-office',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'catalog',origin:'dsh-app://app'})
  }))
  assert.equal(unauthenticated.status,403)
  await mkdir(join(profile,'sheets-autosave'),{recursive:true})
  await writeFile(join(profile,'sheets-autosave','unsaved-new.json'),JSON.stringify([join(dir,'draft.xlsx')]))
  const [draft]=(await call('catalog')).value
  assert.equal(draft.recovery,true)
  assert.equal((await call('readOnly',draft)).status,409)
  console.log('PASS authenticated recent list and recovery excluded from read-only preview')
  for(const [ext,part,list] of [
    ['docx','word/document.xml','recent.json'],
    ['xlsx','xl/worksheets/sheet1.xml','zx-sheets-recent.json'],
    ['pptx','ppt/slides/slide1.xml','slides-recent.json']
  ]){
    const path=join(dir,'demo.'+ext)
    const store=async xml=>{
      const zip=new JSZip()
      zip.file(part,xml)
      zip.file('private/ignore.xml','hidden')
      await writeFile(path,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}))
    }
    await store('<t>测试</t>')
    const pick=chooseFile(path,profile)
    assert.equal((await call('readOnly',{...pick,key:'0'.repeat(64)})).status,409)
    assert.equal((await call('readOnly',{...pick,name:'other.'+ext})).status,409)
    assert.deepEqual((await call('readOnly',pick)).value,[{name:part,xml:'<t>测试</t>'}])
    await writeFile(join(profile,list),JSON.stringify([path]))
    const row=(await call('catalog')).value.find(x=>x.name===pick.name)
    assert.deepEqual((await call('readOnly',row)).value,[{name:part,xml:'<t>测试</t>'}])
    await store('<!DOCTYPE t><t>拒绝实体</t>')
    assert.equal((await call('readOnly',row)).status,409)
    await store('x'.repeat(4194305))
    assert.equal((await call('readOnly',row)).status,409)
    await writeFile(path,'broken')
    assert.equal((await call('readOnly',row)).status,409)
    console.log('PASS',ext,'preview, scoped grant, catalog, invalid key, unexpected XML, size and corrupt ZIP')
  }
}finally{
  await dispose?.()
  if(home===undefined)delete process.env.DSH_HOME
  else process.env.DSH_HOME=home
  await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:250})
}
