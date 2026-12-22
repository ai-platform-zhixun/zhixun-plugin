'use strict'
// First module of the embedded Electron engine. No model provider lives here.
const { app, shell } = require('electron')
const { Socket } = require('node:net')
const dns = require('node:dns')
const { syncBuiltinESMExports } = require('node:module')
const { join } = require('node:path')
if (!process.env.GENOFFICE_USER_DATA || process.env.ZX_ALLOW_MCP !== '0') throw Error('Invalid Office startup')
app.setPath('userData', process.env.GENOFFICE_USER_DATA)
const blocked = () => Object.assign(new Error('工作台仅允许本机通信'), {code:'EACCES'})
const loopback = host => ['127.0.0.1','::1','[::1]'].includes(host)
const connect = Socket.prototype.connect
Socket.prototype.connect = function (...args) {
  const opts = Array.isArray(args[0]) ? args[0][0] : args[0]
  const path = typeof opts === 'string' ? opts : opts?.path
  const host = typeof opts === 'number' ? args[1] : opts?.host
  if (path ? !/^\\\\\.\\pipe\\/i.test(path) : !loopback(host)) throw blocked()
  return connect.apply(this,args)
}
for (const api of [dns,dns.promises]) {
  for (const key of Object.keys(api).filter(k=>k==='lookup'||k.startsWith('resolve')||k==='reverse')) {
    const call = api[key]
    api[key] = function(host,...args) {
      if (!loopback(host)) {
        if (api === dns.promises) return Promise.reject(blocked())
        return queueMicrotask(()=>args.at(-1)(blocked()))
      }
      return call.call(this,host,...args)
    }
  }
}
syncBuiltinESMExports()
const originalFetch = globalThis.fetch
const model = 'http://127.0.0.1:'+process.env.ZX_MODEL_PORT+'/model'
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url || input)
  if (url.href !== model || init?.method !== 'POST') throw blocked()
  return originalFetch(input,{...init,redirect:'error'})
}
shell.openExternal = async () => { throw blocked() }
app.on('session-created', session=>{
  session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
    ({url},done)=>done({cancel:!loopback(new URL(url).hostname)}))
})
app.on('web-contents-created',(_,contents)=>{
  contents.setWindowOpenHandler(()=>({action:'deny'}))
  contents.on('will-navigate',(event,url)=>{if(/^https?:/i.test(url))event.preventDefault()})
})
require(join(__dirname,'index.js'))
