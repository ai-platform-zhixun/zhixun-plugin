import assert from 'node:assert/strict'
import test from 'node:test'
import {replyCommand} from '../src/reply-transfer.ts'

test('same draft and compose commands on desktop and Web; only the web draft has a managed path',()=>{
  const text='# 总结\n正文'
  assert.deepEqual(replyCommand('docs',text),{op:'draft',data:{text}})
  assert.deepEqual(replyCommand('docs',text,'/office/test.docx'),{op:'draft',data:{text,blankPath:'/office/test.docx'}})
  for(const [kind,task] of [['sheets','请将以下资料整理为可核对的表格。'],['slides','根据以下资料制作一份演示文稿。']]){
    assert.deepEqual(replyCommand(kind,text),{op:'compose',data:{key:task+'\n'+text}})
    assert.throws(()=>replyCommand(kind,'x'.repeat(15001)))
    assert.equal(replyCommand(kind,'x'.repeat(15000)).op,'compose')
  }
  for(const input of [null,'','  ','x\0','x'.repeat(100001)])assert.throws(()=>replyCommand('docs',input))
  assert.throws(()=>replyCommand('other','hello'))
})
