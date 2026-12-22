import {createHmac,randomBytes} from 'node:crypto'

// Call from the trusted DSH HTTP host after its existing authorization check.
// Never read identity or the authorized plugin list from the request body.
export function createLauncher({parent,editor,subject,key}) {
  for(const value of [parent,editor]){
    const url=new URL(value)
    if(url.protocol!=='https:'||url.origin!==value)throw Error('需要精确 HTTPS 来源')
  }
  if(!subject||!key||key.length<32||new URL(parent).hostname===new URL(editor).hostname)throw Error('需要单用户绑定、私钥和独立编辑器域名')
  return (req,res,access)=>{
    res.setHeader('Cache-Control','no-store')
    if(req.method!=='POST'||req.headers.origin!==parent||access?.subject!==subject||access?.officeEnabled!==true){
      res.writeHead(403).end()
      return
    }
    const data=Date.now()+30000+'.'+randomBytes(16).toString('hex')
    const token=data+'.'+createHmac('sha256',key).update(parent+'|'+data).digest('hex')
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({editor,token}))
  }
}
