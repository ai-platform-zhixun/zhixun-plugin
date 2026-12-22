import {test} from 'node:test'
import assert from 'node:assert/strict'
import {skillRequest} from '../src/office-route.ts'

const entry={name:'sample',description:'合成核对',content:'合成规则',path:'private-location',
  invocation:{userInvocable:true,modelInvocable:true}}
const select={op:'officeDiscover',query:'核对合成数据',hidden:[],select:['sample']}
const direct={op:'officeSkills',name:'sample'}
for(const kind of ['docs','sheets','slides']){
  test('manual approval, automatic policy and lookup-time revocation in '+kind,async()=>{
    let revoked=false
    const registry={list:async()=>[entry],get:async()=>revoked?undefined:entry}
    const call=(request,rule,signal=new AbortController().signal)=>skillRequest(undefined,
      {skills:{[kind]:rule}},registry,{kind,...request},signal)
    const list=await call({op:'officeSkills'},{shared:['sample']})
    assert.ok(list.entries.some(skill=>skill.name==='sample'))
    assert.doesNotMatch(JSON.stringify(list),/private-location|合成规则/)
    assert.equal(await call(direct,{}),'合成规则')
    await assert.rejects(call(direct,{shared:[]}))
    assert.deepEqual(await call(select,{}),[])
    const rule={shared:['sample'],automaticShared:['sample']}
    assert.deepEqual(await call(select,rule),[{name:'sample',body:'合成规则'}])
    assert.deepEqual(await call({...select,hidden:['sample']},rule),[])
    await assert.rejects(call(direct,rule,AbortSignal.abort()))
    revoked=true
    await assert.rejects(call(direct,rule))
    assert.deepEqual(await call(select,rule),[])
  })
}

test('a pending registry cannot return a skill after the editor is disconnected',async()=>{
  const cancel=new AbortController()
  const registry={list:async()=>[entry],get:async()=>{cancel.abort();return entry}}
  await assert.rejects(skillRequest(undefined,{},registry,{...direct,kind:'docs'},cancel.signal))
})

test('unavailable host retains bundled skills but cannot invoke a model',async()=>{
  const call=op=>skillRequest(undefined,{},undefined,{op,kind:'docs'},new AbortController().signal)
  const list=await call('officeSkills')
  assert.equal(list.unavailable,true)
  assert.ok(list.entries.length)
  await assert.rejects(call('officeRoute'))
  await assert.rejects(call('arbitrary'))
})
