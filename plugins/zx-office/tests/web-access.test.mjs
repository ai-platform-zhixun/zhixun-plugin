import {createLauncher} from '../src/web/launch.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {grants, target} from '../src/web/access.ts'

test('only a fresh one-time grant from the configured host is accepted',()=>{
  const key='secret'.repeat(8), host='https://app.example.test'
  const check=grants(key,host)
  const sign=(ttl,origin=host)=>{
    const data=Date.now()+ttl+'.'+ 'a'.repeat(32)
    return data+'.'+createHmac('sha256',key).update(origin+'|'+data).digest('hex')
  }
  assert.ok(!check(sign(-1)))
  assert.ok(!check(sign(80000)))
  assert.ok(!check(sign(30000,'https://other.test')))
  const token=sign(30000)
  assert.ok(check(token))
  assert.ok(!check(token))
})
test('only opaque document ids in the matching editor may be opened',()=>{
  const id='e4baaa86-92ba-45c5-8b72-8fed2ec26878.xlsx'
  assert.equal(target('/sheets/',id),id)
  for (const bad of ['../'+id,'/etc/passwd',id+'.docx','a.xlsx','',null]) assert.equal(target('/sheets/',bad),null)
  assert.equal(target('/docs/',id),null)
})

test('a different account, a disabled plugin and a forged origin cannot obtain a grant',()=>{
  const key='test'.repeat(12),parent='https://app.example.test'
  const issue=createLauncher({parent,key,editor:'https://editor.example.test',subject:'employee'})
  const req={method:'POST',headers:{origin:parent}}
  const res={setHeader(){},writeHead(status){this.status=status;return this},end(text){this.text=text}}
  for(const access of [null,{subject:'other',officeEnabled:true},{subject:'employee',officeEnabled:false}]){
    issue(req,res,access)
    assert.equal(res.status,403)
  }
  const owner={subject:'employee',officeEnabled:true}
  issue({...req,headers:{origin:'https://untrusted.test'}},res,owner)
  assert.equal(res.status,403)
  issue(req,res,owner)
  assert.equal(res.status,200)
  assert.ok(grants(key,parent)(JSON.parse(res.text).token))
})
