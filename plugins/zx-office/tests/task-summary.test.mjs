import test from 'node:test'
import assert from 'node:assert/strict'
import {sheetAuthority,permitsSheetBatch} from '../src/sheet-authority.ts'
import {resultTable} from '../src/sheet-sources.ts'

test('task report authority separates inquiry, task sheets and a chart',()=>{
  const make='请汇总五份附件，生成任务进度汇总表'
  assert.deepEqual(sheetAuthority(make),{kind:'tasks',chart:'none'})
  for(const [suffix,chart] of [['并画张图','auto'],['并制作柱状图','column'],['，生成条形图','bar']]){
    const grant=sheetAuthority(make+suffix)
    assert.deepEqual(grant,{kind:'tasks',chart})
    assert.equal(permitsSheetBatch(grant,[{op:'set_cell',sheetId:'1',address:'A1'}],new Set(),'1',''),false)
  }
  for(const prompt of ['只读检查，'+make,make+'可以吗','怎么生成任务进度汇总表','先不要生成任务进度汇总表','请建议怎么画图']){
    assert.equal(sheetAuthority(prompt).kind,'read',prompt)
  }
  assert.equal(sheetAuthority(make+'，不画图').chart,'none')
  assert.equal(sheetAuthority('将选区绘制成条形图').kind,'chart')
})
const a=(...rows)=>({...resultTable('报送',['部门','任务编号','状态'],rows),fileName:'甲.xlsx'})
const b={...resultTable('名单',['状态','任务编号','部门'],[['已取消','01','乙'],[null,'02','甲']]),fileName:'乙.xlsx'}
test('all rows, categories, linked formulas, safe duplicate sheet names and zero denominator',async()=>{
  const {taskSummary}=await import('../src/task-summary.ts')
  const r=taskSummary([a(['甲','01','已完成'],['甲','03','待确认']),b],'任务明细 (2)','auto')
  const [detail,summary]=r.plans
  assert.equal(detail.rowCount,5)
  assert.equal(detail.matrix[4][5].v,3)
  assert.deepEqual(r.expected,[[1,0,0,2,0,3],[0,0,0,0,1,0],[1,0,0,2,1,3]])
  assert.match(summary.matrix[1][1].f,/'任务明细 \(2\)'!/)
  assert.match(summary.matrix[2][7].f,/IF\(G3=0,"",B3\/G3\)/)
  assert.equal(r.visual.dataRange,'A1:E3')
  assert.equal(r.visual.chartType,'column')
  assert.equal(taskSummary([b],'任务明细','none').visual,undefined)
  assert.equal(taskSummary([a(['模拟技术保障工作小组','1','进行中'])],'任务明细','auto').visual.chartType,'bar')
})
test('ambiguous rows or group criteria fail before writes',async()=>{
  const {taskSummary}=await import('../src/task-summary.ts')
  for(const bad of [a(['甲','01','进行中'],['甲','01','已完成']),a(['甲','','已完成']),a(['乙*','1','']),a(['','1','已完成'])])
    assert.throws(()=>taskSummary([bad],'明细','auto'),/甲.xlsx.*报送.*行/)
  assert.throws(()=>taskSummary([{...resultTable('报送',['部门'],[['甲']]),fileName:'x.xlsx'}],'明细','auto'),/任务编号/)
})

test('department comparison and all columns fit the portrait print width',async()=>{
  const {taskSummary}=await import('../src/task-summary.ts')
  const summary=taskSummary([a(['模拟综合协调组','1','已完成'])],'明细','auto').plans[1]
  const pixels=summary.columnWidths.reduce((sum,c)=>sum+c.width*(1+c.endColumn-c.startColumn),0)
  assert.ok(pixels<=645,'The last columns and the chart must stay on page one, got '+pixels)
})
test('out of scope requests do not silently get a whole batch comparison',()=>{
  for(const text of ['生成任务进度汇总表，按完成率画图','仅用选区生成任务进度汇总表','按月生成部门任务进度汇总表并画趋势图']){
    assert.equal(sheetAuthority(text).chart,'unsupported')
  }
  for(const text of ['只读核查应该如何生成部门任务进度汇总表','不要生成任务进度汇总表','不需要生成任务进度汇总表']){
    assert.equal(sheetAuthority(text).kind,'read')
  }
})

test('staff reporting groups by employee, never by display name',async()=>{
  const {taskSummary}=await import('../src/task-summary.ts')
  const grant=sheetAuthority('用附件生成培训进度汇总表，按工号逐人汇总，按部门画张图')
  assert.equal(grant.people,true)
  const table=(...rows)=>({...resultTable('培训',['部门','工号','姓名','任务编号','状态'],rows),fileName:'培训.xlsx'})
  const one=['甲','00001','同名','A','已完成']
  const same=['甲','00002','同名','A','已取消']
  const r=taskSummary([table(one,same,['甲','00001','同名','B','待确认'])],'任务明细','auto',true)
  assert.equal(r.plans[2].name,'人员进度')
  assert.deepEqual(r.people,[[2,1,0,1,'待核'],[0,0,0,0,'无应办']])
  for(const conflict of [['甲','','同名','B',''],['乙','00001','同名','C',''],['甲','00001','不同','C',''],one]){
    assert.throws(()=>taskSummary([table(one,conflict)],'任务明细','auto',true),/培训.xlsx.*行/)
  }
})

test('a model cannot select only favorable sheets or choose a different report',async()=>{
  const {createMergeSkill}=await import('../src/sheet-source-tools.ts')
  const calls=[]
  const skill=createMergeSkill({
    getAttachments:()=>['one','two'].map(path=>({name:path+'.xlsx',ext:'xlsx',path})),
    async run(paths,report){
      calls.push([paths,report])
      return {message:'只处理当前批次',importedSheets:3}
    },
  })
  for(const input of [{indexes:[0]},{keys:['姓名']},{chart:'pie'},{people:true}]){
    const error=await skill.executeTool({name:'summarize_tasks',input})
    assert.equal(error.isError,true)
    assert.equal(error.mutated,false)
  }
  assert.equal(calls.length,0)
  const result=await skill.executeTool({name:'summarize_tasks',input:{}})
  assert.equal(result.mutated,true)
  assert.deepEqual(calls,[[['one','two'],'tasks']])
})

test('cancellations and unknown training states remain distinct from due work',async()=>{
  const {taskSummary}=await import('../src/task-summary.ts')
  const table={...resultTable('培训',['部门','工号','姓名','课程编号','培训状态'],[
    ['甲','001','甲一','培训一','已完成'],['甲','001','甲一','培训二','已取消'],
    ['乙','002','乙一','培训一','未开始'],['乙','002','乙一','培训二',null],
    ['乙','003','乙二','培训一','进行中'],['乙','004','乙三','培训一','已取消'],
  ]),fileName:'合成.xlsx'}
  const r=taskSummary([table],'任务明细','none',true)
  assert.deepEqual(r.people,[[1,1,0,0,'已完成'],[2,0,1,1,'待核'],[1,0,1,0,'需跟进'],[0,0,0,0,'无应办']])
  assert.deepEqual(r.expected.at(-1),[1,1,1,1,2,4])
  assert.equal(r.visual,undefined)
  assert.match(r.plans[2].matrix[2][3].f,/COUNTIF/)
  assert.throws(()=>taskSummary([table],'明细','unsupported',true),/请确认/)
})
