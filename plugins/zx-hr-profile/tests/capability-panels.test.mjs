import {test} from 'node:test'
import assert from 'node:assert/strict'
import {capabilityPanels,skillDetail} from '../src/capability-panels.ts'
const signals={team:{staffing:{posts:[
 {label:'大模型算法工程师',register:[['模型评测',0,3,0,3,0,0],['模型评测',1,2,0,2,0,0],['模型评测',2,1,0,1,0,0]]},
 {label:'智能应用岗',register:[['智能应用开发',2,2,0,1,1,0]]}
]}},department:{required:[['模型评测','必需',6],['模型验收指标设计','优先',0]],ext:[['LoRA微调',2,2]],extraPeople:2}}
const panels=(c={},s=signals)=>capabilityPanels(s,c)
test('eight capability cards use the same skill levels for selection, findings and thresholds',()=>{
 const a=panels()
 assert.deepEqual(a.map(p=>p.name),['核心能力画像','能力水平分布','能力需求覆盖','岗位能力匹配','专业能力梯队','关键能力集中度','复合能力储备','战略能力储备'])
 assert.deepEqual(a.filter(p=>p.keys.length).map(p=>p.id),['register','advanced'])
 const target=a[1].skills.find(s=>s.name==='模型评测')
 assert.deepEqual(skillDetail(target).rows.map(r=>r.slice(1)),[[3,0,0],[0,2,0],[0,1,0]])
 assert.match(skillDetail(target).title,/中高级/)
 assert.equal(panels({expertMin:0,standard:{算法工程师:[1,1,1],智能应用岗:[1,1,1]}}).some(p=>p.keys.length),false)
})
test('reserve and concentration rules are opt-in, do not turn incomplete registration into a shortage',()=>{
 const rules={skillMin:{智能应用开发:2},strategyMin:{LoRA微调:3}}
 assert.deepEqual(panels(rules).filter(p=>p.keys.length).map(p=>p.id),['register','advanced','concentration','support'])
 const s=structuredClone(signals)
 s.team.staffing.posts[1].register[0]=['智能应用开发',2,2,0,0,1,0]
 assert.equal(panels(rules,s).find(p=>p.id==='concentration').keys.length,0)
 assert.equal(panels(rules,s).find(p=>p.id==='advanced').keys.length,0)
 assert.equal(panels({strategyMin:{LoRA微调:2}})[7].keys.length,0)
})
