import assert from 'node:assert/strict'
import test from 'node:test'
import {playDemo} from '../src/demo-playback.ts'
import {rotationReading} from '../src/rotation.ts'
import {scopeRelease} from '../src/review360.ts'

const planned={姓名:'甲',日期:'2027-03-01',计划:1,已定:0,生效:0,次数:0,方向:'保障组',交接:'原岗要交接。'}
const completed={姓名:'乙',日期:'2026-09-01',计划:0,已定:0,生效:1,次数:2}
const data={release:scopeRelease,tags:[],path:[1,2],facts:{rotation:[completed,planned]}}
test('组织的年内人数与次数分开，计划和交接按人核对',()=>{
  const r=rotationReading(data)
  assert.equal(r.done,1)
  assert.equal(r.times,2)
  assert.equal(r.open,1)
  assert.match(r.answer,/甲/)
  assert.equal(rotationReading({...data,tags:[0]}),undefined)
  assert.equal(rotationReading({...data,release:'another'}),undefined)
})
test('员工按实际轮岗和计划区分，普通岗位变动不计为轮岗',()=>{
  const person={基本信息:{姓名:'甲',工号:'A'},关键历练:{异动:[{生效日:'2024-03-01',原因:'晋升'}]}}
  const r=rotationReading({...data,person,facts:{rotation:[planned]}})
  assert.match(r.summary,/2027 年 3 月 1 日/)
  assert.equal(r.meaning,'关注')
  assert.doesNotMatch(r.answer,/2024/)
  const empty=rotationReading({...data,person,facts:{rotation:[]}})
  assert.match(empty.summary,/暂无/)
  assert.equal(empty.label,'')
})
test('本地答复先显示生成状态，支持首字前和流式输出中取消',t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const calls=[]
  const run=()=>playDemo('答案内容',1650,v=>calls.push(v),()=>calls.push('完成'))
  const stop=run()
  t.mock.timers.tick(550)
  assert.deepEqual(calls,[])
  stop()
  t.mock.timers.tick(2000)
  assert.deepEqual(calls,[])
  const cancel=run()
  t.mock.timers.tick(1200)
  assert.ok(calls.length>0)
  cancel()
  t.mock.timers.tick(2500)
  assert.ok(!calls.includes('完成'))
  run()
  t.mock.timers.tick(1800)
  assert.equal(calls.at(-1),'完成')
})
