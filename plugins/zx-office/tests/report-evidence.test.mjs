import test from 'node:test'
import assert from 'node:assert/strict'
import {beginOutline,streamedTitles} from '../src/outline-stream.ts'
import {checkSource,reviewFacts,reviseOutline,reviewMessage} from '../src/report-evidence.ts'

test('input and streamed titles are separate, incomplete strings and brief fragments stay hidden',()=>{
  const plan=beginOutline('创建《复盘》\n门店：到店38人\n要求：10页',10)
  assert.deepEqual(plan,{title:'复盘',topics:['门店'],titles:[],count:10,reviewing:false})
  const text=JSON.stringify({title:'ignored',pages:[{title:'核实"口径"',brief:'"title":"secret"'},{title:'行动'}]})
  assert.deepEqual(streamedTitles(text.slice(0,-4),10),['核实"口径"'])
  assert.deepEqual(streamedTitles(text,2),['核实"口径"','行动'])
  assert.deepEqual(streamedTitles(text,1),['核实"口径"'])
})
test('checks do not turn missing information into observed failures',()=>{
  assert.equal(checkSource('签到143人',[{page:6,text:'是否有现场记录？\n需核对记录是否完整。签到143人'}]).length,0)
  assert.equal(checkSource('签到143人',[{page:6,text:'签到143次。无现场记录。流程未固化。'}]).length,3)
  assert.equal(checkSource('无现场记录。',[{page:6,text:'无现场记录。'}]).length,0)
})
test('only precisely grounded, in-scope edits are applied at the actual page offset',async()=>{
  const pages=[{title:'活动',brief:'签到143人。无现场记录。'}]
  const result=await reviewFacts('签到143人',[{page:6,text:pages[0].brief}],async()=>({ok:true,text:JSON.stringify({issues:[
    {page:6,quote:'无现场记录',fix:'是否可调取现场记录？'},
    {page:7,quote:'签到',fix:'付费'},
    {page:6,quote:'签到143人',fix:'签到153人'},
    {page:6,quote:'签到143人',fix:'签到'}
  ]})}))
  assert.equal(result.verified,false)
  assert.equal(reviseOutline(pages,6,result),1)
  assert.equal(pages[0].brief,'签到143人。是否可调取现场记录？。')
  assert.match(reviewMessage('大纲',result,1),/人工复核/)
})
test('invalid reviewer output is never presented as a pass',async()=>{
  for(const run of [async()=>({ok:false}),async()=>({ok:true,text:'{}'}),async()=>{throw Error('timeout')}]){
    const result=await reviewFacts('购书97册',[{page:1,text:'购书91册'}],run)
    assert.match(reviewMessage('成稿',result),/人工复核[\s\S]*91册/)
  }
})
