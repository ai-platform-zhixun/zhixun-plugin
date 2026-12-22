import test from 'node:test'
import assert from 'node:assert/strict'
import {categories,matchesWordTemplate,personalTemplate,visitLabel,wordTemplates} from '../src/word-templates.ts'

test('The writing homepage lists deployed Word masters',()=>{
  assert.deepEqual(wordTemplates.map(item=>item.id),['committee-minutes','open-source-review'])
  assert.deepEqual(categories,['全部','会议管理','技术评估'])
  assert.deepEqual(wordTemplates.map(t=>[t.title,t.category]),[['技术架构委员会会议纪要','会议管理'],['技术管理委员-开源引入模板','技术评估']])
  for(const query of ['开源评估','开源引入','技委会','技术架构委员会'])assert.ok(matchesWordTemplate(wordTemplates[1],query))
  assert.match(wordTemplates[0].text,/^【注意保管】\n# 技术架构委员会\n# 会议纪要/)
})

test('private templates reject blank or invalid fields and preserve user-provided text as text',()=>{
  for(const [title,body] of [['','text'],['name','  '],['name','x'.repeat(12001)],['name','a\0b']]){
    assert.throws(()=>personalTemplate(title,body))
  }
  const t=personalTemplate('  周报 ','# 周报\n<script>text</script>')
  assert.equal(t.title,'周报')
  assert.equal(t.text,'# 周报\n<script>text</script>')
})

test('old files never show a fabricated visit time',()=>{
  const now=Date.now()
  assert.equal(visitLabel(undefined,now),'')
  assert.equal(visitLabel(now+1000,now),'')
  assert.equal(visitLabel(now-600000,now),'10 分钟前')
  assert.equal(visitLabel(now-3600000,now),'1 小时前')
})
