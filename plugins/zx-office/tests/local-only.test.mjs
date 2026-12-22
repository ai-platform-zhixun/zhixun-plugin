import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
import { EventEmitter } from 'node:events'
import { version } from '../scripts/version.mjs'

// Exercise the deployed entry point without touching the test runner's socket,
// DNS or Chromium APIs. Any call that escapes the guard goes to an in-memory spy.
test('engine blocks external requests before dispatch and accepts the exact host bridge', async()=>{
  const code=await readFile(new URL('../runtime/native-brand-'+version+'/shell/out/main/local-only.cjs',import.meta.url),'utf8')
  const app=new EventEmitter(),shell={}
  app.setPath=(key,path)=>assert.deepEqual([key,path],['userData','isolated-profile'])
  const sent=[]
  class Socket { connect(opts){sent.push(opts.host)} }
  const modules={
    electron:{app,shell},
    'node:path':{join:()=> 'index.js'},
    'node:dns':{promises:{lookup:async host=>sent.push(host)}},
    'node:net':{Socket},'node:module':{syncBuiltinESMExports(){}},'index.js':{}
  }
  const context={URL,process:{env:{ZX_MODEL_PORT:'41234',GENOFFICE_USER_DATA:'isolated-profile'}},__dirname:'main',
    require:key=>modules[key],fetch:async u=>sent.push(String(u))}
  assert.throws(()=>vm.runInNewContext(code,{...context}),/Invalid Office startup/)
  context.process.env.ZX_ALLOW_MCP='0'
  vm.runInNewContext(code,context)
  const socket=new Socket()
  assert.throws(()=>socket.connect({host:'outside.invalid',port:443}),{code:'EACCES'})
  assert.throws(()=>socket.connect([{host:'203.0.113.1',port:443}]),{code:'EACCES'})
  await assert.rejects(modules['node:dns'].promises.lookup('outside.invalid'),{code:'EACCES'})
  await assert.rejects(shell.openExternal('https://outside.invalid/'),{code:'EACCES'})
  const url='http://127.0.0.1:41234/model'
  for(const dest of ['https://outside.invalid/',url+'?url=x','http://127.0.0.1:41235/model']){
    await assert.rejects(context.fetch(dest,{method:'POST'}),{code:'EACCES'})
  }
  let intercept
  app.emit('session-created',{webRequest:{onBeforeRequest(_,check){intercept=check}}})
  for(const scheme of ['http','https','ws','wss']){
    intercept({url:scheme+'://outside.invalid/'},({cancel})=>assert.equal(cancel,true))
  }
  assert.deepEqual(sent,[])
  await context.fetch(url,{method:'POST'})
  socket.connect({host:'127.0.0.1',port:41234})
  assert.deepEqual(sent,[url,'127.0.0.1'])
})

test('compiled shell keeps the lifecycle declarations that startup and shutdown read', async()=>{
  const code=await readFile(new URL('../runtime/native-brand-'+version+'/shell/out/main/index.js',import.meta.url),'utf8')
  assert.match(code,/let pendingLaunchPaths\s*=\s*collectLaunchPaths\(process\.argv\)/)
  assert.match(code,/let controlServer\s*=\s*null/)
})
