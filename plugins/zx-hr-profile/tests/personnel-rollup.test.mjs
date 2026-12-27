import test from 'node:test'
import assert from 'node:assert/strict'
import { totals,groupMonth,techMonth,commerce,net } from '../src/personnel-rollup.ts'
import { exampleReading, readingReport } from '../src/executive-reading.ts'
import { work,assessment,monthlyProfile } from '../src/reading-basis.ts'
import { units,monthly } from '../src/reading-examples.ts'

test('七个单位与集团按人勾稽，连续人数是单月子集',()=>{
  const subsidiaries=Object.values(totals.units)
  assert.equal(subsidiaries.length,7)
  for(const key of ['staff','busy','sustained'])assert.equal(subsidiaries.reduce((n,row)=>n+row[key],0),groupMonth[key])
  assert.ok(subsidiaries.every(row=>row.sustained<=row.busy&&row.busy<=row.staff))
  assert.equal(techMonth.busy,9)
  assert.equal(techMonth.sustained,3)
  assert.equal(commerce.sustained,7)
  assert.equal(groupMonth.sustained,40)
  assert.equal(net,12)
  assert.equal(totals.roster.added.reduce((a,b)=>a+b)-totals.roster.left.reduce((a,b)=>a+b),net)
  assert.ok(monthly.dept[0].values.every((v,i)=>v===monthly.dept[1].values[i]+monthly.dept[2].values[i]))
  assert.match(units.find(v=>v.name==='商务运营公司').text.join(''),/持续高负荷|连续三个月 7 人/)
})

test('首页、标签、依据、追问和汇报不回退旧人数，月份不覆盖底层事实',()=>{
  const group=exampleReading('group')
  const team=exampleReading('dept')
  const content=JSON.stringify([group,team,readingReport(group,true),readingReport(team,true),
    assessment('group',3,group),assessment('dept',3,team)])
  assert.match(content,/40人持续高负荷/)
  assert.match(content,/商务运营公司有 7 人/)
  assert.doesNotMatch(content,/39 ?人持续高负荷|商务运营公司有 10 人|高负荷 8 人|年内净增 ?36|1,496|8,844\.21/)
  const rows=[{月份:'2026-10',工时:123,工作日:17,休假:4},{月份:'2026-11',工时:0,工作日:0}]
  assert.deepEqual(monthlyProfile({facts:{months:rows}},'dept').facts.months,rows)
  const high=work('staff-gao')
  assert.equal(high.length,3)
  assert.ok(high.every(m=>m.days>=10&&m.hours/m.days>=8.5))
  assert.equal(high.at(-1).rate,145.2)
})
