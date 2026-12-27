import test from 'node:test'
import assert from 'node:assert/strict'
import { liveReading, readingReport, exampleReading } from '../src/executive-reading.ts'
import { scopeAnswer, scopeRelease } from '../src/scope-insights.ts'
import { signalsFor } from '../src/insight-signals.ts'
import { insightReport } from '../src/insight-page.ts'
import { generateInsightPlot } from '../src/insight-generation.ts'
import { review360 } from '../src/review360.ts'

const month=(m,days,hours)=>({月份:'2026-'+m,工作日:days,工时:hours,休假:0,出差次数:0})
const base={release:scopeRelease,date:'2026-12-19',tags:[],units:[{label:'飞创公司'}],depts:[{label:'交易产品一部'}]}
const team={...base,count:3,path:[0,0],org:[{现岗不足三年人数:1},{快照次日至次年末计划轮岗人数:2},{}],
  facts:{months:[month(11,60,480)],rotation:[{计划:1,已定:0,部门:'交易产品一部'},{计划:1,已定:1}],
    coverage:[{人数:3,男:1,女:2,党员:1,硕士:1,博士:0,青年:1,本月高负荷:1,现岗未满三年:1,资深转岗:1}],
    directoryWork:['试运行','在推进','已验收'].map((进度,i)=>({进度,工号:'ID'+i,事项:i?'委托确认':'撤单提示',贡献:'核对返回结果'}))}}
const worker={...base,count:1,path:[],person:{
  基本信息:{姓名:'样本',单位:'飞创公司',工号:'sample',登记岗位:'开发工程师',现岗整月:18,司龄整月:18,加入公司日期:'2025-06-01'},
  成就信息:{个人贡献:[{事项:'撤单提示',日期:'2026-11-25',分工:'参与人',进展:'试运行',个人贡献:'核对返回结果',跟进:'检查是否重复提交',带队:0}]},
  关键历练:{},能力素质:{}},facts:{months:[month(11,20,172),month(10,20,171),month('09',20,169)],
    insightEmployeeBenchmarks:[{月份:'2026-11',参照人数:12,部门个人中位数:125}],annual:[{年度:2025,等级:'良好',分数:86}]}}

test('部门按人拆开进度，轮岗和高负荷都能在首页核对，排序不改变判断',()=>{
  const r=liveReading(team,'交易产品一部')
  assert.match(r.lead[1].text,/轮岗 2 人.*1 人.*接手/)
  assert.match(r.lead[2].text,/1 人.*试运行.*1 人.*推进/)
  assert.match(r.lead[3].text,/1 人.*8.5 小时/)
  assert.ok(r.lead.every(row=>row.title.length<=10))
  assert.ok(r.tags.includes('2人待跟进'))
  assert.equal(r.lead[2].text,liveReading({...team,facts:{...team.facts,directoryWork:[...team.facts.directoryWork].reverse()}},r.name).lead[2].text)
  assert.match(scopeAnswer(r,'哪些工作需要跟进？'),/撤单提示.*委托确认/)
  assert.match(scopeAnswer(r,'哪些工作需要跟进？'),/试运行|在推进/)
  assert.match(scopeAnswer(r,'轮岗后还有多少人需要安排接手？'),/1 人尚未明确接手人/)
  assert.doesNotMatch(readingReport(r,true),/本月高负荷|待跟进2项|尚待完成/)
})

test('重复进入固定员工不向原始证据追加资料，明确未带队时不展示下级',()=>{
  const x={...worker,person:{...worker.person,基本信息:{...worker.person.基本信息,姓名:'高帆',部门:'信息科技二部',单位:'集团本部',最高学位:'工学学士',专业:'计算机科学'}}}
  const before=exampleReading('staff-gao').dimensions[0].proof.slice()
  for(let k=0;k<3;k++)exampleReading('staff-gao',false,x)
  assert.deepEqual(exampleReading('staff-gao').dimensions[0].proof,before)
  const assigned={...worker,person:{...worker.person,成就信息:{个人贡献:[{分工:'牵头人',带队:0}]}}}
  assert.equal(review360(assigned).groups.length,2)
  const part=liveReading({...worker,facts:{...worker.facts,months:[month(11,2,18),month(10,20,175)]}},'样本')
  assert.doesNotMatch(part.lead.at(-1).text,/饱和度|高负荷/)
  assert.doesNotMatch(insightReport({...worker,facts:{months:[month(11,2,18),month(10,20,175)]}},'工作投入',true).lines.join(''),/10 月有效工时/)
})

test('个人高负荷与低于同事中位数可以同时成立，不把相对低标为风险',()=>{
  const r=liveReading(worker,'样本')
  const tags=signalsFor(r)
  assert.ok(tags.some(s=>s.label==='11月高负荷'&&s.meaning==='关注'))
  assert.ok(r.lead[4].text.includes('低于同部门其他员工中位数'))
  assert.ok(!tags.some(s=>s.label==='连续高负荷'))
  assert.doesNotMatch(readingReport(r,true),/当前范围没有足够的记录|本月无出差|担任参与人/)
  assert.match(r.lead[3].text,/2025 年考核.*2026 年 11 月/)
  assert.match(scopeAnswer(r,'哪些工作需要跟进？'),/检查是否重复提交/)
  assert.doesNotMatch(r.dimensions[3].proof.join(''),/当前范围没有足够的记录/)
  assert.ok(tags.some(s=>s.label===r.employee.performance.tag))
})

test('不足十天的工时不进入员工比较、增量图和分析报告',()=>{
  const x={...worker,facts:{months:[month(11,2,18),month(10,5,42)]}}
  assert.equal(generateInsightPlot(x,'样本','工作投入',true,'工时为什么变化？'),undefined)
  const report=insightReport(x,'工作投入',true)
  assert.equal(report.cards.length,0)
  assert.match(report.notice,/10 个有效工作日/)
  const r=liveReading(x,'样本')
  assert.match(scopeAnswer(r,'工时为什么变化？'),/2 个有效工作日/)
  assert.doesNotMatch(readingReport(r,true),/饱和度.*%|高负荷/)
})

test('无带队记录的专业员工不补下级评价，汇报不能只按姓名命中其他人的档案',()=>{
  const x={...worker,person:{...worker.person,成就信息:{}},date:'2026-11-30'}
  assert.deepEqual(review360(x).groups.map(g=>g.label),['上级','同级'])
  const local=liveReading(x,'高帆')
  assert.doesNotMatch(readingReport(local,true),/演练|兼岗时间冲突|值守/)
  assert.match(readingReport(exampleReading('staff-gao'),true),/演练/)
})
