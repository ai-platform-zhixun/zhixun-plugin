import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evidenceScope,evidenceRequest,identify,lines,resolveFinding} from '../src/word-evidence.ts'

import {materialContext,minutesFields,writingMode} from '../src/word-draft.ts'

const original='会议同意按申请范围上线。'
function source(name,text){
  return {name,purpose:identify(name,text),pieces:lines(text).map((p,i)=>({...p,id:name+i}))}
}
const a=source('a','山岚组件试点申请\n项目组申请在 7 个系统试点并申请生产接入。')
const b=source('b','初步讨论\r\n\r\n委员建议 同意上线。\r\n主持人总结  山岚组件本次仅同意在测试环境对 4 个系统开展验证，未批准接入生产环境。\n主持人总结  另一组件本次同意全部上线。')
const c=source('上期范例','上期申请上线')
const response={status:'difference',proposal:'a1',decision:'b2'}
const check=(items,patch={})=>resolveFinding(JSON.stringify({...response,...patch}),items,original)

test('only original sentence and active primary sources go to the model',()=>{
  const request=evidenceRequest(original,[a,b,c],['判断会议决议'])
  assert.deepEqual(Object.keys(request),['system','user'])
  assert.ok(!request.user.includes('上期'))
  assert.equal(JSON.parse(request.user).原句,original)
  assert.deepEqual(JSON.parse(request.user).同议题总结编号,['b2'])
  const reversed=JSON.parse(evidenceRequest(original,[b,c,a],[]).user)
  assert.deepEqual(reversed.申请数量片段编号,['a1'])
  assert.deepEqual(reversed.同议题总结编号,['b2'])
  assert.deepEqual(reversed.材料.map(m=>m.用途),['申请','会议记录'])
  assert.deepEqual(JSON.parse(evidenceRequest(original,[a,c],[]).user).同议题总结编号,[])
  const result=check([b,c,a])
  assert.equal(result.replacement,'会议仅同意在测试环境对 4 个系统开展验证，未批准接入生产环境。')
  assert.equal(result.quotes[1].location,'第 4 行')
  assert.equal(result.quotes[0],a.pieces[1])
})
test('proposal alone, conflict, invented references and extra tools never yield an edit',()=>{
  assert.match(check([a]).reason,/缺少/)
  for(const patch of [{decision:'b1'},{decision:'b3'},{decision:'a1'},{decision:'missing'},{proposal:'b2'},
    {status:'missing'},{status:'conflict'},{tool:'replace_selection'},{replacement:'全部上线'}])
    assert.equal(check([a,b],patch).replacement,undefined)
  for(const items of [[a],[a,b,b],[c,b],[a,source('b','主持人总结  山岚组件本次同意上线。')]])
    assert.equal(check(items).replacement,undefined)
  for(const raw of ['{}','{"decision":','null','[]','操作已完成'])assert.equal(resolveFinding(raw,[a,b],original).replacement,undefined)
})

test('draft only assigns a meeting decision from the unique chair summary matching the application',()=>{
  const input={topic:'山岚组件试点',report:'项目组申请在 7 个系统试点并接入生产。',decision:'b2'}
  for(const end of ['','。','；','，','  ']){
    const report=input.report.slice(0,-1)+end
    assert.equal(minutesFields([a,b],{...input,report}).get('汇报情况'),input.report)
  }
  const quoted='项目组申请在 7 个系统试点，说明中写明“只试点。”'
  assert.equal(minutesFields([a,b],{...input,report:quoted}).get('汇报情况'),quoted)
  assert.equal(minutesFields([b,c,a],input).get('会议结论及意见'),'会议仅同意在测试环境对 4 个系统开展验证，未批准接入生产环境。')
  for(const materials of [[a],[a,b,b],[a,b,source('d','主持人总结  山岚组件本次同意全部上线。')]])
    assert.deepEqual([...minutesFields(materials,input).keys()],['议题','汇报情况'])
  for(const decision of ['b1','b3','a1','unknown',''])
    assert.equal(minutesFields([a,b],{...input,decision}).has('会议结论及意见'),false)
  for(const status of ['尚待审议','尚待会议审议','尚未上会讨论']){
    const prior={...input,report:input.report+status+'。'}
    assert.throws(()=>minutesFields([a,b],prior),/会前待审/)
    assert.equal(minutesFields([a],prior).size,2)
  }
  for(const report of ['会议同意申请','申请在 22 个系统试点。',''])
    assert.throws(()=>minutesFields([a,b],{...input,report}))
})
test('material input excludes examples and local paths and distinguishes drafting, selection and discussion',()=>{
  const body=materialContext([{...a,name:'private.docx',path:'local/path'},b,c])
  assert.doesNotMatch(body,/上期|private|local\/path/)
  assert.match(body,/项目组申请/)
  assert.match(body,/主持人总结/)
  assert.throws(()=>materialContext([c]))
  assert.throws(()=>materialContext([source('x','甲'.repeat(66000))]))
  assert.equal(writingMode('起草一份完整纪要',true,false),'minutes')
  assert.equal(writingMode('根据材料生成修改后的句子',true,true),'selection')
  assert.equal(writingMode('请起草纪要，不要修改原文',true,false),'answer')
  assert.equal(writingMode('请起草一份报告',false,false),'normal')
})

test('late chair summaries retain source positions and conflicting records are both quoted',()=>{
  const late=source('late','山岚组件验证\n'+'会议开场。'.repeat(10000)+'\n主持人总结  山岚组件本次仅同意在测试环境对 3 个系统开展验证，未批准接入生产环境。')
  for(const items of [[a,b,late],[a,late,b]]){
    const {selected,limited}=evidenceScope(items)
    assert.ok(limited)
    const body=evidenceRequest(original,selected,[]).user
    assert.ok(body.includes('3 个系统')&&!body.includes('会议开场'))
    assert.deepEqual(JSON.parse(body).同议题总结编号.sort(),['b2','late2'])
    const conflict=check(selected,{status:'conflict'})
    assert.equal(conflict.replacement,undefined)
    assert.equal(conflict.quotes.length,2)
    assert.ok(conflict.quotes.includes(late.pieces[2]))
    assert.ok(conflict.quotes.includes(b.pieces[2]))
    assert.equal(late.pieces[2].location,'第 3 行')
    const interrupted=resolveFinding(null,selected,original)
    assert.match(interrupted.reason,/中断.*本地/)
    assert.deepEqual(interrupted.quotes,conflict.quotes)
    assert.equal(interrupted.replacement,undefined)
    assert.deepEqual(resolveFinding(null,[a,b],original).quotes,[])
  }
  assert.throws(()=>evidenceScope([source('long','申请'+'申请'.repeat(35000))]),/未送交模型/)
})

test('a contradictory pair still names both sources when transport fails, never a suggestion',()=>{
  const records=[a,b,{...b,pieces:b.pieces.map(p=>({...p,id:'x'+p.id,text:p.text.replace('4 个系统','3 个系统')}))}]
  for(const reason of ['超过 90 秒','输出超限','模型访问被拒绝','连接中断']){
    const result=resolveFinding(null,records,original,reason)
    assert.ok(result.reason.includes(reason))
    assert.equal(result.quotes.length,2)
    assert.equal(result.replacement,undefined)
  }
})
