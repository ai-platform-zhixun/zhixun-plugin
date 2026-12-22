import assert from 'node:assert/strict'
import test from 'node:test'
import {selectionIntent,selectionTools} from '../src/word-selection.ts'
import {rewriteWarning} from '../src/word-language.ts'
import {safeReply,writingMode} from '../src/word-draft.ts'
import * as structure from '../src/word-structure.ts'

test('restricting a property does not revoke an explicit edit or grant one alone',()=>{
  for(const task of ['只改错字，不改原意。','帮我润色并纠正错别字，不要改变原意。','润色这一段，纠正错别字，不能改变事实。','请修改这句话，不要改数字。','第二条再短一些，别动另外两条。']){
    assert.equal(selectionIntent(task),'edit',task)
    assert.equal(writingMode(task,false,true),'selection',task)
  }
  for(const task of ['不改原意。','请别修改正文，给建议','不要改数字。','只解释问题，不改原意','帮我润色但不能改正文','润色可以吗？','不要修改这段内容','不要改数字，也不要动原文。','请润色，但不得改正文。','请不要再短一点。','请不要只改数字。','第二条不要改，其他条目也别动。','不要缩短原文','禁止改写正文，但可以提润色意见。'])
    assert.equal(selectionIntent(task),'answer',task)
})
test('reject changes of commitment and approval, allow equivalent qualifiers',()=>{
  const before='项目组计划于5月8日在2个测试环境开展模拟演练，目前尚未批准上线，相关申请仍在审核当中。'
  for(const [from,to] of [['尚未批准','尚未获批准'],['尚未批准','尚未获批'],['计划于','拟于'],['仍在审核当中','仍在审核中']])
    assert.equal(rewriteWarning(before,before.replace(from,to),false),'',to)
  for(const [from,to] of [['计划于','已于'],['计划于','将于'],['仍在审核当中','已通过审核'],['审核当中','审批中'],['审核当中','审核通过'],['2个','3个'],['测试环境','生产环境'],['5月8日','5月8日前'],['未批准','已批准']])
    assert.ok(rewriteWarning(before,before.replace(from,to),false),to)
})
test('exact repeated clauses may be shortened without dropping a distinct condition',()=>{
  const text='财务组计划于6月18日核对明细，相关材料仍在审核中，目前尚未付款，目前尚未付款。'
  const shorter='财务组计划于6月18日核对明细，相关材料审核中，尚未付款。'
  assert.equal(rewriteWarning(text,shorter,false),'')
  assert.ok(rewriteWarning(text.replace('目前尚未付款。','上月尚未付款。'),shorter,false))
  assert.ok(rewriteWarning(text,shorter.replace('尚未付款','已付款'),false))
})
test('selected tools describe the supplied JSON range and preserve native input schemas',()=>{
  const schema={type:'object',properties:{html:{type:'string'}}}
  const tools=['read_blocks','replace_selection','replace_blocks'].map(name=>({name,description:'Replace <sel> tag',inputSchema:schema}))
  for(const inline of [true,false]){
    const result=selectionTools(tools,{inline,whole:true})
    assert.equal(result.length,1)
    assert.equal(result[0].name,inline?'replace_selection':'replace_blocks')
    assert.doesNotMatch(result[0].description,/<sel>/)
    assert.match(result[0].description,/selected/)
    assert.match(result[0].description,/html/)
    assert.equal(result[0].inputSchema,schema)
  }
  assert.deepEqual(selectionTools(tools,{inline:false,whole:false}),[])
})
test('a raw operation is never a user-facing answer',()=>{
  for(const text of ['[4, 4, "财务组负责复核金额。", "replace_selection", 1, 1]','{"name":"replace_blocks","input":{"html":"<p>结果</p>"}}'])
    assert.doesNotMatch(safeReply(text),/replace_|财务/)
  for(const text of ['[1,2,3]','请解释 replace_selection 的含义。'])assert.equal(safeReply(text),text)
})
test('only an unambiguous item from the same generated list can be targeted',()=>{
  const rows=['（一）打印。','（二）记录。','（三）归档。']
  assert.equal(structure.itemIndex('第二条再短一些，别动另外两条。',rows),1)
  assert.equal(structure.itemIndex('请把第 3 项改得简洁些',rows),2)
  for(const s of ['第4项改写','第2条和第3条合并','第2条是什么？','第2条不要改','第一条、第二条删掉'])
    assert.equal(structure.itemIndex(s,rows),-1,s)
  assert.equal(structure.itemIndex('第二条再短些',['甲','乙']),-1)
})


test('a follow-up range excludes the label and surrounding paragraphs',()=>{
  const paragraph=(text,marks=[])=>({
    type:{name:'docParagraph'},attrs:{},textContent:text,nodeSize:text.length+2,
    content:{content:[{isText:true,marks}]}
  })
  for(const labels of [['一、','二、'],['1. ','2. '],['（一）','（二）'],['(1)','(2)']]){
    const nodes=['导语。',labels[0]+'准备。',labels[1]+'讲解步骤。','签名。'].map(s=>paragraph(s))
    const items={doc:{content:{content:nodes}},start:1,end:2}
    const task='请将第二条改得更简洁。'
    const start=nodes[0].nodeSize+nodes[1].nodeSize+1+labels[1].length
    assert.deepEqual(structure.followItem(task,items),{from:start,to:start+'讲解步骤。'.length,prefix:labels[1].trim()})
    for(const name of ['del','ins']){
      nodes[1]=paragraph(labels[0]+'准备。',[{type:{name}}])
      assert.equal(structure.followItem(task,items),undefined)
    }
    nodes[1]=paragraph(labels[0]+'准备。')
    nodes[2].attrs.blockRevision={kind:'deleted'}
    assert.equal(structure.followItem(task,items),undefined)
  }
})

test('keep original paragraph anchors only for unchanged plain replacements',()=>{
  const old={type:{name:'docParagraph'},textContent:'含税价 3.50 万元。',attrs:{}}
  const input={type:'docParagraph',content:[{type:'text',text:'含税价 '},{type:'text',text:'3.50 万元。'}]}
  assert.ok(structure.sameParagraph(old,input))
  for(const change of [{attrs:{alignment:'center'}},{type:'table'},{content:[{type:'text',text:old.textContent,marks:[{type:'bold'}]}]}])
    assert.equal(structure.sameParagraph(old,{...input,...change}),false)
  assert.equal(structure.sameParagraph({...old,textContent:'其他金额。'},input),false)
})
