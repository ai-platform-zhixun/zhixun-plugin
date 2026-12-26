import test from 'node:test'
import assert from 'node:assert/strict'
import { leaderView } from '../src/leader.ts'

const month=(m,h,d)=>({月份:'2026-'+m,工时:h,工作日:d,人数:20})
const data=(months)=>({date:'2026-12-19', path:[],tags:[],count:20,units:[],depts:[],facts:{months}})
test('only closed months, day-weighted changes and no inference across missing periods',()=>{
 const view=leaderView(data([month(12,880,20),month(11,170,20),month(10,80,10)]))
 assert.equal(view.now.daily,8.5)
 assert.equal(view.minutes,30)
 assert.equal(view.now.key,'2026-11')
 assert.equal(leaderView(data([month(11,1,0)])),undefined)
 assert.equal(leaderView(data([month(11,170,20),month('09',80,10)])).minutes,undefined)
 assert.equal(leaderView(data([month(11,0,20),month(10,0,10)])).growth,undefined)
})
test('no employee benchmark disclosure below ten peers and no invented coverage',()=>{
 const x=data([month(11,168,20)])
 x.person={}
 x.facts.insightEmployeeBenchmarks=[{月份:'2026-11',参照人数:9,部门个人中位数:110}]
 assert.equal(leaderView(x).reference,undefined)
 x.facts.insightEmployeeBenchmarks[0].参照人数=10
 assert.equal(leaderView(x).reference,110)
 x.facts.months.push(month(10,160,20))
 assert.equal(leaderView(x).rows[1].benchmark,undefined)
 x.facts.insightEmployeeBenchmarks.push({月份:'2026-10',参照人数:12,部门个人中位数:104})
 assert.equal(leaderView(x).rows[1].benchmark,104)
 assert.equal(leaderView({...x,tags:['仅看标签']}),undefined)
})
