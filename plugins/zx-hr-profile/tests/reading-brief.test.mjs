import test from 'node:test'
import assert from 'node:assert/strict'
import { suggest } from '../src/advisory.ts'
import { normalizeReading } from '../src/reading-sections.ts'
import { checkAction } from '../src/decision.ts'
import { generate } from '../src/generation.ts'
const report = {title:'总工时增加，主要因为工作日多了。',analysis:'两个月相比，人均每天只多了约10分钟。',advice:'目前无需特别关注。'}
test('允许一句知悉和无待办，避免给无需行动添加建议前缀',()=>{
  assert.deepEqual(normalizeReading(report,true),report)
  assert.equal(suggest(report.advice),report.advice)
  for (const kind of ['person','org']) for (const role of ['leader-full','hr-brief'])
    checkAction(kind,role,report.advice)
})
test('总结只说一句，不能将长清单和空话塞回正文',()=>{
  for(const patch of [{title:'这位员工值得关注。'},{title:'工时增加。还要加人。'},{title:'排班如下：一、二、三'},{analysis:'工作日变化。'.repeat(24)},{advice:'建议持续关注。'},{advice:'建议加强管理。'}])
    assert.throws(()=>normalizeReading({...report,...patch},true),/format/)
})
test('人力和领导都能直接结束汇报，不为凑建议再请求一次模型',async()=>{
  const revision='a'.repeat(32)
  const snapshot=async()=>({edition:'simulation',version:'V1.3-20261219',date:'2026-12-19',revision,
    org:[{},{},{},{}],count:10,path:[],tags:[],months:[
      {月份:'2026-10',记录人数:10,人均有效小时:160,人均工作日:20},
      {月份:'2026-11',记录人数:10,人均有效小时:176,人均工作日:22}]})
  for (const audience of ['leader-brief','hr-full']) {
    let n=0
    const host={get(k){return k==='modelController'?{catalog:async()=>({groups:[{id:'dev',models:[{id:'local'}]}]})}:{
      resolveCallConfig:async()=>{},async *stream(o){
        n++
        assert.match(o.system,/目前无需特别关注/)
        assert.doesNotMatch(o.system,/至少两句|写一项可选行动/)
        yield {type:'text-delta',text:JSON.stringify({...report,analysis:'人均工作日从20天增加到22天。',sources:['weekly']})}
        yield {type:'finish',reason:{kind:'stop'}}
      }}}}
    const r=await generate(host,{provider:'dev',model:'local',op:'generate',question:'生成工时投入画像',scope:{path:[],tags:[]},tab:4,focus:['weekly'],revision,audience},new AbortController().signal,snapshot)
    assert.equal(n,1)
    assert.equal(r.advice,report.advice)
  }
})

test('视角汇报拒绝把陈述句强行改成建议',()=>{
  assert.throws(()=>suggest('目前没有测评记录，可以让员工先做练习。',true),/format/)
  assert.throws(()=>suggest('建议目前没有测评记录。',true),/format/)
  assert.equal(suggest('暂时不用处理。',true),'目前无需特别关注。')
})
