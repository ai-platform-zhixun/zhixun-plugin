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
