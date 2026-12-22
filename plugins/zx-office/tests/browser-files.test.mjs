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
  const calls=[]
  let address=parent
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    calls.push(path)
    if(path==='/zx-office/launch'){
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
  assert.deepEqual(calls,['/zx-office/launch','/zx-office/launch',editor+'/exchange'])
  const url=api.url({kind:'docs',key:'test.docx'})
  assert.equal(url.origin,editor)
  assert.equal(url.searchParams.get('zxHost'),parent)
  assert.equal(url.searchParams.has('token'),false)
})
