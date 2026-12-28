import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboard, monthlySeries } from '../src/dashboard.ts'
import { scopeRelease } from '../src/review360.ts'
import { totals } from '../src/personnel-rollup.ts'
const units=Object.entries(totals.units).map(([label,v])=>({label,count:v.staff}))
const structure=units.map(({label})=>label==='集团本部'?[{label:'信息科技二部',count:52,index:7}]:[])
const data={release:scopeRelease,count:1532,path:[],tags:[],units,structure}

test('seven unit rows agree with headcount and acceptance totals, attention points retain source indices',()=>{
  const {rows,alerts}=dashboard(data)
  assert.equal(rows.length,7)
  assert.equal(rows.reduce((n,row)=>n+row.count,0),1532)
  assert.equal(rows.reduce((n,row)=>n+row.plan.done,0),36)
  assert.equal(rows.reduce((n,row)=>n+row.plan.total,0),48)
  assert.deepEqual(alerts[0].path,[units.findIndex(u=>u.label==='集团本部'),7])
  assert.equal(alerts.filter(a=>a.flag==='延期').length,2)
  assert.equal(alerts[2].subject,'商务运营公司')
  assert.equal(dashboard(data,'科技二部').rows.length,1)
  assert.equal(dashboard(data,'空集合').rows.length,0)
})
test('monthly curves have aligned November endpoints, missing cohorts never borrow the group story',()=>{
  const {hours,people}=monthlySeries
  assert.deepEqual(hours.slice(-2),[116.1,118.5])
  assert.deepEqual(people.slice(-2),[1529,1532])
  assert.equal(hours.length,people.length)
  const empty=dashboard({...data,release:'different'})
  assert.equal(empty.alerts.length,0)
  assert.equal(empty.rows[0].plan,undefined)
  assert.equal(empty.showTrends,false)
  assert.equal(dashboard({...data,units:[],count:0}).rows.length,0)
})
