import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {kw,requireKw} from '../scripts/dev-paths.mjs'
import {withTurnReview} from '../scripts/turn-review.mjs'
import * as selection from '../src/word-selection.ts'
import * as language from '../src/word-language.ts'

const source='项目组计划在 5 个系统中开展相关的测试工作，目前正在积极进行测试的准备工作。'
const unverified='项目组计划在 5 个系统中开展相关的测试工作，目前已进入准备阶段，团队正积极协调测试环境、梳理测试用例并落实人员分工，为后续测试的顺利开展做好充分准备。'
test('21 and 07 use the same run inheritance for the first and split AI paragraphs',()=>{
  const file=join(kw,'apps/docs/src/renderer/ai/inherit-formatting.ts').replaceAll('\\','/')
  const raw=readFileSync(file,'utf8')
  const patched=withTurnReview(file,raw,(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b)})
  const attrs={font:'Arial',fontAscii:'Arial',eastAsiaFont:'仿宋',sizeHalfPoints:32,charSpacingTwips:-5,
    themeRFonts:'{"eastAsiaTheme":"minorEastAsia"}',styleId:'Body',rawRPr:'private revision'}
  const old={attrs:{styleId:'ZxMinutes1Resolution'},forEach:visit=>visit({isText:true,text:source,marks:[{type:{name:'docTextStyle'},attrs}]})}
  const rewrite=code=>{
    const js=requireKw('esbuild').transformSync(code,{loader:'ts',format:'cjs'}).code
    const mod={exports:{}}
    Function('module','exports','require',js)(mod,mod.exports,()=>({}))
    return first=>mod.exports.inheritFrom(old,{type:'docParagraph',content:[{type:'text',text:'会议决定'}]},{anchor:first,first}).content[0].marks[0].attrs
  }
  const output=rewrite(patched)
  const {rawRPr,...expected}=attrs
  for(const first of [true,false])assert.deepEqual(output(first),expected)
})
test('21 protect size and theme differences even with identical visible font names',()=>{
  const run=attrs=>({isText:true,marks:[{type:{name:'docTextStyle'},attrs}]})
  for(const key of ['sizeHalfPoints','themeRFonts','charSpacingTwips']){
    assert.ok(selection.mixedFonts([run({[key]:1}),run({[key]:2})]),key)
  }
})
test('expansion cannot invent facts or return a success message in place of an edit',()=>{
  assert.equal(selection.selectionIntent('请保持原意，展开选中的这句话。'),'edit')
  assert.ok(language.rewriteWarning(source,unverified,true))
  assert.ok(language.rewriteWarning('准备测试。','已完成演练，负责人到岗。',true))
  assert.ok(language.rewriteWarning('准备测试。','准备测试，采购设备。',true))
  assert.equal(language.rewriteWarning('计划开展测试。','计划在此基础上开展测试。',true),'')
  assert.equal(language.rewriteWarning(source,'项目组计划在 5 个系统中开展测试，正在做准备。',false),'')
  assert.equal(language.resolveLanguage(JSON.stringify({text:unverified}),source,'润色').replacement,undefined)
  assert.match(selection.editReceipt(false),/未修改/)
})
test('08 hide file paths and raw errors while preserving distinct recovery actions',async()=>{
  const {saveFailure}=await import('../src/word-save.ts')
  for(const [code,expected] of [['EBUSY',/占用.*关闭.*另存/],['EACCES',/权限.*另存/],['ENOSPC',/空间/],['unexpected',/另存/]]){
    const message=saveFailure(new Error(code+' C:\\private\\draft.docx'))
    assert.match(message,expected)
    assert.match(message,/保留/)
    assert.doesNotMatch(message,/private|EBUSY|EACCES|ENOSPC|C:\\/)
  }
})
