import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'
import { readPersonality } from '../src/employee-personality.ts'
import { readEmployee } from '../src/employee-reading.ts'

const profile = (values) => readPersonality([{
  版本:'BF5-D1', 来源:'性格测评', 测评日:'2026-12-01',
  ...Object.fromEntries(['外向性','宜人性','尽责性','情绪稳定性','开放性'].map((k,i)=>[k,values[i]]))
}], '2026-12-28')

test('性格标签照录报告等级，五因素高低、指标分值不参与重新划档',()=>{
  const report=['责任感','自信','自觉自律','积极主动','坚韧不拔','合作精神','沟通意识','严谨细致','创新精神','内归因']
    .map((指标,i)=>({指标,测评日:'2026-11-20',版本:'WORK10-D1',来源:'性格测评',得分:'6',
      等级:i===0?'优势':i===2?'待发展':'中等',释义:i===0?'勇于担当':'个性特质说明'}))
  const read=rows=>readPersonality([], '2026-12-28',rows)
  const p=read(report)
  assert.deepEqual(p.positive.map(t=>t.title),['责任感'])
  assert.equal(p.positive[0].description,'勇于担当')
  assert.deepEqual(p.cautions.map(t=>t.title),['自觉自律'])
  assert.equal(p.positive[0].label,'勇于担当')
  assert.equal(p.cautions[0].label,'自我约束不足')
  assert.match(p.brief,/勇于担当.*自我约束不足/)
  assert.doesNotMatch(p.brief,/责任感|自觉自律/)
  assert.equal(p.axes.length,10)
  assert.doesNotMatch(p.brief,/创新精神/)
  for(const changed of [{等级:'好'},{得分:'10'},{测评日:'2027-01-01'},{指标:'学习能力'},{指标:'自信'},{释义:''}]){
    assert.equal(read([{...report[0],...changed},...report.slice(1)]),undefined)
  }
  assert.equal(read(report.slice(1)),undefined)
  assert.equal(profile([4.2,2.2,4.4,2,4.7]).positive.length,0)
  assert.equal(profile([4.2,2.2,4.4,2,4.7]).cautions.length,0)
  assert.equal(profile([4,2,3,6,1]),undefined)
})

test('部门与公司只提供匿名同口径参照，区分未到岗和可比期，首屏摘要不沿用流程语言',{
  skip:process.env.HR_VERIFY_LEADER!=='1'
},async()=>{
  let api
  apply({effect:f=>f(),get:()=>({fetch:{register:r=>{api=r;return ()=>{}}}})})
  const read=async body=>{
    const response=await api.fetch(new Request('http://localhost'+api.path,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)}))
    assert.equal(response.status,200)
    return response.json()
  }
  const {directory,catalog,date}=await read({path:[]})
  const team=directory.filter(m=>m.department==='智能产品部'&&m.unit==='飞创公司')
  assert.equal(team.length,22)
  const portraits=new Set()
  for(const member of team){
    const {profile:p}=await read({employee:member.id})
    const x=readEmployee({member,profile:p,directory,catalog,when:date})
    const b=x.overview
    const file=x.archive.file
    assert.ok(file.study.length&&file.posts.length&&file.gender&&x.archive.age>=18)
    assert.equal(file.posts.at(-1)[2],member.department)
    assert.equal(file.posts.at(-1)[3],member.job)
    if(process.env.HR_VERIFY_FILE==='1'){
      assert.equal(x.cards.traits?.count,22)
      assert.equal(x.cards.report?.aptitude.length,4)
      assert.equal(x.cards.report?.values.length,6)
      if(member.specialty==='智能会议应用'){
        assert.equal(x.cards.load?.count,20)
        assert.equal(x.cards.checkout,'18:14')
        assert.equal(x.cards.days,229)
        assert.equal(x.cards.vacation,8)
        assert.equal(x.cards.engagement?.score,3.21)
        assert.equal(x.cards.engagement?.rank.count,20)
        assert.equal(x.matchedSkills.matched,2)
      }
      assert.ok(Number.isInteger(file.portrait)&&file.portrait>=0&&file.portrait<24)
      assert.equal(portraits.has(file.portrait),false)
      portraits.add(file.portrait)
      assert.ok(file.ethnicity&&file.origin&&file.affiliation)
      assert.ok(b.external.every(r=>file.employers[r.start]))
    }
    assert.ok(x.brief.length>10&&x.brief.length<=115)
    assert.doesNotMatch(x.brief,/男|女|籍贯|民族|政治面貌|群众|党员|出生|岁|主责|复验|待办/)
    const masked=structuredClone(p)
    masked.employeeContext.file={...file,birth:'1968-12',gender:'不同',ethnicity:'不同',origin:'不同',affiliation:'不同'}
    const altered=readEmployee({member,profile:masked,directory,catalog,when:date})
    assert.equal(altered.brief,x.brief)
    assert.deepEqual(altered.performance,x.performance)
    assert.equal(x.personality.axes.length,10)
    assert.ok([...x.personality.positive,...x.personality.cautions].every(t=>t.basis&&t.description))
    assert.ok(b.journey.length>=2)
    assert.ok(b.journey[0].when.includes('20')||b.journey[0].when.includes('19'))
    assert.ok(b.journey.at(-1).when.includes('至今'))
    assert.ok(b.skills.every(s=>x.skills.some(i=>i.name===s.name&&i.level===s.level)))
    assert.doesNotMatch(b.conclusion,/牵头|复验|主责|主持|台账|授权范围|主办|审批|确认单|待办/)
    assert.doesNotMatch(JSON.stringify(p),/模拟自评|待核/)
    assert.doesNotMatch(JSON.stringify(p.employeeContext),/E11-|E21-|E32-/)
    assert.ok(b.skills.every(r=>r.company.count>=r.team.count && (r.team.count>=5||r.team.value==null)))
    if(member.specialty==='智能会议应用'){
      const skill=b.skills.find(s=>s.name==='React')
      assert.equal(skill.level,'精通')
      assert.equal(skill.team.count,3)
      assert.equal(skill.company.count,13)
      assert.equal(b.work.leave,8)
      assert.equal(b.work.trips,1)
      assert.equal(b.work.days,3)
      assert.equal(b.work.rate,123.1)
      assert.equal(b.ratings.find(r=>r.name==='协作推进').own,2.7)
    }
    if(member.specialty==='智能会议产品设计'){
      assert.equal(b.work,undefined)
      assert.equal(b.ratings.length,0)
    }
  }
  const protectedMember=directory.find(m=>m.record)
  if(protectedMember)assert.equal((await read({employee:protectedMember.id})).profile.employeeContext,undefined)
})
