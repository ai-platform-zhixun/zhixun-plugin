import test from 'node:test'
import assert from 'node:assert/strict'
import {splitItems} from '../src/word-structure.ts'
import {selectionIntent} from '../src/word-selection.ts'

const p=(text,type='docParagraph')=>({type,attrs:{aiChanged:true},content:[{type:'text',text}]})
const lines=nodes=>nodes.map(n=>n.content.map(run=>run.text??'\n').join(''))
test('structural numbering survives different punctuation, line breaks and business content',()=>{
  for(const expected of [
    ['一、核对台账。','二、完成移交。'],
    ['工作安排：','（一）核对合同；','（二）登记异常。'],
    ['1. 检查 1.25 版。','2. 保留备份。'],
    ['1、核总额；','2、核税额；','3、做差异表。'],
    ['(1) 预算复核','(2) 发布结果'],
    ['一、项目进展','二、后续安排'],
    ['• 登记','• 复核'],
  ]){
    const raw=expected.join(/[。；]$/.test(expected[0])||expected[0].endsWith('：')?'':'\n')
    assert.deepEqual(lines(splitItems([p(raw)])),expected,raw)
  }
})
test('do not rewrite parallel references, versions, ordinary prose, headings, code or tables',()=>{
  for(const text of ['详见附件一、二、三。','一、二、三项已完成。','编号示例：“一、准备。二、复核。”','1.2 至 2.4 版本。','2026.12.18 至 2026.12.20','一、风险。三、附件。','一、风险。另见附件二、说明。','请选（一）或（二）执行。','一、核对。二、']){
    assert.deepEqual(splitItems([p(text)]),[p(text)],text)
  }
  const code={...p('一、登记。二、核查。'),attrs:{shadingFill:'eeeeee',borders:{}}}
  assert.deepEqual(splitItems([code]),[code])
  for(const type of ['docHeading','docListItem','docTable','docCodeBlock']){
    const original=p('一、登记。二、核查。',type)
    assert.deepEqual(splitItems([original]),[original])
  }
})
test('preserve formatting across a split marker and consume only structural breaks',()=>{
  const strong={type:'text',text:'一、开会。二',marks:[{type:'bold'}]}
  const block={...p(''),content:[strong,{type:'text',text:'、复盘。'},{type:'hardBreak'},{type:'text',text:'三、归档。'}]}
  const out=splitItems([block])
  assert.deepEqual(lines(out),['一、开会。','二、复盘。','三、归档。'])
  assert.deepEqual(out[1].content[0],{...strong,text:'二'})
  assert.equal(strong.text,'一、开会。二')
  assert.deepEqual(splitItems(out),out)
})
test('distinguish requests for structural edits from questions and read-only briefs',()=>{
  for(const task of ['把这段拆成三条','请分段','分点列出','拆成三条，不加标题','改写这段，不要拆分','分条写清楚','给这几项加上编号'])assert.equal(selectionIntent(task),'edit',task)
  for(const task of ['怎么分段？','只给建议，分点列出','不要分段','是否需要加上编号'])assert.equal(selectionIntent(task),'answer',task)
})
