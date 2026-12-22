import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BrowserFiles} from '../src/web/files.ts'

test('files are classified before replacing a live browser session',()=>{
  const files=new BrowserFiles()
  for(const [name,kind] of [['工作周报.DOCX','docs'],['a.b.xlsx','sheets'],['汇报.pptx','slides']]){
    assert.equal(files.kind(new File(['test'],name)),kind)
  }
  assert.throws(()=>files.kind(new File([],'test.docx.exe')),/DOCX/)
  assert.throws(()=>files.kind({name:'test.xlsx',size:16*1024*1024+1}),/16 MB/)
})

test('a single exchange covers simultaneous mounts and refuses a same-host editor',async t=>{
  const parent='https://host.example.test',editor='https://editor.example.test'
  const api=new BrowserFiles()
  const old=Object.getOwnPropertyDescriptor(globalThis,'location')
  Object.defineProperty(globalThis,'location',{configurable:true,value:new URL(parent)})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location})
  const route='/plugin-static/9b44f252-02d5-4fe5-904d-8d4ee02cced4/plugins/zx-office/launch'
  const calls=[]
  await assert.rejects(api.list(),/静态授权/)
  const saved=globalThis.__DSH_TRANSPORT__
  t.after(()=>{if(saved)globalThis.__DSH_TRANSPORT__=saved;else delete globalThis.__DSH_TRANSPORT__})
  globalThis.__DSH_TRANSPORT__={resolveAsset:()=>editor+route}
  await assert.rejects(api.list(),/静态授权/)
  globalThis.__DSH_TRANSPORT__.resolveAsset=path=>{
    assert.equal(path,'/plugins/zx-office/launch')
    return parent+route
  }
  let address=parent
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    calls.push(path)
    if(path===route){
      assert.equal(init.method,'GET')
      assert.equal(init.cache,'no-store')
      assert.equal(init.redirect,'error')
      assert.equal(init.credentials,'same-origin')
      return Response.json({editor:address,token:'test-grant'})
    }
    assert.equal(path,editor+'/exchange')
    assert.equal(init.credentials,'include')
    assert.equal(init.body,'test-grant')
    return Response.json([])
  })
  await assert.rejects(api.list(),/地址无效/)
  address=editor
  await Promise.all([api.list(),api.list()])
  assert.deepEqual(calls,[route,route,editor+'/exchange'])
  const url=api.url({kind:'docs',key:'test.docx'})
  assert.equal(url.origin,editor)
  assert.equal(url.searchParams.get('zxHost'),parent)
  assert.equal(url.searchParams.has('token'),false)
})

test('preview sends only the file id and kind, with cancellation and no cache',async t=>{
  const api=new BrowserFiles()
  const file={kind:'docs',key:'9b44f252-02d5-4fe5-904d-8d4ee02cced4.docx',name:'private.docx',folder:'never-transfer'}
  let status=200
  const {signal}=new AbortController()
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    assert.equal(path,'/preview?kind=docs&id='+file.key)
    assert.deepEqual(init,{credentials:'include',cache:'no-store',redirect:'error',signal})
    return Response.json([{name:'word/document.xml',xml:'<doc/>'}],{status})
  })
  assert.deepEqual(await api.preview(file,signal),[{name:'word/document.xml',xml:'<doc/>'}])
  status=401
  await assert.rejects(api.preview(file,signal),/授权/)
  status=422
  await assert.rejects(api.preview(file,signal),/无法只读预览/)
})
