import assert from 'node:assert/strict'
import test from 'node:test'
import {OfficeSkillAccess} from '../src/skill-access.ts'
import {discoverOffice} from '../src/office-route.ts'
const signal=new AbortController().signal
test('catalog exposure does not read instructions, and permissions are checked again by name',async()=>{
  const entry={name:'合同风险',description:'核对条款',invocation:{userInvocable:true,modelInvocable:true}}
  let reads=0
  const registry={list:async()=>[entry],get:async()=>{reads++;return {...entry,content:'内部规则'}}}
  const request=(query,select)=>discoverOffice({skills:{docs:{automaticShared:[entry.name]}}},registry,
    {kind:'docs',query,hidden:['公文校核'],select},signal)
  const access=new OfficeSkillAccess(request)
  await access.reset('检查合同风险',[])
  assert.equal(reads,0)
  assert.doesNotMatch(access.systemPrompt,/内部规则|公文校核/)
  const id=access.catalog.find(([,name])=>name===entry.name)[0]
  entry.invocation.modelInvocable=false
  assert.deepEqual(await access.load([id]),[])
  assert.equal(reads,0)
  entry.invocation.modelInvocable=true
  await access.reset('检查合同风险',[])
  const result=await access.executeTool({input:{ids:[id,id]}},signal)
  assert.equal(reads,1)
  assert.doesNotMatch(result.output,/内部规则/)
  assert.match(access.systemPrompt,/内部规则/)
  await access.reset('只用手选',['审阅修改'])
  assert.deepEqual(access.tools,[])
  assert.equal(access.systemPrompt,'')
  await access.reset('不用技能',[])
  assert.equal(access.systemPrompt,'')
})

test('late results and invalid or excessive skill requests cannot affect another turn',async()=>{
  let resume
  const entries=['甲','乙','丙','丁'].map(name=>({name,description:name}))
  const access=new OfficeSkillAccess(async(_,names)=>names.length?new Promise(r=>{resume=r}):entries)
  await access.reset('第一轮',[])
  for(const ids of [[1,2,3,4],[1,5],[0],['1']])assert.deepEqual(await access.load(ids),[])
  const pending=access.load([1,2,3])
  assert.deepEqual(access.tools,[])
  assert.deepEqual(await access.load([4]),[])
  await access.reset('第二轮',[])
  resume([{name:'甲',body:'第一轮正文'}])
  assert.deepEqual(await pending,[])
  assert.deepEqual(access.used,[])
  assert.doesNotMatch(access.systemPrompt,/第一轮正文/)
})
