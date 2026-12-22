import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

// Model the static host's server-side access table and path-scoped cookie.
// No caller-supplied organization, plugin list or subject is used.
export function staticOfficeFixture(state,launch){
  state.expectedLogin='fixture'
  let current
  const path=id=>'/plugin-static/'+id+'/plugins/zx-office/launch'
  state.intercept=({req,res,path:pathname})=>{
    const match=/^\/plugin-static\/([a-f0-9-]+)\/plugins\/zx-office\/launch$/.exec(pathname)
    if(!match)return false
    const id=match[1],grant=state.grants.get(id)
    const verified=grant&&grant.owner==='fixture'&&!state.released.has(id)&&
      req.headers.cookie?.split(/;\s*/).includes('grant-'+id+'=fixture')
    assert.equal(req.headers.accesstoken,undefined)
    launch(req,res,verified?{
      accessId:grant.accessId,expiresAt:grant.expiresAt,workbenchId:grant.workbenchId,
      mainId:'org',userId:grant.owner,enabled:state.bench.enabled,plugins:state.bench.plugins
    }:null)
    if(res.statusCode===200)current=id
    return true
  }
  return async function verifyRelease(page,editor,sockets,expire){
    const id=current
    assert.ok(id&&state.grants.has(id)&&!state.released.has(id))
    const route=path(id)
    const launchStatus=()=>page.evaluate(async url=>(await fetch(url,{cache:'no-store'})).status,route)
    const absent=await page.evaluate(async url=>(await fetch(url,{credentials:'omit'})).status,route)
    assert.equal(absent,403)
    state.bench.enabled=false
    try{assert.equal(await launchStatus(),403)}finally{state.bench.enabled=true}
    const original=await page.evaluate(async url=>(await (await fetch(url,{cache:'no-store'})).json()).token,route)
    assert.ok(original)
    if(expire)state.grants.get(id).expiresAt=Date.now()+3000
    const pending=await page.evaluate(async url=>(await (await fetch(url,{cache:'no-store'})).json()).token,route)
    assert.ok(pending)
    assert.ok(sockets.size>0,'撤权验收需要正在运行的编辑器')
    const count=sockets.size
    const closeSockets=async()=>{
      if(expire){
        // Shorten only the server-side lifetime. The page still expects the
        // initial three-minute lease so it cannot close the sockets for us.
        const status=await page.evaluate(async({route,editor})=>{
          const {token}=await (await fetch(route,{cache:'no-store'})).json()
          return (await fetch(editor+'/exchange',{method:'POST',credentials:'include',body:token})).status
        },{route,editor})
        assert.equal(status,200)
        return
      }
      // Drive the same backend release that normal workbench close uses.
      const response=await fetch(new URL('/api/plugin/static/release',state.url),{
        method:'POST',headers:{accessToken:'fixture','Content-Type':'application/json'},body:JSON.stringify({accessId:id})})
      assert.equal((await response.json()).code,20000)
      assert.ok(state.released.has(id))
      await launch.release(id)
    }
    await Promise.all([...Array.from(sockets,socket=>socket.waitForEvent('close',{timeout:8000})),closeSockets()])
    assert.equal(sockets.size,0)
    // WSL can close its sockets a few milliseconds before Windows reaches
    // the same absolute time. Probe Linux immediately, then test the issuer
    // at its own deadline. Explicit revocation must take effect immediately.
    if(!expire)assert.equal(await launchStatus(),403)
    assert.deepEqual(await page.evaluate(async({editor,pending,original})=>{
      const send=async(path,body)=>(await fetch(editor+path,{method:body===undefined?'GET':'POST',credentials:'include',body})).status
      return [await send('/files'),await send('/files?blank=docs',''),await send('/history',JSON.stringify({query:'test'})),await send('/exchange',pending),await send('/exchange',original)]
    },{editor,pending,original}),[401,401,401,403,403])
    if(expire){
      const deadline=state.grants.get(id).expiresAt
      console.log('Issuer milliseconds to expiry after Linux denial',deadline-Date.now())
      while(Date.now()<deadline)await delay(deadline-Date.now())
      assert.equal(await launchStatus(),403)
    }
    console.log('PASS static grant cookie, disabled plugin, pending grant, read/write and closed sockets',expire?'expiry':'release',count)
  }
}
