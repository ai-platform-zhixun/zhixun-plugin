import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles}=await build({entryPoints:['src/peer-insights.ts'],platform:'node',format:'esm',bundle:true,write:false})
const {comparePeers,validatePeers,peerAnswer,benchmark}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const hq={path:[0],label:'本部',count:22}
const tech={path:[1],label:'技术公司',count:18,slots:20,covered:16,high_n:7,sustained:1,hours_n:1200,available:1000,due:3,met:3}
const ops={path:[2],label:'服务公司',count:9,slots:9,covered:9,high_n:0,sustained:0,hours_n:800,available:1000,due:4,met:3}
const units=[hq,tech,ops]
test('直属层必须满足深度、路径、顺序与总数，拒绝混入孙级及跨公司',()=>{
  assert.ok(validatePeers(units,[],49))
  assert.ok(!validatePeers([hq,{...tech,path:[1,0]},ops],[],49))
  assert.ok(!validatePeers(units,[],50))
  assert.ok(!validatePeers([{...tech,path:[0,0]}],[1],18))
  assert.ok(!validatePeers([{...tech,path:[0,0,0]}],[0,0],18))
})
test('工时按分母汇总，缺少记录不作零，交付偏差与长期承压分开研判',()=>{
  const a=comparePeers(units)
  assert.deepEqual([a.count,a.planned.length,a.loads.length,a.rate,a.met,a.due,a.persistent],[49,2,2,100,6,7,1])
  assert.equal(a.read[3].focus,tech)
  assert.equal(a.read[4].focus,ops)
  assert.match(a.overall.action,/技术公司.*服务公司/)
  assert.match(peerAnswer(units,'本部工时')[0],/缺少可比工时/)
  assert.equal(comparePeers([hq]).rate,null)
})
test('部门职级按各自计划，避免跨层与同名后缀命中',()=>{
  const rows=[{...tech,path:[1,0],label:'办公室'},{...ops,path:[1,1],label:'纪检办公室',junior:5,middle_n:2,senior:1,target_mid:35}]
  assert.equal(comparePeers(rows).read[1].focus,rows[1])
  assert.equal(peerAnswer(rows,'纪检办公室的梯队如何').length,1)
  assert.match(peerAnswer(rows,'智能应用岗负荷高吗')[0],/只比较直属部门/)
  assert.match(peerAnswer(rows,'算法工程师的负荷如何')[0],/只比较直属部门/)
  assert.match(peerAnswer(units,'智能产品部负荷如何')[0],/只比较直属单位/)
  assert.match(peerAnswer(units,'技术公司的负荷如何')[0],/持续高负荷/)
})

test('运行卡分母加权，缺少历史不补零，不跨不完整的组织集合做比较',()=>{
  const a=comparePeers([{...tech,last_hours:500,last_capacity:500,year_hours:800,year_capacity:800},{...ops,last_hours:1400,last_capacity:1500},hq])
  assert.equal(a.running.last,95)
  assert.equal(a.running.year,null)
  assert.equal(a.running.rank,null)
  assert.equal(a.running.gap,null)
})
test('按时完成且有条件通过不应推定延期，提问列出具体事项并建议处理条件',()=>{
  const item={...ops,conditional:1,conditions:['统一行情服务范围']}
  const result=comparePeers([tech,item])
  const reply=peerAnswer([tech,item],'服务公司的验收如何').join('')
  assert.match(reply,/统一行情服务范围/)
  assert.match(reply,/有条件通过/)
  assert.doesNotMatch(reply+result.overall.why+result.read[4].title,/延期|未按期/)
  assert.match(result.read[4].action,/条件/)
  assert.match(comparePeers([tech,{...item,due:5}]).read[4].why,/另有/)
})
test('直属队伍按组织去重，同一个部门缺编且管理计划未配齐只占一个位置',()=>{
  const data=comparePeers([{...tech,managers:2,manager_plan:3,assessed:10,gap:1,unregistered:1},ops])
  assert.equal(data.team[0].count,1)
  assert.equal(data.team[2].count,1)
  assert.match(peerAnswer([tech,ops],'哪些单位需要补编？').join(''),/技术公司/)
  assert.match(peerAnswer([tech,ops],'营业部高负荷吗').join(''),/只比较直属单位/)
})

test('同分并列，单位自身历史可比时保留组织调整前的基数，当前不匹配不借用',()=>{
  const parent={...tech,prior_rate:100}
  const ref=benchmark([hq,parent,{...ops,hours_n:1200}],[1])
  const row={...tech,path:[1,0],label:'产品部'}
  assert.deepEqual([ref.rank,ref.size,ref.average],[1,2,120])
  assert.equal(comparePeers([row],ref).running.year,100)
  assert.equal(comparePeers([{...row,hours_n:1000}],ref).running.year,null)
  assert.equal(benchmark(units,[0]),undefined)
})
