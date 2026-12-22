import test from 'node:test'
import assert from 'node:assert/strict'
import {formatSummary} from '../src/review-format.ts'

test('review pane only reports verifiable changes on the format revision',()=>{
  const old={font:'宋体',sizeHalfPoints:28}
  const marks=[{type:{name:'rprChange'},attrs:{old}},{type:{name:'bold'}},
    {type:{name:'docTextStyle'},attrs:{font:'仿宋',sizeHalfPoints:32}}]
  assert.equal(formatSummary(marks),'加粗、宋体 → 仿宋、14 → 16 磅')
  assert.equal(formatSummary(marks.slice(1)),'')
  assert.equal(formatSummary([{type:{name:'rprChange'},attrs:{old:null}},marks[1]]),'加粗')
  assert.equal(formatSummary([{type:{name:'rprChange'},attrs:{old:null}}]),'')
  assert.equal(formatSummary([{type:{name:'rprChange'},attrs:{old:{bold:true}}}]),'取消加粗')
})
