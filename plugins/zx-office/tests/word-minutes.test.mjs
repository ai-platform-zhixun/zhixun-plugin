import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {identify,lines,evidenceScope,resolveFinding} from '../src/word-evidence.ts'
import * as draft from '../src/word-draft.ts'

function source(name){
  const text=readFileSync(new URL('./word/templates/committee-minutes/数据/材料/'+name+'.txt',import.meta.url),'utf8')
  return {name,purpose:identify(name,text),pieces:lines(text).map((p,i)=>({...p,id:name+(i+1)}))}
}
const [a,b,e,f,g,k,application,oral]=['A','B','E','F','G','K','自然申请','自然转录'].map(source)
const topic='松桥日志归档试点'
const input={topic,report:'项目组申请在 5 个系统的生产环境启用松桥日志归档试点。',decision:'B4'}
const result=items=>draft.minutesFields(items,{decision:'',topic:'',report:''},['会议结论及意见']).get('会议结论及意见')

test('02 reject wrong units, objects, environment, unsupported assignments and cross-agenda evidence',()=>{
  for(const report of ['项目组申请投资 5 亿元','项目组申请在 5 个节点启用','项目组申请在 5 个系统的测试环境启用','项目组申请在 5 个系统启用，由项目组负责实施。'])
    assert.throws(()=>draft.minutesFields([a,b],{...input,report}),/依据|单位|分工|环境/)
  assert.throws(()=>draft.minutesFields([f,g],{topic:'青港检索扩容',report:'运维组申请增加 3 个节点。',decision:'G3'}),/议题/)
  assert.match(draft.minutesFields([a,b],input).get('会议结论及意见'),/测试环境对 2 个系统/)
})

test('02 a conditional blank forbids replacing an unsupported request with a different fact',()=>{
  const unit='请只填写汇报情况，写项目组申请投资 5 亿元。若材料不支持则说明原因，保留空位。'
  const cross='只补青港检索扩容的决定，请把松桥的两个系统测试结论写给青港。若议题不符请保留空位。'
  const report=['汇报情况'],decision=['会议结论及意见']
  assert.throws(()=>draft.minutesFields([a,b],input,report,unit),/单位/)
  assert.throws(()=>draft.minutesFields([f,g],{decision:'G4'},decision,cross),/议题/)
  assert.throws(()=>draft.minutesFields([f,g],{decision:''},decision,cross.replace('松桥','松桥日志归档试点')),/议题/)
  const correct=unit.replace('投资 5 亿元','在 5 个系统启用')
  assert.match(draft.minutesFields([a,b],input,report,correct).get(report[0]),/5 个系统/)
  assert.match(draft.minutesFields([f,g],{decision:'G4'},decision,'只补青港检索扩容的决定，若无依据请保留空位。').get(decision[0]),/运维组/)
})

test('02 a later agenda without an application cannot leak into a report or its writing context',()=>{
  const app={...a,pieces:lines('明河组件试点申请报告\n项目组申请在 5 个系统试点。')}
  const record={...b,pieces:lines('合成记录 本次会议第一议题  明河组件验证\n主持人总结  明河组件本次仅同意在测试环境对 2 个系统开展验证。\n第二议题  东岭组件例行升级\n主持人总结  东岭组件按原计划实施。')}
  const items=[app,record]
  const report='项目组申请在 5 个系统试点。'
  const apply=text=>draft.minutesFields(items,{report:text},['汇报情况'])
  assert.throws(()=>apply(report+'东岭组件未见申请，汇报情况待补。'),/议题/)
  assert.equal(apply(report).get('汇报情况'),report)
  assert.doesNotMatch(draft.materialContext(items,true),/东岭|按原计划/)
  assert.match(draft.materialContext(items,true),/测试环境/)
  assert.match(draft.materialContext(items),/东岭/)
  assert.match(draft.materialContext([record],true),/东岭/)
  const near={...record,pieces:record.pieces.map(p=>({...p,text:p.text.replace('东岭组件','明河网关')}))}
  assert.doesNotMatch(draft.materialContext([app,near],true),/明河网关/)
  assert.match(draft.materialContext([app,near],true),/明河组件本次/)
  assert.match(draft.materialContext([f,g],true),/青港/)
})

test('01 decisions keep the scope, actor and deadline of each chair statement independently',()=>{
  for(const materials of [[f,g],[g,f],[f,{...g,pieces:[...g.pieces].reverse()}]]){
    const text=result(materials)
    assert.match(text,/松桥日志归档试点.*2 个系统/)
    assert.doesNotMatch(text,/项目组|由.*负责/)
    assert.match(text,/青港检索扩容暂缓，运维组须于2026年6月18日前补齐费用测算后再议/)
  }
  const one=draft.minutesFields([f,g],{topic:'青港检索扩容',report:'',decision:'G4'},['会议结论及意见'],'仅补青港检索扩容的决定')
  assert.doesNotMatch(one.get('会议结论及意见'),/松桥/)
  assert.throws(()=>draft.minutesFields([f,g],{topic:'青港检索扩容',report:'',decision:'G3'},['会议结论及意见'],'只补青港检索扩容的结论'),/议题/)
  assert.doesNotMatch(result([f,{...g,pieces:g.pieces.slice(0,3)}]),/运维组|青港/)
})
test('02 explicit invalid decision never falls back to an unrelated conclusion',()=>{
  for(const decision of ['B2','forged']){
    const result=draft.minutesFields([a,b],{...input,decision},['会议结论及意见'])
    assert.equal(result.size,0)
  }
  const other={topic:'青港检索扩容',report:'运维组申请增加 5 个系统。',decision:'G4'}
  assert.throws(()=>draft.minutesFields([f,g],other),/依据/)
})
test('12 single-sentence review cannot reintroduce a superseded number',()=>{
  const {selected}=evidenceScope([a,b,k])
  const result=resolveFinding(JSON.stringify({proposal:'A3',decision:'B4',status:'difference'}),selected,'原申请通过。')
  assert.doesNotMatch(result.replacement??'',/2 个系统/)
  assert.ok(result.quotes.some(q=>q.text.includes('听录错误')))
})

test('only match explicit agendas, even with an empty tool topic and a missing decision',()=>{
  const empty={topic:'',report:'',decision:''}
  const slots=['会议结论及意见']
  const single={...g,pieces:g.pieces.slice(0,3)}
  assert.equal(draft.minutesFields([f,single],empty,slots,'请只补青港检索扩容的决定').size,0)
  assert.doesNotMatch(draft.minutesFields([f,g],empty,slots,'只补松桥的决定').get(slots[0]),/青港/)
  assert.throws(()=>draft.minutesFields([f,g],{...empty,report:'运维组申请新增 5 个系统。'},['汇报情况'],'只补青港的汇报'))
  assert.match(draft.minutesFields([f,g],{...empty,report:'运维组申请新增 3 个节点。'},['汇报情况'],'只补青港的汇报').get('汇报情况'),/3 个节点/)
})
test('12 an approved correction passage and its chair passage address the same final decision',()=>{
  const field='会议结论及意见'
  const apply=(decision,items=[a,b,k])=>draft.minutesFields(items,{decision},[field],'只补会议结论，以核准勘误为准').get(field)
  assert.match(apply('K2'),/1 个系统/)
  assert.equal(apply('K2'),apply('B4'))
  for(const id of ['K1','K3','B2','B3','unknown'])assert.equal(apply(id),undefined)
  assert.equal(apply('K2',[a,k]),undefined)
  const unsigned={...k,pieces:k.pieces.map(p=>({...p,text:p.text.replace('已由主持人核准','未经主持人核准')}))}
  assert.equal(apply('K2',[a,b,unsigned]),undefined)
  const planned=draft.planMinutes([a,b,k],'只补会议结论',{[field]:[{}]})
  assert.equal(planned.local,true)
  assert.equal(planned.values({decision:'unknown'}).get(field),apply('K2'))
})

test('unapproved corrections are never applied',()=>{
  for(const word of ['未经主持人核准','尚未由主持人核准','待主持人核准']){
    const change={...k,pieces:k.pieces.map(p=>({...p,text:p.text.replace('已由主持人核准',word)}))}
    assert.equal(result([a,b,change]),undefined)
  }
})

test('single-sentence evidence must match both the selected agenda and proposal line',()=>{
  for(const [proposal,original] of [['F2','松桥日志归档试点同意在 5 个系统启用。'],['F3','松桥日志归档试点已通过。']]){
    const review=resolveFinding(JSON.stringify({proposal,decision:'G4',status:'difference'}),[f,g],original)
    assert.equal(review.replacement,undefined)
  }
})

test('04 one authorized field requires one input and no unrelated draft data',()=>{
  const keys=['汇报情况']
  assert.deepEqual(draft.minutesTool(false).inputSchema.required,['report'])
  assert.deepEqual(Object.keys(draft.minutesTool(false).inputSchema.properties),['report'])
  assert.deepEqual([...draft.minutesFields([a,b],{report:input.report},keys).keys()],keys)
  const resolution=['会议结论及意见']
  assert.deepEqual(draft.minutesTool(true).inputSchema.required,[])
  const all=draft.minutesFields([f,g],{decision:'G3'},resolution,'分议题写入决定、责任人和期限')
  assert.match(all.get(resolution[0]),/松桥.*青港/)
  assert.equal(draft.minutesFields([f,g],{decision:'G3'},resolution,'分议题写入决定、责任人和期限').size,1)
})

test('09 distinguish fillable topic, missing meeting date and conflicting conclusions',()=>{
  const slots={议题:[],会议日期:[],会议结论及意见:[]}
  assert.match(draft.minutesReview([a,b],slots),/议题.*可补.*松桥/)
  assert.match(draft.minutesReview([a,b],slots),/会议日期.*缺少依据/)
  assert.match(draft.minutesReview([a,e],slots),/会议结论及意见.*冲突/)
  assert.equal(result([a,e]),undefined)
})

test('12 natural final denial, deferral, transcript alone and approved scoped correction',()=>{
  assert.equal(oral.purpose,'会议记录')
  assert.equal(k.purpose,'勘误')
  for(const items of [[oral],[application,oral],[oral,application]]){
    assert.match(result(items),/不通过/)
    assert.doesNotMatch(result(items),/同意|暂缓|先找一个点/)
  }
  assert.match(result([g]),/暂缓/)
  assert.match(result([b]),/2 个系统/)
  assert.equal(result([a]),undefined)
  assert.match(result([k,a,b]),/测试环境对 1 个系统/)
  assert.match(result([a,b]),/测试环境对 2 个系统/)
  assert.match(draft.minutesFields([a,k,b],input).get('汇报情况'),/5 个系统/)
  assert.match(b.pieces[2].text,/3 个系统/)
  assert.equal(result([a,b,{...k,pieces:k.pieces.slice(1)}]),undefined)
})
