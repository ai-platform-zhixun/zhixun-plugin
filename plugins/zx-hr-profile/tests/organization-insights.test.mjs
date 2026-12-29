import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'

test('V2 leadership cards keep periods, roles and concurrent assignments separate', {
  skip: process.env.HR_VERIFY_V2 !== '1',
}, async () => {
  let api
  apply({effect:f=>f(),get:()=>({fetch:{register:r=>{api=r;return ()=>{}}}})})
  const load=async path=>{
    const res=await api.fetch(new Request('http://localhost'+api.path,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({path,tags:[]})}))
    assert.equal(res.status,200)
    return res.json()
  }
  const group=await load([])
  const member=group.directory.find(m=>m.unit==='飞创公司'&&m.department==='智能产品部')
  const {profile}=await load(member.path)
  assert.ok(profile.insights,'The organization needs three recent, scoped assessments')
  const {team,work,run}=profile.insights
  const scoped=['ce7cb0ef1b48eb1ed2482dfbee6f5379','79464dda8c9ab20aa9c7c30b6e8c4821'].includes(group.revision)
  const annual=!!work.annual
  const book=group.edition==='local'
  const focus=group.directory.some(m=>m.unit==='飞创公司'&&m.department==='质控部')
  if(process.env.HR_VERIFY_FOCUS==='1')assert.ok(focus)
  const exchange=book||['6afb36823f03c7921d0f060f0cee5aa8','00e8ea128e21159cac813b9c0386ed2f'].includes(group.revision)
  const planned=profile.sections[0].tables.some(t=>t.title==='岗位职责')
  const monthly=planned||group.revision==="dc3251a4ac46c53082b944761cb57ace"
  assert.equal(team.last,20)
  const newlyFormed=member.rotated!==undefined
  assert.equal(team.year,newlyFormed?null:annual?20:monthly?19:20)
  if(newlyFormed){
    assert.equal(team.formed,'2026-01-01')
    assert.deepEqual(team.rotations,[{origin:'数据产品部',count:18}])
    const company=(await load(member.path.slice(0,1))).profile.insights
    assert.equal(company.team.year,433)
    assert.deepEqual([company.team.staffing.count,company.team.staffing.onDuty,company.team.staffing.leave],[435,434,1])
    assert.equal(company.team.staffing.heads,17)
    assert.equal(company.team.staffing.deputies,28)
    assert.equal(company.team.staffing.planned,30)
    assert.deepEqual(company.team.staffing.departments.filter(d=>d.planned>d.deputies).map(d=>d.label).sort(),['业务产品部','测试二部'])
    const policy=team.staffing
    assert.deepEqual([policy.count,policy.onDuty,policy.leave],[22,21,1])
    assert.deepEqual([policy.heads,policy.deputies,policy.planned,policy.limit,policy.managerCap],[1,1,1,1,2])
    assert.equal(policy.posts.reduce((sum,r)=>sum+r.recent,0),12)
    const projected=['ce7cb0ef1b48eb1ed2482dfbee6f5379','79464dda8c9ab20aa9c7c30b6e8c4821'].includes(group.revision)
    const app=policy.posts.find(r=>projected?r.label==='智能应用岗':r.label.includes('应用工程师'))
    assert.equal(app.levels[1],1)
    if(projected){
      assert.ok(app.register.some(([name])=>name==='智能应用开发'))
      assert.doesNotMatch(JSON.stringify(app),/应用集成|人工智能应用工程师/)
    }
    assert.deepEqual(policy.grades,[1,0,2,1,4,12,0])
    assert.deepEqual(policy.bands,[4,4,12])
    assert.deepEqual(policy.activeBands,[4,4,11])
    assert.deepEqual(policy.reference,projected?[20,30,50]:[30,50,20])
    assert.deepEqual(profile.sections[1].metrics,[['核定编制',22],['在册',22],['实际在岗',21]])
    assert.doesNotMatch(JSON.stringify(profile),/在岗 22 人|22 人在岗|在岗含产假|当前可到岗/)
    assert.doesNotMatch(JSON.stringify(company),/在岗 435 人|435 人在岗/)
    const ai=company.children.find(d=>d.label==='智能产品部')
    assert.equal(ai.year,null)
    assert.equal(ai.yoy,null)
  }
  assert.equal(team.series[0][0],'技术与数据')
  assert.equal(team.series[0][1],annual?18:planned?17:12)
  assert.equal(team.independent,15)
  assert.equal(team.outside,annual?7:5)
  assert.equal(team.younger,annual?13:12)
  assert.equal(team.vacant,planned?0:1)
  assert.equal(team.slots-team.frozen-team.vacant,profile.count)
  if(planned) assert.deepEqual(team.openings,[])
  else assert.equal(team.openings[0][2],1)
  if(monthly)assert.equal(run.sustained,scoped?11:1)
  if(process.env.HR_VERIFY_ANNUAL==='1')assert.ok(annual)
  if(annual){
    assert.equal(work.initiatives.length,13)
    assert.equal(work.initiatives.filter(r=>r.kind==='基础').length,8)
    assert.deepEqual([...new Set(work.initiatives.map(r=>r.group))],['算力建设','模型建设','智能平台底座建设','数据建设','应用建设'])
    assert.deepEqual(team.levels,newlyFormed?[2,1,3,4,12]:[2,2,6,7,5])
    assert.deepEqual(team.management.map(r=>[r.title,r.count]),[['总监',1],['副总监',1]])
    assert.equal(profile.sections[0].hierarchy.label,'总监')
    assert.equal(profile.sections[0].hierarchy.span,3)
    assert.ok(profile.sections[0].hierarchy.branches.some(([role,n])=>role==='副总监'&&n===3))
    assert.deepEqual(team.ladder.map(r=>r.count),[4,10,6,2])
    const {capacity}=team
    assert.deepEqual([capacity.original,capacity.increase,capacity.hires,capacity.leave,capacity.available],[20,2,2,1,21])
    assert.deepEqual(capacity.roles.map(r=>[r.slots,r.hires,r.available]),[[4,1,4],[10,0,9],[6,1,6],[2,0,2]])
    assert.equal(work.upcoming,0)
    assert.equal(work.gap,0)
    assert.doesNotMatch(JSON.stringify(profile),/交接条件|交接任务|排期冲突|下月交付/)
  } else {
    assert.equal(work.backup,'萧晗和')
    assert.deepEqual(work.checks,['授权','档期','原岗交接'])
    assert.equal(work.coverage[0][1],2)
    if(planned){
      assert.equal(work.period,'2026年')
      assert.match(work.direction,/代码生成/)
    } else assert.equal(work.direction,monthly?'制度问答跨单位推广':null)
    assert.equal(work.due,8)
    assert.equal(work.met,8)
    assert.equal(work.gap,1)
    assert.equal(work.overlap,'2026-12-07')
    assert.equal(work.upcoming,2)
    assert.equal(work.nextDue,'2026-12-18')
  }
  assert.equal(run.trend.length,6)
  assert.equal(run.trend.at(-1)[1],scoped?126.53:monthly?109.96:105.07)
  assert.equal(run.change,scoped?3.53:monthly?2.9:0.04)
  assert.equal(run.yearChange,newlyFormed?null:monthly?6.25:null)
  assert.equal(run.rank,book?1:monthly?4:7)
  const reclassified=['c05cb4a729db53ff71f1926ccf3f36be','ce7cb0ef1b48eb1ed2482dfbee6f5379','79464dda8c9ab20aa9c7c30b6e8c4821'].includes(group.revision)
  if(reclassified){
    const unit=group.units.findIndex(u=>u.label==='飞泰公司')
    assert.equal(group.units[unit].count,165)
    assert.deepEqual(group.structure[unit].map(d=>[d.label,d.count]),[
      ['期货测试部',45],['证券基金测试部',38],['技术测试部',32],['系统部',17],
      ['人力资源部',9],['审计部',6],['质控部',13],['纪检办公室',5],
    ])
    const totals={}
    for(const m of group.directory){
      if(['飞创公司','飞泰公司','研究中心','行政服务公司'].includes(m.unit)){
        assert.ok(['male','female'].includes(m.defaultPortrait))
        assert.equal(m.record,undefined)
        const key=m.unit+'-'+m.defaultPortrait
        totals[key]=(totals[key]??0)+1
      }else assert.equal(m.defaultPortrait,undefined)
    }
    assert.deepEqual(totals,{'飞创公司-male':218,'飞创公司-female':217,'飞泰公司-male':72,'飞泰公司-female':93,
      '研究中心-male':37,'研究中心-female':54,'行政服务公司-male':40,'行政服务公司-female':46})
    const people=group.directory.filter(p=>p.unit==='飞泰公司')
    assert.equal(new Set(people.map(p=>p.id)).size,165)
    for(const person of people){
      const registered=new Set(person.skills.split('、'))
      const matched=group.catalog.filter(row=>row[1]===person.job&&registered.has(row[2])).map(row=>row[2])
      assert.ok(matched.length>0)
      // Several job codes share 部门负责人. Never union unrelated departments by title.
      assert.ok(person.jobSkills.split('、').every(k=>matched.includes(k)))
      assert.ok(new Set(person.jobSkills.split('、')).size>=2)
      if(person.job==='部门负责人'&&person.department==='系统部'){
        assert.deepEqual(new Set(person.jobSkills.split('、')),new Set(['容灾架构设计','生产变更评审']))
      }
    }
    for(const d of group.structure[unit]){
      const selected=people.filter(p=>p.department===d.label)
      assert.equal(selected.length,d.count)
      assert.equal(selected.filter(p=>p.position==='部门正职').length,1)
      assert.ok(selected.every(p=>p.path[0]===unit&&p.path[1]===d.index&&p.job&&p.grade))
    }
  }
  assert.equal(run.peers,scoped?35:reclassified?36:focus?35:book?34:exchange?64:62)
  if(scoped){
    const s=profile.insights
    const {departmentReport}=await import('../src/department-report.ts')
    const {initialPlan,workSummary}=await import('../src/work-priorities.ts')
    const work=workSummary(initialPlan('飞创公司','智能产品部',s.work),[])
    const model=departmentReport(s,work)
    assert.deepEqual([2,3,4].map(i=>model.items.filter(c=>c.tab===i).length),[8,8,8])
    const staff=model.items.filter(p=>p.tab===2)
    assert.deepEqual(staff.map(p=>p.id),['ages','tenure','pipeline','education','origins','fit','flow','mix'])
    assert.deepEqual(staff[0].rows.map(r=>r[1]),[13,7,2])
    assert.deepEqual(staff[4].rows.map(r=>r[1]),[2,10,8,0])
    assert.equal(staff[5].rows[0][1],1)
    assert.equal(staff[6].rows.at(-1)[1],22)
    const {staffPanels}=await import('../src/staff-panels.ts')
    const scopedStaff=staffPanels(s,model.d,model.c,'智能应用岗')
    assert.equal(scopedStaff[2].rows[3][1],4)
    assert.equal(scopedStaff[2].rows.flatMap(r=>r.slice(1)).reduce((a,v)=>a+v),10)
    assert.equal(scopedStaff[3].rows.length,5)
    assert.deepEqual(scopedStaff.slice(4),staff.slice(4))
    const trial=departmentReport(s,work,{fresh:65,authMin:2})
    assert.equal(trial.counts[2],2)
    assert.equal(trial.d.staffCount,trial.counts[2])
    const permitOnly=departmentReport(s,work,{authMin:2})
    assert.equal(permitOnly.d.staffCount,1)
    assert.deepEqual(trial.issues[2],trial.items.filter(p=>p.tab===2&&p.keys.length).map(p=>p.title))
    assert.match(trial.issues[2].join(''),/授权.*少 1 人/)
    assert.equal(departmentReport(s,work,{fresh:60,authMin:1}).counts[2],0)
    assert.equal(model.counts[2],0)
    assert.equal(model.briefs.length,5)
    assert.equal(model.briefs[0].count,7)
    assert.match(model.briefs[0].intro,/技术研发.*创新/)
    assert.match(model.briefs[0].scope,/人工智能.*代码生成/)
    assert.doesNotMatch(model.briefs[0].focus,/人员配置/)
    assert.equal(model.briefs[2].count,0)
    const alternate=departmentReport(s,{...work,groups:[{name:'行业专项研究',items:[]}]},{tags:['研究咨询型','成熟稳定期'],fresh:65})
    assert.match(alternate.briefs[0].intro,/研究咨询/)
    assert.doesNotMatch(alternate.briefs[0].intro,/创新/)
    assert.match(alternate.briefs[0].scope,/行业专项研究/)
    assert.doesNotMatch(alternate.briefs[0].scope,/代码生成/)
    assert.equal(alternate.briefs[0].count,8)
    assert.match(alternate.briefs[0].focus,/人员配置/)
    assert.match(alternate.briefs[2].focus,/新老人员搭配/)
    assert.equal(model.counts[3],1)
    assert.equal(model.issues[3].length,6)
    assert.ok(run.trend.at(-1)[1]>125 && Math.abs(run.yearAverage-120)<1)
    assert.equal(model.hours.longest,11)
    assert.equal(model.hours.high,16)
    assert.deepEqual(run.day,{date:'2026-12-28',present:20,leave:1,travel:1,demo:true})
    assert.equal(run.day.present+run.day.leave+run.day.travel,profile.count)
    const relaxed=departmentReport(s,work,{expertMin:0,personal:180})
    assert.equal(relaxed.items.find(i=>i.id==='advanced').keys.length,0)
    assert.equal(relaxed.hours.lasting,0)
    assert.equal(s.department.ext.length,49)
    assert.deepEqual(s.department.rank,[1,35,1,35])
    assert.equal(run.yearAverage,119.95)
    assert.deepEqual(run.positions.slice(-3),[['2026-09',1,35],['2026-10',1,35],['2026-11',1,35]])
    const lead=model.items.find(i=>i.id==='load')
    assert.deepEqual(lead.keys,['load'])
    assert.match(lead.title,/负荷压力持续偏高/)
    assert.doesNotMatch(lead.title+lead.analysis,/跃升|升至|位居/)
    assert.match(lead.analysis,/168.*91.*16 人.*11 人/)
    assert.match(lead.advice,/分担/)
    assert.match(lead.analysis,/11 人已持续 3 个月/)
    assert.match(lead.title,/连续 3 个月/)
    assert.match(model.briefs[0].focus,/负荷需重点关注/)
    const level=(positions,criteria={})=>departmentReport({...s,run:{...run,positions}},work,{load:140,...criteria}).items.find(i=>i.id==='load')
    assert.match(level([['2026-10',8,35],['2026-11',1,35]]).title,/本月负荷压力加大/)
    assert.equal(level([['2026-11',4,35]]).rankRule.flagged,true)
    assert.equal(level([['2026-11',5,35]]).keys.length,0)
    assert.equal(level([['2026-11',1,1]]).keys.length,0)
    assert.match(level([['2026-09',3,30],['2026-10',5,41],['2026-11',4,35]]).title,/连续 3 个月/)
    assert.match(level(run.positions.slice(-3),{rankPercent:35}).title,/连续 3 个月/)
    assert.doesNotMatch(level(run.positions.filter(([m])=>m!=='2026-10'),{rankPercent:35}).title,/连续|加大/)
    assert.equal(level([['2026-11',5,35]],{load:100}).keys.length,1)
    assert.equal(level([['2026-11',4,35]],{rankPercent:5}).keys.length,0)
    assert.deepEqual(departmentReport(s,work,{load:100}).items.find(i=>i.id==='load').keys,['load'])
    assert.equal(run.groupYear,105.93)
    const updated=departmentReport(s,work,{fresh:65,load:140})
    assert.equal(updated.counts[2],1)
    assert.equal(updated.items.find(i=>i.id==='pressure').keys.length,0)
    assert.equal(updated.hours.high,16)
    assert.equal(group.profile.insights?.department,undefined)
    assert.equal((await load([member.path[0]])).profile.insights?.department,undefined)
  }
  assert.equal(run.leave,88)
  assert.equal(run.travel,monthly?2:0)
  assert.equal(run.lastTravel,1)
  assert.equal(run.lastLeave,80)
  assert.equal(run.follow[0][2],scoped?170:monthly?71:57.5)
  if(book){
    assert.equal(group.profile.insights,undefined)
    const rows=group.profile.bookOverview.children
    assert.equal(rows.length,5)
    const cleaned=annual||group.directory.length===1081
    if(process.env.HR_VERIFY_CLEAN==='1')assert.ok(cleaned)
    assert.equal(rows.reduce((s,v)=>s+v.count,0),annual?1114:cleaned?1081:1115)
    assert.equal(rows.reduce((s,v)=>s+v.groups,0),reclassified?57:cleaned?56:focus?57:56)
    assert.ok(!JSON.stringify(group.profile).match(/演示|资料来源|本地资料|本部花名册/))
    const hq=await load(rows.find(r=>r.label==='集团本部').path)
    assert.equal(hq.profile.count,cleaned?337:371)
    const overview=hq.profile.bookOverview
    assert.equal(overview.children.length,cleaned?21:22)
    if(cleaned){
      assert.equal(overview.photos,337)
      assert.equal(overview.review,0)
      assert.ok(overview.children.every(d=>d.count>0 && d.photos===d.count && !d.review))
      assert.doesNotMatch(JSON.stringify(hq.profile),/同名待核/)
    }
    assert.ok(hq.profile.sections.slice(2).every(s=>!s.tables.length))
    const unit=await load([member.path[0]])
    assert.equal(unit.profile.insights.children.length,focus?17:16)
    if(annual){
      const {team,work}=unit.profile.insights
      assert.equal(work.annual.length,17)
      assert.equal(work.handoffs,undefined)
      assert.equal(work.annual.find(r=>r.label==='技术平台部').next,'业务系统上云')
      assert.equal(work.annual.find(r=>r.label==='质控部').current,'质量效能提升')
      assert.deepEqual(team.levels,newlyFormed?[45,17,108,189,76]:[18,18,138,192,69])
      assert.equal(team.ladder.length,17)
      assert.equal(unit.profile.insights.facts.slots,439)
      assert.equal(unit.profile.insights.facts.short,4)
      assert.equal(unit.profile.insights.facts.over,0)
    } else if(focus){
      const {priorities,handoffs}=unit.profile.insights.work
      assert.equal(priorities.length,17)
      assert.equal(handoffs.length,11)
      const cloud=priorities.find(p=>p.label==='技术平台部')
      const qc=priorities.find(p=>p.label==='质控部')
      assert.equal(cloud.direction,'云平台建设与上线')
      assert.equal(qc.direction,'质量效能提升')
      assert.ok(cloud.due>qc.due)
      const roles=group.directory.filter(m=>m.department==='技术平台部')
      assert.equal(roles.length,36)
      assert.ok(roles.every(m=>!/(质量|质控|缺陷|评审|测试)/.test(m.job+m.skills)))
      assert.equal(group.directory.filter(m=>m.department==='质控部').length,8)
    }
    assert.equal(unit.profile.insights.run.peers,4)
    assert.equal(unit.profile.insights.children.reduce((s,v)=>s+v.count,0),annual?435:402)
    return
  }
  assert.equal(group.profile.insights.run.rank,null)
  const rows=group.profile.insights.children
  assert.equal(rows.length,7)
  assert.equal(rows.reduce((s,v)=>s+v.count,0),group.profile.count)
  assert.equal(rows.reduce((s,v)=>s+v.due,0),group.profile.insights.work.due)
  assert.equal(rows.reduce((s,v)=>s+v.met,0),group.profile.insights.work.met)
  assert.equal(rows.reduce((s,v)=>s+v.transfers,0),0)
  if(monthly){
    assert.equal(group.profile.insights.team.last,1526)
    assert.equal(group.profile.insights.team.year,1511)
    assert.equal(rows.reduce((s,v)=>s+v.hires,0),16)
    assert.equal(rows.reduce((s,v)=>s+v.exits,0),10)
    assert.equal(rows.find(v=>v.label==='飞创公司').transfers,2)
    assert.equal(rows.find(v=>v.label==='集团本部').transfers,-2)
  }
  assert.equal(group.profile.insights.children.reduce((n,r)=>n+r.count,0),1532)
  const unit=await load([member.path[0]])
  assert.equal(unit.profile.insights.run.peers,7)
  assert.equal(unit.profile.insights.children.length,exchange?16:14)
  assert.ok(unit.profile.insights.children.every(r=>r.path.length===2))
  assert.equal(group.profile.insights.children.find(r=>r.label==='飞创公司').count,unit.profile.count)
  for(const p of [group.profile,unit.profile]){
    assert.doesNotMatch(JSON.stringify(p),/杜旭轩|萧晗和|E11-[0-9]/)
    assert.ok(p.sections.every(s=>s.tables.every(t=>t.rows.every(r=>!r.employee))))
  }
  assert.equal(unit.profile.insights.children.reduce((n,r)=>n+r.count,0),402)
  const other=await load([member.path[0],member.path[1]===0?1:0])
  assert.equal(other.profile.insights.work.overlap,null)
  assert.equal(other.profile.insights.work.upcoming,1)
  assert.equal(other.profile.insights.work.gap,0)
})
