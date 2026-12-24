import test from 'node:test'
import assert from 'node:assert/strict'
import {fontCommand} from '../src/word-font.ts'

test('explicit selection font commands are distinct from replacement',()=>{
  for(const s of ['调整字体为仿宋','请把选中文字的字体改为仿宋。','将选区设置为“仿宋”','字体换成 仿宋','改成仿宋','设为仿宋字体']){
    assert.equal(fontCommand(s),'仿宋',s)
  }
  assert.equal(fontCommand('字体调整为仿宋_GB2312'),'仿宋_GB2312')
  assert.equal(fontCommand('请将字体设置为Times New Roman'),'Times New Roman')
  assert.equal(fontCommand('字体改为不存在的字形'),false)
})

test('questions, bans, wider edits, quotes and mixed tasks cannot authorize a local write',()=>{
  for(const s of ['不要调整字体为仿宋','如何调整字体为仿宋？','调整字体为仿宋吗','调整字体为仿宋？','将全文字体改成仿宋','“调整字体为仿宋”','改成仿宋并缩短','把原句替换为仿宋','把仿宋改为宋体','字体改为仿宋，字号三号','请保留字体','改成审批通过']){
    assert.ok(!fontCommand(s),s)
  }
})
