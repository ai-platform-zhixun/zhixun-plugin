import test from 'node:test'
import assert from 'node:assert/strict'
import {deliveryIndex} from '../src/web/delivery.ts'

test('immutable source, separate original and a single working copy per revision',async()=>{
  const bytes=Buffer.from('office')
  const source='a'.repeat(64)
  const rows=[]
  let changed=false
  const store=async(name,delivery)=>{
    const row={name,delivery,key:rows.length}
    rows.push(row)
    return row
  }
  const open=deliveryIndex(async()=>rows,async()=>changed)
  const run=(version='',body=bytes)=>open(source,body,'会议.docx',version,store)
  const [first,again]=await Promise.all([run(),run()])
  assert.equal(first.file.key,again.file.key)
  assert.equal(rows.length,1)
  changed=true
  assert.equal((await run()).changed,true)
  assert.equal((await run('working')).file.key,0)
  assert.equal((await run('original')).file.key,1)
  assert.equal((await run('working')).file.key,0)
  assert.equal((await run('',Buffer.from('changed'))).file.key,2)
  await assert.rejects(open('../a',bytes,'草稿.docx','',store))
  await assert.rejects(run('other'))
  assert.equal(rows.length,3)
})
