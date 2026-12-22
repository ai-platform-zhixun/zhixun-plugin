import {request} from 'node:https'
import {createHmac,randomBytes} from 'node:crypto'

const id=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const present=value=>typeof value==='string'&&value.trim().length>0

// Mount inside the main site's authenticated static access handler. Pass its
// verified server-side grant, never the body, query or client identity fields.
export function createLauncher({parent,editor,mainId,userId,workbenchId,key,ca,lookup}){
  for(const value of [parent,editor]){
    const url=new URL(value)
    if(url.protocol!=='https:'||url.origin!==value)throw Error('需要精确 HTTPS 来源')
  }
  if(![mainId,userId,workbenchId,key].every(present)||key.length<32||
    new URL(parent).hostname===new URL(editor).hostname)throw Error('需要组织、员工、工作台绑定、私钥和独立编辑器域名')
  function sign(action,accessId,expiresAt){
    const data=[action,accessId,expiresAt,randomBytes(16).toString('hex')].join('.')
    const mac=createHmac('sha256',key).update(parent+'|'+editor+'|'+data).digest('hex')
    return data+'.'+mac
  }
  function launch(req,res,access){
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const now=Date.now()
    if(req.method!=='GET'||req.headers['sec-fetch-site']!=='same-origin'||
      req.headers['sec-fetch-mode']!=='cors'||req.headers['sec-fetch-dest']!=='empty'||
      (req.headers.origin!==undefined&&req.headers.origin!==parent)||
      !req.headers.cookie||
      !access||typeof access.accessId!=='string'||!id.test(access.accessId)||
      req.url!=='/plugin-static/'+access.accessId+'/plugins/zx-office/launch'||
      access.mainId!==mainId||access.userId!==userId||access.workbenchId!==workbenchId||
      access.enabled!==true||access.released||!Number.isSafeInteger(access.expiresAt)||access.expiresAt<=now||
      !Array.isArray(access.plugins)||!access.plugins.some(item=>item?.name==='zx-office'&&item.enabled!==false)){
      res.writeHead(403).end()
      return
    }
    const expiresAt=Math.min(access.expiresAt,now+8*3600000)
    const token=sign('open.'+Math.min(expiresAt,now+30000),access.accessId,expiresAt)
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({editor,token}))
  }
  // Send the receipt server-to-server only after disabling issuance for this visit.
  launch.revocation=accessId=>{
    if(typeof accessId!=='string'||!id.test(accessId))throw Error('工作台授权标识无效')
    return sign('release',accessId,Date.now()+30000)
  }
  launch.release=accessId=>new Promise((resolve,reject)=>{
    const receipt=launch.revocation(accessId)
    const call=request(editor+'/revoke',{method:'POST',ca,lookup,signal:AbortSignal.timeout(5000)},response=>{
      response.resume()
      if(response.statusCode!==204)return reject(Error('文档服务未确认撤权。'))
      resolve()
    })
    call.on('error',reject)
    call.end(receipt)
  })
  return launch
}
