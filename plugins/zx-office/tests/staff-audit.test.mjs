import test from 'node:test'
import assert from 'node:assert/strict'
import {staffAudit} from '../src/staff-audit.ts'
import {resultTable} from '../src/sheet-sources.ts'
import {OfficeRun} from '../src/office-run.ts'
import {createMergeSkill} from '../src/sheet-source-tools.ts'

const table=(name,head,...rows)=>({...resultTable(name,head.split(' '),rows),fileName:'合成.xlsx'})
const list=table('花名册','工号 姓名 部门',['01','同名','甲'],['02','同名','乙'])
const rows=plan=>Object.values(plan.matrix).slice(1).map(r=>Object.values(r).map(c=>c.v))
const reasons=tables=>rows(staffAudit([list,...tables],true).plans[1]).map(r=>r[1])
test('本轮仅显式人力核查表能新增，模型不能指定文件和写入',async()=>{
  const skill=createMergeSkill({getAttachments:()=>[],run:()=>assert.fail()})
  for(const [prompt,write] of [['只读核对人力附件',false],['请生成人力核查表',true],['暂不生成人力核查表',false],['可以生成人力核查表吗？',false]]){
    const run=new OfficeRun({kind:'sheets'},prompt)
    assert.equal(run.readOnly,!write)
    const offered=run.offer(skill.tools).map(t=>t.name)
    assert.ok(offered.includes('audit_staff_records'))
    if(write)assert.deepEqual(offered,['audit_staff_records'])
  }
  assert.equal((await skill.executeTool({name:'audit_staff_records',input:{indexes:[1]}})).isError,true)
})
test('截止当日生效，未来离职不回溯，同名不串人',()=>{
  const changes=table('人员变动','工号 生效日期 变动类型 调入部门',['01','2026-08-01','离职',null],['01','2026-07-31','调动','乙'])
  const report=table('部门报送','部门 截止日期 工号 姓名',['甲','2026-07-31','01','同名'],['乙','2026-07-31','02','同名'])
  assert.deepEqual(reasons([changes,report]),['部门不符'])
  assert.deepEqual(staffAudit([list,report],false).plans,[])
  assert.throws(()=>staffAudit([list,list,report],true),/重复/)
})
test('双向核对审批，重复记录不覆盖，缺卡不能自动归为请假',()=>{
  const days=table('每日考勤','工号 日期 出勤状态',['01','2026-07-01','请假'],['02','2026-07-01','缺卡'])
  const requests=table('请假出差','工号 日期 类型 审批状态',['01','2026-07-01','请假','审批中'],['02','2026-07-01','出差','已批准'],['01','2026-07-02','出差','已批准'])
  assert.deepEqual(reasons([days,requests]).sort(),['审批中','考勤与审批不符','缺考勤记录'].sort())
  assert.throws(()=>reasons([days]),/请假出差/)
  assert.throws(()=>reasons([requests,table('每日考勤','工号 日期 出勤状态',['01','2026-02-29','正常'])]),/日期/)
})
test('年度应训独立于回表，重复课不抵扣缺报，取消不能自动豁免',()=>{
  const head='工号 年度 课程编号'
  const plan=table('应训清单',head,['01',2026,'A'],['01',2026,'B'],['02',2026,'A'])
  const actual=table('培训记录',head+' 培训状态',['01',2026,'A','已取消'],['01',2026,'A','已完成'])
  assert.deepEqual(reasons([plan,actual]).sort(),['重复报课','漏报课程','整人未报'].sort())
  assert.deepEqual(reasons([plan,table('培训记录',head+' 培训状态',['01',2026,'A','已取消'])]).sort(),['取消待核','漏报课程','整人未报'].sort())
  assert.throws(()=>reasons([plan,table('培训记录',head+' 培训状态',['01',2025,'B','已完成'])]),/年度/)
})

test('同日冲突和缺失工号不能悄悄选第一条，未分配的课程不计入覆盖',()=>{
  const days=table('每日考勤','工号 日期 出勤状态',['01','2026-07-01','请假'])
  const forms=table('请假出差','工号 日期 类型 审批状态',['01','2026-07-01','出差','已批准'],['01','2026-07-01','请假','已批准'])
  assert.deepEqual(reasons([days,forms]),['审批冲突'])
  assert.throws(()=>reasons([table('每日考勤','工号 日期 出勤状态',[1,'2026-07-01','正常']),forms]),/工号/)
  const plan=table('应训清单','工号 年度 课程编号',['01',2026,'A'])
  const actual=table('培训记录','工号 年度 课程编号 培训状态',['01',2026,'B','已完成'])
  assert.deepEqual(reasons([plan,actual]),['计划外报课','整人未报'])
})

test('普通编辑不开放人力批处理，核查只读和写入分别拒绝合并及越权调用',async()=>{
  const names=['audit_staff_records','merge_attached_workbooks','summarize_tasks','propose_operations']
  const tools=names.map(name=>({name}))
  assert.ok(!new OfficeRun({kind:'sheets'},'修改 A1 为 3').offer(tools).some(t=>t.name===names[0]))
  for(const text of ['只读核对考勤','请生成人事核查表']){
    const run=new OfficeRun({kind:'sheets'},text)
    assert.deepEqual(run.offer(tools),tools.slice(0,1))
    for(const name of names.slice(1)){
      const result=await run.execute({id:name,name},()=>tools,undefined,()=>assert.fail())
      assert.equal(result.isError,true)
    }
  }
})
