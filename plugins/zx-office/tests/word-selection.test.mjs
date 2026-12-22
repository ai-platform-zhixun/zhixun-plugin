import test from 'node:test'
import assert from 'node:assert/strict'
import {selectionIntent,selectionReadScope,selectionContext} from '../src/word-selection.ts'
import {requiresSelection} from '../src/word-draft.ts'

test('selection starters stay local when selection disappears before send',()=>{
  for(const prompt of ['润色选中文字','精简选中文字，保留关键事实','解释选中文字','只给选中文字的修改建议']){
    assert.ok(requiresSelection(prompt),prompt)
  }
})

test('a reference to the document does not grant a whole-document edit',()=>{
  for(const text of ['请参考全文润色这句话','结合全文，帮我把这句改得更正式','按照更正单只改这里的数字']){
    assert.equal(selectionIntent(text),'edit',text)
  }
  for(const text of ['请润色全文','整篇都需要修改','全文里的数字统一替换成零']){
    assert.equal(selectionIntent(text),'document',text)
  }
  for(const text of ['如何改写这段','这段需要润色吗？','只给建议，先别动正文','解释一下','请润色，不要改正文','核对一下这个数字']){
    assert.equal(selectionIntent(text),'answer',text)
  }
})

test('an explicit read limit wins over requests for broader context',()=>{
  assert.equal(selectionReadScope('请参考全文润色选区','nearby'),'document')
  assert.equal(selectionReadScope('请参考全文润色选区','selected'),'selected')
  assert.equal(selectionReadScope('只读选区，帮我润色','document'),'selected')
  assert.equal(selectionReadScope('不要参考全文','nearby'),'nearby')
  assert.equal(selectionReadScope('润色这句','nearby'),'nearby')
})

test('selection context always uses the masked view and leaves the write target unchanged',()=>{
  const doc={toJSON:()=>({}),content:{size:60},resolve:n=>({depth:1,before:()=>20,after:()=>40}),
    childBefore:()=>({node:{nodeSize:10}}),childAfter:()=>({node:{nodeSize:10}})}
  const range={from:24,to:30,startIndex:2,endIndex:2}
  const base={startIndex:2,endIndex:2,selected:'masked 24-30'}
  const calls=[]
  const read=choice=>selectionContext(doc,range,choice,(_,a,b)=>{
    calls.push([a,b])
    return 'masked '+a+'-'+b
  })
  assert.deepEqual(read('selected'),base)
  assert.deepEqual(calls,[[24,30]])
  assert.deepEqual(read('nearby'),{...base,before:'masked 10-24',after:'masked 30-50'})
  assert.deepEqual(read('document'),{...base,document:'masked 0-60'})
})
