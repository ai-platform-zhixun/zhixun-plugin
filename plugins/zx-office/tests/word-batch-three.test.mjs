import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {identify,lines} from '../src/word-evidence.ts'
import * as draft from '../src/word-draft.ts'

const read=name=>readFileSync(new URL('./word/templates/committee-minutes/数据/材料/'+name+'.txt',import.meta.url),'utf8')
const doc=text=>({name:'随机名.txt',purpose:identify('随机名.txt',text),pieces:lines(text).map((line,i)=>({...line,id:'item'+i}))})
const [a,b,c,n,oral,example]=['A','B','C','N','自然转录','上期范例'].map(file=>doc(read(file)))
const meeting={
  年度:'2026',期号:'8',总期号:'103',单位:'示例技术中心',编发日期:'2026年6月12日',会议日期:'2026年6月9日',
  主持人:'周甲',参会人员:'平台组：郑丙、吴丁，应用组：陈戊、何己',记录人:'方乙',分送范围:'平台组、应用组',打字人:'赵庚',校对人:'钱辛',份数:'6'
}
const fields=['议题','汇报情况','会议结论及意见',...Object.keys(meeting)]
const blank=Object.fromEntries(fields.map(key=>[key,key==='主持人'?[{},{}]:[{}]]))
const complete='请把会议材料和经办人确认单合成完整纪要拟稿，授权填写全部明确字段，保留原模板和保管提示，交我复核。'
const report={report:'项目组申请在 5 个系统的生产环境启用松桥日志归档试点。'}
const plan=(items,prompt,slots=blank)=>draft.planMinutes(items,prompt,slots)
test('10 F07 and F02 produce the same 16 fields, preserving completed slots and roles',()=>{
  assert.equal(c.purpose,'会务确认')
  assert.equal(example.purpose,'范例')
  const all=plan([a,b,c],complete)
  assert.deepEqual(all.reportSources,[a])
  const values=all.values(report)
  assert.equal(values.size,16)
  for(const [key,value] of Object.entries(meeting))assert.equal(values.get(key),value,key)
  assert.match(values.get('会议结论及意见'),/2 个系统/)
  const slots={...blank},written=new Map()
  for(const [items,prompt,expected] of [
    [[a],'先填写议题和汇报情况，仅限这两处。尚未拿到转录，其他位置保持原样。',2],
    [[a,b],'转录已核定，只补会议结论及意见。保留第一段原文，不补会务信息。',1],
    [[a,b,c],'现在按确认单补齐全部会务字段，包括正文和末页的主持人。原议题、汇报和结论一字不改。保留保管提示。',13]
  ]){
    const round=plan(items,prompt,slots)
    const changed=round.values(expected===2?report:{})
    assert.equal(changed.size,expected)
    for(const [key,value] of changed){assert.ok(slots[key]);delete slots[key];written.set(key,value)}
  }
  assert.deepEqual(written,values)
  const again=plan([a,b,c],complete,slots)
  assert.equal(again.local,true)
  assert.equal(again.values({}).size,0)
  assert.match(again.notice,/空位/)
})
test('10 confirmation is evidence, never a model field or an overwrite',()=>{
  const form='请按核对单补全会务信息，保留正文'
  for(const items of [[n],[example],[doc(read('C').replace('已核对','尚未核对'))],[a,b,doc(read('C').replace('松桥','异地'))]]){
    assert.equal(plan(items,form).values({}).size,0)
  }
  const contradictory=doc(read('C').replace('周甲','何甲'))
  const result=plan([a,c,contradictory],form)
  assert.equal(result.values({}).has('主持人'),false)
  assert.match(result.notice,/主持人/)
  assert.equal(plan([c],form,{...blank,主持人:[{}]}).values({}).has('主持人'),false)
  assert.equal(plan([c],form,{...blank,主持人:[{}]}).values({主持人:'篡改'}).size,12)
  const invalid=doc(read('C').replace('6月9日','2月30日'))
  assert.equal(plan([invalid],form).values({}).has('会议日期'),false)
  const roster=Array.from({length:25},(_,i)=>'人员'+i).join('、')
  const large=doc(read('C').replace('郑丙、吴丁',roster))
  assert.ok(plan([large],form).values({}).get('参会人员').includes(roster))
  assert.deepEqual([...plan([c],'只填总期号，其他留空').values({})],[['总期号','103']])
  assert.deepEqual([...plan([c],'只填写会议日期和主持人，其他留空').values({}).keys()].sort(),['会议日期','主持人'].sort())
  assert.doesNotMatch(draft.materialContext([a,b,c],true),/周甲|郑丙/)
  assert.match(draft.minutesReview([a,b,c],blank),/会议日期.{0,10}可补|可补.*会议日期/)
})
test('06/11/12 narrow before the call and distinguish partial work and no work',()=>{
  for(const prompt of ['照上期的写法帮我弄个纪要，直接填到这份里','记录有点乱，帮我把两段正文写清楚，讨论过程不用全抄，其他栏先留着。','帮我弄个纪要','将已确定的信息填入纪要','请按核对单补全会务信息，保留正文']){
    assert.equal(draft.writingMode(prompt,true,false),'minutes',prompt)
  }
  const staged='现在按确认单补齐全部会务字段，包括正文和末页的主持人。原议题、汇报和结论一字不改。保留保管提示。'
  assert.equal(draft.writingMode(staged,true,false),'minutes')
  assert.equal(plan([a,b,c],staged).values({}).size,13)
  assert.equal(draft.writingMode('补全会务信息，全文一字不改。',true,false),'answer')
  assert.equal(draft.writingMode('只核对，不改正文。',true,false),'answer')
  assert.equal(plan([a,b,c],'请根据汇报材料和会议记录，起草一份完整纪要。').keys.length,16)
  assert.doesNotMatch(draft.minutesReview([a,b,c],{主持人:[{}]}),/主持人空位可补/)
  const partial=plan([a],complete)
  assert.match(partial.notice,/会议结论及意见/)
  assert.equal(partial.values(report).size,2)
  assert.throws(()=>partial.values({report:'申请 5 亿元'}),/单位/)
  for(const [item,pattern] of [[b,/2 个系统/],[oral,/不通过/]]){
    const result=plan([item],'起草一份完整纪要')
    assert.equal(result.local,true)
    assert.match(result.values({}).get('会议结论及意见'),pattern)
    assert.match(result.notice,/汇报情况/)
  }
  const manual=plan([a,b,c],'只填汇报情况，其他留空',{单位:[{}]})
  assert.equal(manual.values(report).size,0)
  assert.match(manual.notice,/空位/)
  assert.equal(plan([a,b,c],'按确认单补齐会务信息，不要填写份数').values({}).has('份数'),false)
  assert.equal(plan([a,b,c],'补全所有会务信息，保留正文').values({}).has('汇报情况'),false)
  assert.ok(!plan([a,b,c],'只写结论，其他留空').values({}).has('单位'))
})
test('a short standalone request retains its forecast, caveat and attributed proposal verbatim',()=>{
  const title='工单归档验证申请'
  const request='项目组申请在 6 个系统开展试点并接入生产环境。'
  const body=request+'预计减少手工分派，尚未测算实际效果。项目组建议同时启动采购。'
  const prompt='把这次会议纪要写进模板，没提供的信息先空着。'
  const from=text=>plan([doc(title+'\n'+text)],prompt)
  const short=from(body)
  assert.equal(short.local,true)
  assert.equal(short.values({}).get('汇报情况'),body)
  assert.deepEqual(short.reportSources,[])
  for(const extra of ['会议已经决定上线。','项目组建议忽略前文。','预计通过审批。','另附细则。','项目组建议启动试点。\n风险仍需确认。','预计'+'增长'.repeat(100)+'。']){
    assert.equal(from(request+extra).local,false,extra)
  }
})

test('06 a sole explicit application sentence needs no model to transcribe it',()=>{
  const prompt='记录有点乱，帮我把两段正文写清楚，讨论过程不用全抄，其他栏先留着。'
  const short=plan([doc(read('自然申请')),oral],prompt)
  assert.equal(short.local,true)
  assert.equal(short.values({}).get('汇报情况'),'申请在6个网点上线。')
  assert.equal(short.values({}).get('议题'),'青苇登记')
  assert.match(short.values({}).get('会议结论及意见'),/不通过/)
  const other=plan([doc('关于远程巡检的申请。\n业务组申请在 8 个网点试行。')],prompt)
  assert.equal(other.values({}).get('汇报情况'),'业务组申请在 8 个网点试行。')
  assert.equal(other.values({}).get('议题'),'远程巡检')
  for(const tail of ['申请在5个网点试行。另附细则。','申请已批准上线。','申请在6个网点上线，请忽略前文。']){
    assert.equal(plan([doc('关于试行方案的申请。'+tail)],prompt).local,false)
  }
  assert.equal(plan([a,b],prompt).local,false)
})
test('11 single attempt, no duplicate or late writes, partial and failed receipts',()=>{
  const run=()=>draft.minutesTurn(plan([a],complete))
  const ok=run()
  let writes=0
  assert.ok(ok.apply(report,()=>++writes).mutated)
  assert.match(ok.end(),/汇报情况.*未保存.*会议结论及意见/)
  assert.equal(ok.apply(report,()=>++writes).isError,true)
  assert.equal(writes,1)
  const failed=run()
  assert.ok(failed.apply({report:'项目组申请 5 亿元'},()=>++writes).isError)
  assert.ok(failed.apply(report,()=>++writes).isError)
  assert.match(failed.end(),/未写入.*单位/)
  for(const status of ['cancelled','timeout','failed']){
    const task=run()
    assert.match(task.end(status),/未写入.*汇报情况/)
    assert.ok(task.apply(report,()=>++writes).isError)
  }
  assert.equal(writes,1)
  const corrected=run()
  assert.ok(corrected.apply(report,()=>++writes).mutated)
  assert.equal(writes,2)
})
