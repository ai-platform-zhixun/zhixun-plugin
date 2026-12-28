import assert from 'node:assert/strict'
import test from 'node:test'
import { diagnose } from '../src/org-reading.ts'
import { organizationReply } from '../src/focus-reading.ts'
import { scenario, topics } from '../src/demo-catalog.ts'
import { audienceTask, checkAction } from '../src/decision.ts'

const sample=()=>({
  facts:{slots:10,frozen:0,short:0,over:0,high:0,sustained:0,ages:[0,4,6],fresh:0,men:5,women:5,
    roles:[{label:'业务岗',n:10,slots:10,young:0,senior:6,short:0,over:0,high:0,sustained:0,verified:10}]},
  run:{trend:[]},team:{last:10,year:10},work:{due:2,met:2,upcoming:1}
})
const ask=(s,q)=>organizationReply({title:'业务部',count:10,sections:[],insights:s},q,0).join('')
test('age describes the population, never a staffing alarm or a succession diagnosis',()=>{
  const s=sample(),a=diagnose(s,10)
  assert.equal(a.config.alert,false)
  assert.doesNotMatch(a.action+a.reading+ask(s,'年龄结构'),/后备|接续|接替|带教/)
  assert.match(a.action,/保留|维持|保持/)
})
test('a delivery delay alone is not a staffing justification',()=>{
  const s=sample()
  s.work.met=1
  const x=diagnose(s,10)
  assert.match(x.reading,/未按期/)
  assert.match(x.action,/不能|不足|不宜/)
  assert.doesNotMatch(x.action,/安排.*支援|排期|替班/)
})
test('compare persistent pressure by share and keep separate units separate',()=>{
  const s=sample()
  s.children=[{label:'甲部',count:8,facts:{...s.facts,sustained:2,high:2,ages:[1,3,4]},due:2,met:1},
    {label:'乙部',count:2,facts:{...s.facts,sustained:1,high:1,ages:[0,1,1]},due:2,met:2}]
  s.facts.sustained=3;s.facts.high=3
  const a=diagnose(s,10)
  assert.equal(a.sustained.name,'乙部')
  assert.match(a.reading,/甲部/)
  assert.doesNotMatch(a.reading,/乙部[^。]*未按期|导致/)
  assert.match(ask(s,'运行情况怎么判断？'),/乙部.*调配/)
})
test('a specific skill query does not borrow the first or a different job assessment',()=>{
  const s=sample()
  s.team.staffing={departments:[],posts:[{label:'算法工程师',register:[['模型评测',1,4,4,0,0,0]]},{label:'应用工程师',register:[['应用集成',1,2,1,1,0,0]]}]}
  assert.match(ask(s,'应用集成需要培训吗'),/应用集成.*专业评定/)
  assert.doesNotMatch(ask(s,'应用集成需要培训吗'),/模型评测/)
  assert.match(ask(s,'应用岗的模型评测如何'),/缺少|暂无/)
  assert.match(ask(s,'运营岗的模型评测如何'),/缺少|暂无/)
  assert.match(ask(s,'运营岗的饱和度呢'),/缺少/)
})
test('knowledge recommendations and generated decisions do not dispatch operational work',()=>{
  for(const t of topics)for(const row of scenario(t).stories)assert.doesNotMatch(row.advice,/回退安排|切换计划|确认补休|替班安排|运行稳定性|主持一次完整演练|项目节点|14 至 16/)
  for(const mode of ['leader-brief','hr-full']){
    assert.throws(()=>checkAction('org',mode,'请接入部门试做，记录支援人天。'),/format/)
    assert.throws(()=>checkAction('org',mode,'先确认备用线路复测，再排替班。'),/format/)
    assert.match(audienceTask('org',mode==='hr-full',true),/编制/)
  }
})

test('a full job name wins over a shorter job, skill name or training intent inside it',()=>{
  const s=sample()
  const post=(label,name,rate)=>({label,month:'11月',hours:[1,0,rate],register:[[name,1,1,0,0,1,0]]})
  s.team.staffing={posts:[post('功能测试工程师','功能测试',98),post('非功能测试工程师','性能测试',125),
    post('培训管理岗','培训课程设计',93),post('云资源配置工程师','云资源配置',101)]}
  assert.match(ask(s,'非功能测试工程师的负荷如何'),/^非功能测试工程师.*125%/)
  assert.match(ask(s,'非功能测试工程师的性能测试是否需要培训'),/^非功能测试工程师的性能测试/)
  assert.match(ask(s,'培训管理岗的负荷如何'),/饱和度为 93%/)
  assert.match(ask(s,'云资源配置工程师的负荷如何'),/饱和度为 101%/)
})
