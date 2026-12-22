import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BrowserFiles} from '../src/web/files.ts'
import {browserTarget,materialAllowed,materialIdentity} from '../src/web/word-materials.ts'

test('only an explicitly enabled hosted Word editor can request the pilot',()=>{
  for(const env of ['','true',undefined,'0'])assert.equal(materialAllowed(true,env),false)
  assert.equal(materialAllowed(false,'1'),false)
  assert.equal(materialAllowed(true,'1'),true)
  assert.throws(()=>materialIdentity('sheets',true,'1','demo.xlsx'))
  assert.throws(()=>materialIdentity('docs',false,'1','demo.docx'))
  assert.throws(()=>materialIdentity('docs',true,'0','demo.docx'))
  assert.equal(materialIdentity('docs',true,null,'demo.docx'),'')
  const value=materialIdentity('docs',true,'1','验收 "A & B".docx')
  assert.equal(browserTarget(value),'验收 "A & B".docx')
  assert.doesNotMatch(value,/["<>&]/)
  assert.throws(()=>browserTarget('%2Fetc%2Ffile.docx'))
})

test('browser enables material picking only for granted Word sessions',async t=>{
  const host='https://host.example.test',editor='https://editor.example.test'
  const api=new BrowserFiles()
  const route='/plugin-static/9b44f252-02d5-4fe5-904d-8d4ee02cced4/plugins/zx-office/launch'
  const previous=Object.getOwnPropertyDescriptors(globalThis)
  for(const [name,value] of [['location',new URL(host)],['__DSH_TRANSPORT__',{resolveAsset:()=>host+route}]]){
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(previous[name])Object.defineProperty(globalThis,name,previous[name]);else delete globalThis[name]})
  }
  let headers={}
  t.mock.method(globalThis,'fetch',async path=>path===route?Response.json({editor,token:'local'}):Response.json([],{headers}))
  for(const [assistant,pilot,granted] of [['enabled','enabled',true],['disabled','enabled',false],['enabled','disabled',false]]){
    headers={'X-ZX-Assistant':assistant,'X-ZX-Word-Evidence':pilot}
    await api.list()
    for(const kind of ['docs','sheets','slides']){
      const url=api.url({key:'id',kind,name:'private.docx'})
      assert.equal(url.searchParams.get('zxEvidence'),granted&&kind==='docs'?'1':null)
      assert.ok(!url.href.includes('private.docx'))
    }
  }
})
