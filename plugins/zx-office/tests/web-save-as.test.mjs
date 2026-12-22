import assert from 'node:assert/strict'
import test from 'node:test'
import {saveName,pickLocal,writeLocal} from '../src/web/save-as.ts'

test('save name always matches kind, cancellation does not open a writer',async()=>{
  assert.equal(saveName('docs','第一版'),'第一版.docx')
  assert.equal(saveName('slides','季度报告.PPTX'),'季度报告.PPTX')
  for(const value of ['..','a.pdf','a.docx','con','bad/path','a.','a\0b'])assert.throws(()=>saveName('sheets',value))
  const handle=await pickLocal('新文件.xlsx',async options=>{
    assert.equal(options.suggestedName,'新文件.xlsx')
    assert.deepEqual(Object.values(options.types[0].accept),[['.xlsx']])
    throw new DOMException('cancel','AbortError')
  })
  assert.equal(handle,null)
  await assert.rejects(pickLocal('新文件.xlsx',async()=>({name:'wrong.docx'})))
})

test('browser write failure aborts the unfinished stream, never reports success',async()=>{
  const calls=[]
  const writer={write:async()=>{calls.push('write');throw Error('disk')},close:async()=>calls.push('close'),abort:async()=>calls.push('abort')}
  const handle={name:'new.docx',createWritable:async()=>writer}
  await assert.rejects(writeLocal(handle,new Blob(['a'])))
  assert.deepEqual(calls,['write','abort'])
})
