import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createLauncher} from '../src/web/launch.mjs'
import {grants} from '../src/web/access.ts'

const parent='https://app.example.test',editor='https://editor.example.test',key='office'.repeat(8)
const accessId=randomUUID(),workbenchId=randomUUID()
const access={accessId,workbenchId,mainId:'org',userId:'user',expiresAt:Date.now()+300000,
  enabled:true,plugins:[{name:'zx-office'}]}
const issue=createLauncher({parent,editor,key,mainId:'org',userId:'user',workbenchId})
function launch(principal=access,uri=accessId,fields={}){
  const req={method:'GET',headers:{'sec-fetch-site':'same-origin','sec-fetch-mode':'cors','sec-fetch-dest':'empty',origin:parent,cookie:'test=one'},url:'/plugin-static/'+uri+'/plugins/zx-office/launch'}
  Object.assign(req.headers,fields)
  const res={setHeader(){},writeHead(status){this.status=status;return this},end(data){this.data=data}}
  issue(req,res,principal)
  return res
}

test('static lookup must identify this employee, workspace, allowed plugin, route and active grant',()=>{
  for(const wrong of [{mainId:'other'},{userId:'other'},{workbenchId:randomUUID()},{plugins:[]},{plugins:[{name:'zx-office',enabled:false}]},
    {enabled:false},{expiresAt:Date.now()-1},{accessId:randomUUID()},{released:true}]){
    assert.equal(launch({...access,...wrong}).status,403)
  }
  assert.equal(launch(null).status,403)
  assert.equal(launch(access,randomUUID()).status,403)
  assert.equal(launch(access,accessId,{'sec-fetch-site':'cross-site'}).status,403)
  assert.equal(launch(access,accessId,{'sec-fetch-mode':'navigate','sec-fetch-dest':'document'}).status,403)
  assert.equal(launch(access,accessId,{origin:undefined}).status,200)
  assert.equal(launch().status,200)
})

test('release expires pending tickets for this visit and cannot be reused as a launch',()=>{
  const verify=grants(key,parent,editor)
  const ticket=()=>JSON.parse(launch().data).token
  const token=ticket(),pending=ticket()
  assert.deepEqual(verify.exchange(token),{accessId,expiresAt:access.expiresAt})
  assert.equal(verify.exchange(token),false)
  assert.equal(verify.revoke(pending),false)
  const revoke=issue.revocation(accessId)
  assert.equal(verify.exchange(revoke),false)
  assert.equal(grants(key,parent,'https://other.example.test').revoke(revoke),false)
  assert.equal(verify.revoke(revoke.slice(0,-1)+'!'),false)
  assert.equal(verify.revoke(revoke),accessId)
  assert.equal(verify.revoke(revoke),accessId)
  assert.equal(verify.exchange(pending),false)
  const other=randomUUID()
  assert.equal(verify.exchange(JSON.parse(launch({...access,accessId:other},other).data).token).accessId,other)
})

test('a small clock offset permits fresh tickets but never revives expired visits',t=>{
  const now=Date.now()
  const clock=t.mock.method(Date,'now',()=>now+350)
  const token=JSON.parse(launch().data).token
  const release=issue.revocation(accessId)
  clock.mock.mockImplementation(()=>now)
  const verify=grants(key,parent,editor)
  assert.ok(verify.exchange(token))
  assert.equal(verify.revoke(release),accessId)
  clock.mock.mockImplementation(()=>now+31000)
  const later=grants(key,parent,editor)
  assert.equal(later.exchange(token),false)
  assert.equal(later.revoke(release),false)
})

test('a shortened or closed visit cannot be reopened by a pending ticket even if the Linux wall clock lags',t=>{
  const now=Date.now()
  const clock=t.mock.method(Date,'now',()=>now)
  const verify=grants(key,parent,editor)
  const ticket=principal=>JSON.parse(launch(principal).data).token
  const earlier=ticket(access),unused=ticket(access)
  const short={...access,expiresAt:now+3000}
  const pending=ticket(short)
  assert.deepEqual(verify.exchange(ticket(short)),{accessId,expiresAt:short.expiresAt})
  assert.deepEqual(verify.exchange(earlier),{accessId,expiresAt:short.expiresAt})
  clock.mock.mockImplementation(()=>now+2970)
  verify.endVisit(accessId)
  assert.equal(verify.exchange(pending),false)
  assert.equal(verify.exchange(unused),false)
  const next=randomUUID()
  assert.equal(verify.exchange(JSON.parse(launch({...access,accessId:next},next).data).token).accessId,next)
})

test('a delayed timer cannot leave an earlier long ticket active past a shortened visit',t=>{
  const now=Date.now()
  const clock=t.mock.method(Date,'now',()=>now)
  const verify=grants(key,parent,editor)
  const pending=JSON.parse(launch().data).token
  const short=JSON.parse(launch({...access,expiresAt:now+3000}).data).token
  assert.equal(verify.exchange(short).expiresAt,now+3000)
  clock.mock.mockImplementation(()=>now+3001)
  assert.equal(verify.exchange(pending),false)
})
