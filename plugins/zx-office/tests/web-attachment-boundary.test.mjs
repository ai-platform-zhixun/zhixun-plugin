import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {registerHooks} from 'node:module'
import test from 'node:test'
import {pathToFileURL} from 'node:url'
import {kwSource} from '../scripts/dev-paths.mjs'

// Resolve the same wire codec as pack-web without a second copy of the engine.
const codec=pathToFileURL(kwSource('apps/shell/src/web/serialize.ts')).href
const {encodeFrame,decodeFrame}=await import(codec)
const hooks=registerHooks({
  resolve(name,context,next){
    if(name==='@office/wire')return {shortCircuit:true,url:codec}
    if(name==='ws')return next(name,{...context,parentURL:codec})
    return next(name,context)
  }
})
const {connect}=await import('../src/web/wire.ts').finally(()=>hooks.deregister())

class Endpoint extends EventEmitter {
  readyState=1
  sent=[]
  pause(){}
  resume(){}
  send(data){this.sent.push(decodeFrame(data))}
  close(){this.readyState=3}
  invoke(id,channel,args){
    const data=encodeFrame({t:'invoke',channel,args,id})
    this.emit('message',Buffer.from(data),typeof data!=='string')
  }
}

for(const [kind,prefix] of [['docs','files:'],['sheets','sheets:files-'],['slides','slides:files-']]){
  test(kind+' Web cannot use desktop attachment paths even with a model session',()=>{
    const browser=new Endpoint(),engine=new Endpoint()
    connect(browser,engine,kind,'/isolated/active','active',()=>true,async()=>assert.fail('unexpected write'),{run:()=>undefined})
    engine.emit('open')
    browser.invoke(1,'app:get-theme',[])
    assert.equal(engine.sent[0].channel,'app:get-theme')
    const path='/synthetic/local-file.xlsx'
    const requests=[
      [prefix+'pick',[]],
      [prefix+'add',[[path]]],
      [prefix+'read',[path,0,100]],
      [prefix+'read-image',[path]]
    ]
    if(kind==='sheets')requests.push(
      ['workbook:open-for-merge',[[path]]],
      ['workbook:select-for-merge',[]],
      ['zx-sheets:attachment',['read','synthetic-ticket']]
    )
    for(const [i,[channel,args]] of requests.entries()){
      const id=2+i
      browser.invoke(id,channel,args)
      assert.equal(engine.sent.length,1,channel)
      const response=browser.sent[i]
      assert.equal(response?.id,id,channel)
      assert.equal(response.ok,false,channel)
      assert.match(response.error,/额外授权/)
    }
    assert.equal(browser.readyState,1)
  })
}

test('checkpoint IPC cannot publish, select a path, or switch editor kinds',()=>{
  for(const kind of ['docs','sheets','slides']){
    const browser=new Endpoint(),engine=new Endpoint()
    let allowed=true
    connect(browser,engine,kind,'/isolated/active','active',()=>allowed,async()=>assert.fail('unexpected publication'))
    engine.emit('open')
    browser.invoke(1,'docs:write-recovery',['/isolated/other',new Uint8Array([1])])
    browser.invoke(2,'workbook:write-recovery',[{mode:'save'}])
    browser.invoke(3,'docs:write-recovery',['/office/active',new Uint8Array([1]),'/foreign'])
    assert.equal(engine.sent.length,0)
    if(kind==='sheets'){
      browser.invoke(4,'workbook:select',[])
      browser.invoke(5,'workbook:write-recovery',[{mode:'save',targetPath:'/foreign'}])
      browser.invoke(6,'workbook:write-recovery',[{mode:'save-as'}])
      assert.equal(engine.sent.length,1)
      engine.sent.length=0
    }
    browser.invoke(7,'workbook:write-recovery',[{mode:'save'}])
    browser.invoke(8,'docs:write-recovery',['/office/active',new Uint8Array([1])])
    assert.deepEqual(engine.sent.map(item=>item.id),kind==='docs'?[8]:kind==='sheets'?[7]:[])
    if(kind==='docs')assert.equal(engine.sent[0].args[0],'/isolated/active')
    allowed=false
    browser.invoke(9,'docs:write-recovery',['/office/active',new Uint8Array([1])])
    assert.equal(browser.readyState,3)
    assert.equal(engine.readyState,3)
  }
})
