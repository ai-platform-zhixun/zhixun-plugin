import assert from 'node:assert/strict'
import test from 'node:test'
import {examples,exampleReading,readingReport,recommendedQuestions} from '../src/executive-reading.ts'
import {monthly,units} from '../src/reading-examples.ts'
import {assessment,answerFor,evidenceReport,period,work,travel,absence} from '../src/reading-basis.ts'
test('集团按连续三年和新人入职后至少一次统计两档绩效，保留部门考核',()=>{
  for(const alternate of [false,true]){
    const r=exampleReading('group',alternate)
    const d=r.dimensions[2],a=assessment('group',2,r)
    assert.doesNotMatch(JSON.stringify([r,a,readingReport(r,true)]),/年度优秀组织数|三家连续优秀|3个组织连续优秀|20 个考核对象|5 → 6 → 6|组织考核|骨干带队|首次带队|首次牵头/)
    assert.ok(d.tags.slice(0,6).includes('连续优秀51人'))
    assert.ok(d.tags.slice(0,6).includes('优秀新人6人'))
    assert.match(d.summary,/558 人.*51 人.*23 人.*6 人/)
    assert.match(a.records.flat().join(' '),/1,396 人.*51 人.*558 人.*42 人.*31 人.*6 人.*23 人.*11 人/)
    for(const full of [false,true])assert.match(readingReport(r,full),/558 人[\s\S]*51 人[\s\S]*23 人[\s\S]*6 人/)
  }
  assert.match(readingReport(exampleReading('dept'),true),/连续两年优秀/)
})

test('全集团推荐追问以管理问题为主，四维均有可回答的问题，保留机构自由提问',()=>{
  const r=exampleReading('group')
  const shown=recommendedQuestions('group',r)
  assert.deepEqual(shown.slice(0,4),['两项延期是否需要增派人手？','哪些岗位需要提前交接？','连续优秀和优秀新人各有多少？','哪些岗位应优先获得人员支持？'])
  assert.equal(new Set(shown).size,shown.length)
  assert.doesNotMatch(shown.join(' '),/飞创|飞泰|物业|商务运营|研究中心/)
  const answers=shown.map(q=>{
    const answer=r.questions.find(([t])=>t===q)?.[1]
    assert.ok(answer&&answer.length>24,q)
    assert.deepEqual(answerFor(r,0,q),[answer])
    return answer
  })
  for(const [i,test] of [/暂不支持增员.*复测.*补访/,/3 月轮岗.*6 月退休/,/558 人.*51 人.*23 人.*6 人.*11 人/,/洗车场.*2 人.*运营部主管.*1 人/].entries())assert.match(answers[i],test)
  for(const i of [0,1,2,3]){
    const list=recommendedQuestions('group',r,i)
    assert.ok(list.length&&list.every(q=>shown.includes(q)))
  }
  assert.match(answerFor(r,2,'飞泰对外合同增长来自哪里？')[0],/540 万元/)
  const dept=exampleReading('dept')
  assert.deepEqual(recommendedQuestions('dept',dept),dept.questions.map(([q])=>q))
})

test('同一期间覆盖九名对象、43 份维度分析，每条判断及其改写都有对应特征和证据',()=>{
  let count=0
  for(const {id} of examples)for(const alternate of [false,true]){
    const r=exampleReading(id,alternate)
    assert.equal(r.date,period)
    for(const tag of r.tags)assert.ok(r.dimensions.some(d=>d.tags.includes(tag)),id+tag)
    for(const c of evidenceReport(id,r,'全景').charts){
      const months=c.details.slice(0,c.series.length).map(line=>Number(line.slice(5,7)))
      assert.deepEqual(months,work(id).map(m=>m.month))
    }
    for(const p of r.lead){
      const d=r.dimensions[p.index]
      assert.ok(p.tag && r.tags.includes(p.tag) && d.tags.includes(p.tag),id+p.title)
      assert.ok(d.proof.length)
    }
    for(const [i,d] of r.dimensions.entries()){
      const a=assessment(id,i)
      assert.ok(a.records.length>=2 && a.source && a.question && a.limit,id+d.name)
      assert.ok(a.records.every(row=>row.length===3 && row.every(Boolean)))
      assert.ok(d.tags.length>=2)
      if(i===2&&r.skills){
        assert.deepEqual(a.records.map(row=>row[0]),r.skills.map(row=>row[0]))
        assert.equal(new Set(a.records.map(row=>row[2])).size,r.skills.length)
        assert.ok(a.records.every(row=>row[2].length>=6))
      }
      if(!alternate)count++
    }
    const report=readingReport(r,true)
    assert.doesNotMatch(report,/演示|样稿|模拟数据|2026-12-19|NaN|undefined|年度年度/)
    const last=r.dimensions.at(-1)
    const w=work(id)
    assert.match(last.proof.join(''),new RegExp(w.at(-1).rate.toFixed(1)+'%'))
    for(const m of w)assert.equal(m.rate,Number((m.hours/m.days/7*100).toFixed(1)))
    if(r.trend)assert.deepEqual(r.trend.filter(n=>n!=null),w.map(m=>m.rate))
    if(r.effort)assert.equal(r.effort.reduce((sum,x)=>sum+x[1],0),100)
  }
  assert.equal(count,43)
})
test('组织人数、验收、差旅、休假与个人加班可以逐层复算',()=>{
  assert.equal(units.reduce((n,u)=>n+u.staff,0),1532)
  assert.equal(units.reduce((n,u)=>n+u.done,0),36)
  assert.equal(travel.group.reduce((n,row)=>n+row[1],0),287)
  assert.equal(absence.group.reduce((n,row)=>n+row[1],0),864)
  for(const id of ['group','dept']){
    for(const s of monthly[id].filter(v=>v.added)){
      for(let i=1;i<12;i++)assert.equal(s.values[i-1]+s.added[i]-s.left[i],s.values[i],id+s.label+i)
    }
    assert.deepEqual(monthly[id].find(s=>s.label==='饱和度').values.slice(-3),work(id).map(m=>m.rate))
  }
  const g=exampleReading('staff-gao')
  assert.ok(g.tags.includes('加班逐月增加'))
  assert.match(answerFor(g,4,'加班趋势').join(''),/32.*35.*38/s)
  assert.equal(work('staff-gao').at(-1).rate,145.2)
  assert.ok(!exampleReading('staff-li').tags.includes('加班逐月增加'))
  assert.equal(work('staff-zhang').length,1)
})
