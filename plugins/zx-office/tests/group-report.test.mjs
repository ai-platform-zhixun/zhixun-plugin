import assert from 'node:assert/strict'
import test from 'node:test'
import {requestedCount,isReportRequest} from '../src/group-plan.ts'
test('creation intent respects explicit styling, existing edits and outline requests',()=>{
  assert.equal(isReportRequest('做一份四页中文PPT'),true)
  for(const text of ['仅修改PPT','做一份PPT，自由设计','请先给PPT大纲','做一份墨绿的PPT','如何制作PPT'])assert.equal(isReportRequest(text),false)
  assert.equal(requestedCount('共三十五页'),35)
  assert.equal(requestedCount('4 页'),4)
  assert.equal(requestedCount('做一份汇报'),undefined)
})
