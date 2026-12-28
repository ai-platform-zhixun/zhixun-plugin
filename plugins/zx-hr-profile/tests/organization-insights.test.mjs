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
  const book=group.edition==='local'
  const focus=group.directory.some(m=>m.unit==='飞创公司'&&m.department==='质控部')
  if(process.env.HR_VERIFY_FOCUS==='1')assert.ok(focus)
  const exchange=book||['6afb36823f03c7921d0f060f0cee5aa8','00e8ea128e21159cac813b9c0386ed2f'].includes(group.revision)
  const planned=profile.sections[0].tables.some(t=>t.title==='岗位职责')
  const monthly=planned||group.revision==="dc3251a4ac46c53082b944761cb57ace"
  assert.equal(team.last,20)
  assert.equal(team.year,monthly?19:20)
  assert.equal(team.series[0][0],'技术与数据')
  assert.equal(team.series[0][1],planned?17:12)
  assert.equal(team.independent,15)
  assert.equal(team.outside,5)
  assert.equal(team.younger,12)
  assert.equal(team.vacant,planned?0:1)
  assert.equal(team.slots-team.frozen-team.vacant,profile.count)
  if(planned) assert.deepEqual(team.openings,[])
  else assert.equal(team.openings[0][2],1)
  if(monthly)assert.equal(run.sustained,1)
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
  assert.equal(run.trend.length,6)
  assert.equal(run.trend.at(-1)[1],monthly?109.96:105.07)
  assert.equal(run.change,monthly?2.9:0.04)
  assert.equal(run.yearChange,monthly?6.25:null)
  assert.equal(run.rank,book?1:monthly?4:7)
  assert.equal(run.peers,focus?35:book?34:exchange?64:62)
  assert.equal(run.leave,88)
  assert.equal(run.travel,monthly?2:0)
  assert.equal(run.lastTravel,1)
  assert.equal(run.lastLeave,80)
  assert.equal(run.follow[0][2],monthly?71:57.5)
  if(book){
    assert.equal(group.profile.insights,undefined)
    const rows=group.profile.bookOverview.children
    assert.equal(rows.length,5)
    const cleaned=group.directory.length===1081
    if(process.env.HR_VERIFY_CLEAN==='1')assert.ok(cleaned)
    assert.equal(rows.reduce((s,v)=>s+v.count,0),cleaned?1081:1115)
    assert.equal(rows.reduce((s,v)=>s+v.groups,0),cleaned?56:focus?57:56)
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
    if(focus){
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
    assert.equal(unit.profile.insights.children.reduce((s,v)=>s+v.count,0),402)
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
