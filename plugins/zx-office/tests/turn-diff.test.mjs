import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zxTextEdits } from '../src/turn-diff.ts'

test('contract rewrites preserve wording around amounts and locations',()=>{
  const old='应付12000元，交付地点上海'
  const edits=zxTextEdits(old,'应付12500元，交付地点苏州')
  assert.deepEqual(edits.map(e=>[old.slice(e.from,e.to),e.text]),[['12000','12500'],['上海','苏州']])
  assert.deepEqual(zxTextEdits(old,old),[])
})

test('word edits round trip insertions, removals, emoji and long text',()=>{
  const values=['','仅此一行','验收😀合格','付款期限为30日。','付款期限为45日。','👨‍👩‍👧‍👦','A B '.repeat(500),'C D '.repeat(500)]
  for(const before of values)for(const after of values){
    let s=before
    for(const edit of zxTextEdits(before,after).reverse()){
      s=s.slice(0,edit.from)+edit.text+s.slice(edit.to)
    }
    assert.equal(s,after)
  }
})
