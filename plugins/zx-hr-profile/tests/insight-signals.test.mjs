import test from 'node:test'
import assert from 'node:assert/strict'
import {exampleReading, examples} from '../src/executive-reading.ts'
import {signalFor, signalsFor} from '../src/insight-signals.ts'
import {topicPage} from '../src/dimension-topics.ts'
import {managementBrief} from '../src/management-brief.ts'
import {readingReport} from '../src/executive-reading.ts'
import {assessment} from '../src/reading-basis.ts'

test('领导读到的判断、追问、依据和汇报明确责任人，不使用员工自述',()=>{
  const self=/本人|我的(?:工时|饱和度|工作|绩效)|请你|我负责|我承担|请选一项|画像摘录/
  for(const {id} of examples){
    for(const alternate of [false,true]){
      const r=exampleReading(id,alternate)
      const names=[...r.lead,...r.questions,readingReport(r,true),readingReport(r,false)]
      for(const [index,d] of r.dimensions.entries()){
        const page=topicPage(id,index,r)
        names.push(d,managementBrief(id,index,r),page.topics,assessment(id,index,r),signalsFor(r,id,d.tags))
      }
      for(const item of names){
        const line=JSON.stringify(item)
        const pos=line.search(self)
        assert.equal(pos,-1,id+' '+line.slice(Math.max(0,pos-15),pos+40))
      }
    }
  }
})

test('同一事项按主体与规则取色，预警不会被六条上限隐藏',()=>{
  const group=exampleReading('group'),dept=exampleReading('dept'),gao=exampleReading('staff-gao')
  const tag=(r,id,label)=>signalFor(r,id,label)
  assert.equal(tag(group,'group','两项延期').meaning,'预警')
  assert.equal(tag(group,'group','研发交付提速').meaning,'达标')
  assert.equal(tag(group,'group','业务技术为主').meaning,'事实')
  assert.equal(tag(dept,'dept','3人持续高负荷').meaning,'关注')
  assert.equal(tag(dept,'dept','灾备接替待验证').meaning,'关注')
  const alert=tag(gao,'staff-gao','连续高负荷'),trend=tag(gao,'staff-gao','加班逐月增加')
  assert.equal(alert.meaning,'预警')
  assert.equal(trend.meaning,'关注')
  assert.match(alert.rule,/8\.5/)
  assert.match(trend.fact,/32.*35.*38/)
  assert.notEqual(trend.fact,alert.fact)
  assert.equal(tag(gao,'staff-gao','未登记的优秀项目延期').meaning,'事实')
  assert.equal(tag(gao,'staff-zhang','连续高负荷').meaning,'事实')
  assert.equal(signalFor(gao,undefined,'连续高负荷').meaning,'事实')
  for(const {id} of examples){
    for(const alt of [false,true]){
      const r=exampleReading(id,alt)
      const top=signalsFor(r,id)
      for(const d of r.dimensions){
        const section=signalsFor(r,id,d.tags)
        assert.ok(section.length)
        assert.equal(new Set(section.map(t=>t.key)).size,section.length)
        for(const t of section){
          assert.ok(t.rule&&t.source&&t.period&&t.fact&&t.subject===r.name,t.label)
          if(t.meaning==='预警')assert.ok(top.some(a=>a.key===t.key),id+t.label)
          if(top.some(a=>a.key===t.key))assert.equal(top.find(a=>a.key===t.key).meaning,t.meaning)
        }
      }
    }
  }
})

test('九维判断和全面解读不在正文展示计算口径或操作教程',()=>{
  let count=0
  for(const {id} of examples){
    const r=exampleReading(id)
    for(const [i,d] of r.dimensions.entries()){
      const brief=managementBrief(id,i,r)
      const page=topicPage(id,i,r)
      const texts=[brief.title,brief.analysis,brief.advice,...page.topics.flatMap(t=>[t.insight,t.context])]
      for(const v of texts){
        assert.ok(v&&v.trim().length>4,id+d.name+' '+v)
        assert.doesNotMatch(v,/分母|÷|× 7|仅为|不作连续判断|字段|口径|未提及|均按|画像摘录|undefined|NaN/)
      }
      count++
    }
  }
  assert.equal(count,43)
  assert.match(managementBrief('group',2,exampleReading('group')).title,/16 项.*采纳.*11 项未获奖/)
  assert.match(managementBrief('dept',1,exampleReading('dept')).title,/接替|交接|退休/)
  assert.match(managementBrief('staff-gao',4,exampleReading('staff-gao')).title,/加班|替班/)
})
