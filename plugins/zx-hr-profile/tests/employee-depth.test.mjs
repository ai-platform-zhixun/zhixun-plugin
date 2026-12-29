import {test} from 'node:test'
import assert from 'node:assert/strict'
import {careerStages, gradePosition, loadReview, perspectives, skillReview} from '../src/employee-depth.ts'
import {performanceReview} from '../src/employee-performance.ts'

const month=(month,total,base)=>({month,total,base,rate:base?+(100*total/base).toFixed(1):null,overtime:0})
test('工时持平时说明净出勤变化，缺月断开，拒绝小组、未来、重复月份和零分母',()=>{
 const hours=[month('2026-01',120,120),month('2026-02',120,100),month('2026-04',144,100),month('2026-05',0,0),month('2027-01',25,50)]
 const history=[{month:'2026-02',team:{count:4,value:99},company:{count:100,value:114},leave:2,days:1}]
 const r=loadReview({archive:{when:'2026-06-01'},hours,history})
 assert.deepEqual(r.map(v=>v.month),['2026-01','2026-02','2026-03','2026-04','2026-05'])
 assert.equal(r[1].team,null)
 assert.equal(r[1].company,114)
 assert.equal(r[1].delta,20)
 assert.match(r[1].reason,/核实工时持平.*净应出勤减少 20 小时/)
 assert.equal(r[2].rate,null)
 assert.equal(r[3].delta,null)
 assert.equal(r[4].delta,null)
 assert.equal(loadReview({archive:{when:'2026-06-01'},hours:[hours[0],hours[0]]})[0].rate,null)
 assert.deepEqual(loadReview({archive:{when:'2026-06-01'},hours:[]}),[])
})
test('同轮三项逐项按反馈人数加权，不能混入另一轮、过小分组或重复反馈',()=>{
 const row=(来源,人数,组均值,轮次='秋季')=>({来源,人数,组均值,能力:'沟通表达',轮次})
 const read=feedback=>perspectives({overview:{cycle:'秋季'},feedback})
 const items=[row('上级',1,4),row('同事',3,5),row('下级',6,3),row('同事',4,1,'春季')]
 assert.deepEqual(read(items),[{name:'沟通表达',manager:4,others:3.67,delta:0.33}])
 assert.equal(read(items.slice(0,2).concat(row('下级',2,1)))[0].others,5)
 assert.deepEqual(read(items.concat(items[0])),[])
 assert.deepEqual(read([items[0],items[3]]),[])
})
test('转岗前年度成绩不算作现岗，跨岗年度只展示一次，任期不含未来月',()=>{
 const performance=performanceReview([2023,2024,2025].map(n=>({年度:String(n),结果:'优秀',口径:'年度考核V1'})),'2026-11-28','2025-05-01')
 const jobs=[{生效日:'2025-05-01',岗位:'应用岗',部门:'研发部'},{生效日:'2020-01-01',止日:'2025-04-30',岗位:'数据岗',部门:'数据部'}]
 const r=careerStages({jobs,home:jobs[0],overview:{external:[]},archive:{when:'2026-11-28'},performance,career:[]})
 assert.equal(r[0].months,64)
 assert.equal(r[1].months,19)
 assert.deepEqual(r.map(c=>c.grades.map(a=>a.year)),[['2023','2024'],[]])
 assert.equal(gradePosition({count:10,grades:[3,4,3,0]},1).same,4)
 assert.equal(gradePosition({count:10,grades:[3,4,3,0]},1).above,3)
 assert.equal(gradePosition({count:2,grades:[1,1,0,0]},0),null)
 assert.equal(gradePosition({count:8,grades:[2,2,2,2]},-1),null)
})
test('岗位登记区分现用、过往和未登记，保留同技能中位区间',()=>{
 const level='熟练',team={count:7,value:'熟悉至熟练'},company={count:14,value:'熟悉'}
 const skills=[{name:'Python',level,active:true,months:18},{name:'Java',level,active:false,months:31}]
 const r=skillReview({skills,matchedSkills:{items:['Python','Java','Rust'],more:[]},overview:{skills:skills.map(s=>({...s,team,company}))}})
 assert.deepEqual(r.map(s=>s.status),['现用','过往登记','未登记'])
 assert.equal(r[0].team,'熟悉至熟练')
 assert.equal(r[2].level,null)
})
