import {BrowserWindow,session} from 'electron'
import {randomUUID} from 'node:crypto'
import type {IncomingMessage,ServerResponse} from 'node:http'

let busy=false
// One inert document per private session. Only the initial in-memory page is
// supplied. No preload, cookies, network, script execution or host IPC.
export async function zxOutput(req:IncomingMessage,res:ServerResponse,token:string){
  if(req.method!=='POST'||req.headers.origin||req.headers['x-zx-print']!==token||!process.env.ZX_OWNER_PID){
    res.writeHead(403).end()
    return
  }
  if(busy){res.writeHead(409).end();return}
  busy=true
  let win:BrowserWindow|undefined
  const dispose=()=>{if(win&&!win.isDestroyed())win.destroy()}
  const timer=setTimeout(()=>{dispose();res.destroy()},60000)
  res.once('close',dispose)
  const url='https://print.invalid/'+randomUUID()
  const isolated=session.fromPartition('zx-word-output',{cache:false})
  try{
    const pieces:Buffer[]=[]
    let length=0
    for await(const chunk of req){
      length+=chunk.length
      if(length>32*1024*1024)throw Error('size')
      pieces.push(chunk)
    }
    if(res.destroyed)return
    if(!length)throw Error('empty')
    const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; sandbox"
    isolated.setPermissionRequestHandler((_wc,_perm,callback)=>callback(false))
    isolated.setPermissionCheckHandler(()=>false)
    isolated.webRequest.onBeforeRequest((details,cb)=>cb({cancel:details.url!==url&&!details.url.startsWith('data:')}))
    isolated.protocol.handle('https',r=>r.url===url?
      new Response(Buffer.concat(pieces),{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy}}):
      new Response(null,{status:403}))
    win=new BrowserWindow({show:false,webPreferences:{session:isolated,javascript:false,nodeIntegration:false,
      contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false}})
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',e=>e.preventDefault())
    await win.loadURL(url)
    if(res.destroyed)return
    const pdf=await win.webContents.printToPDF({printBackground:true,preferCSSPageSize:true,
      margins:{top:0,bottom:0,left:0,right:0}})
    if(!pdf.length||pdf.length>64*1024*1024)throw Error('size')
    res.writeHead(200,{'Content-Type':'application/pdf'}).end(pdf)
  }catch{
    if(!res.destroyed&&!res.headersSent)res.writeHead(422).end()
  }finally{
    clearTimeout(timer)
    dispose()
    try{
      isolated.protocol.unhandle('https')
      isolated.webRequest.onBeforeRequest(null)
    }finally{busy=false}
  }
}
