import assert from 'node:assert/strict'
import test from 'node:test'
import {employeeEvidence} from '../src/employee-evidence.ts'
import {exampleReading,liveReading,readingReport} from '../src/executive-reading.ts'
import {answerFor,assessment,evidenceReport} from '../src/reading-basis.ts'

const annual = [[2023,'良好',81.8],[2024,'良好',86.7],[2025,'优秀',92.3]].map(([年度,等级,分数])=>({年度,等级,分数}))
function profile(){
  return {date:'2026-11-30',path:[],person:{
    基本信息:{登记岗位:'运行工程师兼演练协调人',最高学历:'硕士',最高学位:'工商管理硕士',最高学历院校:'东北财经大学',专业:'工商管理',
      加入公司日期:'2016-03-31',现岗整月:80,司龄整月:128,教育经历:[
        {学校:'大连海事大学',专业:'网络工程',学历:'本科',学位:'工学学士',截至:'2011-07-10'},
        {学校:'东北财经大学',专业:'工商管理',学历:'硕士',学位:'工商管理硕士',截至:'2018-12-25'}]},
    关键历练:{任职详情:[{岗位:'运行工程师兼演练协调人',开始:'2020-03-10',任职类型:'主要任职'}]},
    能力素质:{资格:[{资格名称:'工程师'}]},
    成就信息:{奖惩明细:[{类型:'奖励',撤销:'N',日期:'2025-03-12'},{类型:'奖励',撤销:'Y',日期:'2026-03-12'}]},
    工作投入:{}
  },facts:{profile:[{现岗起始:'2020-03-10'}],annual:annual.map(row=>({...row})),courses:[{日期:'2026-10-21',课程:'告警分析',学时:3}]}}
}

test('头像下、两档阅读、改写、依据、追问和汇报共用同一份员工证据',()=>{
  const x=profile()
  for(const alternate of [false,true]){
    const r=exampleReading('staff-gao',alternate,x)
    assert.equal(r.lead.length,5)
    assert.match(r.tags.join(),/工商管理硕士/)
    assert.match(r.tags.join(),/2025年优秀/)
    assert.match(r.tags.join(),/加班逐月增加/)
    for(const p of r.lead)assert.ok(r.tags.includes(p.tag)&&r.dimensions[p.index].tags.includes(p.tag))
    assert.match(r.dimensions[0].summary,/网络工程.*工商管理硕士/)
    assert.match(r.dimensions[3].summary,/良好.*良好.*优秀/)
    assert.match(r.dimensions[4].summary,/145.2%/)
    assert.match(assessment('staff-gao',2,r).records.flat().join(),/工程师.*告警分析/)
    assert.match(answerFor(r,0,'近三年绩效如何变化？').join(),/81.8.*86.7.*92.3/)
    assert.match(answerFor(r,4,'学历和专业背景是什么？').join(),/大连海事大学.*东北财经大学/)
    assert.match(evidenceReport('staff-gao',r,'考核与360').lines.join(),/92.3/)
    assert.match(readingReport(r,true),/2025.*92.3/)
    assert.match(readingReport(r,false),/良好.*优秀/)
  }
  const standard=liveReading(x,'普通员工',undefined)
  assert.match(standard.dimensions[3].summary,/良好.*良好.*优秀/)
  assert.match(standard.dimensions[0].summary,/网络工程/)
  assert.equal(employeeEvidence(x).honors.length,1)
  assert.deepEqual(x.facts.annual,annual)
})

test('晋升后的首次带队、连续优秀、获奖和分角色反馈可分别核对',()=>{
  const x=profile()
  x.facts.annual=[90.8,92.4,94.1].map((分数,i)=>({年度:2023+i,等级:'优秀',分数}))
  x.person.成就信息.奖惩明细=[{类型:'奖励',撤销:'N',日期:'2025-12-19',名称:'设备巡检自动化',等级:'技术创新奖'}]
  x.person.能力素质.分角色反馈=[
    {角色:'同级',人数:4,肯定:'逐台检查减少遗漏',建议:'提前划分验收职责'},
    {角色:'上级',人数:3,肯定:'分批落实',建议:'先主持恢复演练'}]
  for(const alternate of [false,true]){
    const r=exampleReading('staff-mu',alternate,x)
    assert.match(r.tags.join(),/连续三年优秀/)
    assert.match(r.dimensions[1].summary,/年度晋升/)
    assert.match(r.dimensions[3].tags.join(),/技术创新奖/)
    assert.match(answerFor(r,3,'360 反馈').join(),/同级 4 人.*上级 3 人/s)
    assert.match(readingReport(r,true),/先主持恢复演练/)
  }
})
test('历年考核区分岗位、首年、缺年、同年冲突、跨制度和缺分',()=>{
  const x=profile()
  x.facts.profile[0].现岗起始='2026-07-01'
  assert.match(employeeEvidence(x).performance.summary,/到任前|上任前|现岗之前|任现岗前/)
  x.facts.annual[0].等级='优秀'
  assert.match(employeeEvidence(x).performance.tag,/三年两优/)
  x.facts.annual[1].等级='优秀'
  assert.match(employeeEvidence(x).performance.tag,/三年优秀/)
  x.facts.annual[1].方案='其他'
  x.facts.annual[2].方案='年度'
  assert.doesNotMatch(employeeEvidence(x).performance.tag,/三年/)
  x.facts.annual.splice(1,1)
  assert.doesNotMatch(employeeEvidence(x).performance.tag,/连续|三年/)
  x.facts.annual.push({年度:2025,等级:'称职',分数:77})
  assert.doesNotMatch(employeeEvidence(x).performance.tag,/优秀/)
  x.facts.annual=[{年度:2025,等级:'称职',分数:null}]
  assert.doesNotMatch(employeeEvidence(x).performance.summary,/0 分/)
  x.person.基本信息.加入公司日期='2026-11-02'
  x.person.关键历练.任职详情=[]
  x.facts.profile[0].现岗起始='2026-11-02'
  const newHire=employeeEvidence(x)
  assert.equal(newHire.performance.rows.length,0)
  assert.match(newHire.performance.summary,/首年|首个/)
  assert.doesNotMatch(newHire.performance.summary,/称职|优秀|低绩效/)
})
