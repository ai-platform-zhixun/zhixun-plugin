import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles}=await build({entryPoints:['src/peer-insights.ts'],platform:'node',format:'esm',bundle:true,write:false})
const {comparePeers,validatePeers,peerAnswer}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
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
  assert.match(peerAnswer(rows,'算法工程师的负荷如何')[0],/只比较直属部门/)
  assert.match(peerAnswer(units,'智能产品部负荷如何')[0],/只比较直属单位/)
  assert.match(peerAnswer(units,'技术公司的负荷如何')[0],/持续高负荷/)
})
