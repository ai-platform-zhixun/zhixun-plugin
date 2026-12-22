import test from 'node:test'
import assert from 'node:assert/strict'
import {starters,applyStarter,titleFont,formatDraft} from '../src/word-start.ts'

test('writing tasks follow the current scope and never remove manual notes',()=>{
  const [report,notice]=starters(false,false,true,false,[])
  const [attached]=starters(false,false,true,true,[])
  assert.match(attached.prompt,/所附材料/)
  assert.match(starters(true,true,true,true,[])[0].prompt,/选中/)
  assert.match(starters(false,true,false,true,[])[0].prompt,/当前模板/)
  assert.equal(starters(false,false,false,false,['继续写'])[0].prompt,'继续写')
  const note='下周复核\n保留 3 项'
  const first=applyStarter(note,report.prompt)
  assert.equal(applyStarter(first,notice.prompt,report.prompt),notice.prompt+'\n'+note)
  assert.equal(applyStarter(first,report.prompt,report.prompt),first)
  assert.ok(applyStarter('调整'+first,notice.prompt,report.prompt).endsWith('调整'+first))
})
test('use a locally available title font or an installed Chinese fallback',()=>{
  assert.equal(titleFont(['宋体','方正小标宋简体']),'方正小标宋简体')
  assert.equal(titleFont([]),'宋体')
})

test('only one leading title in a new ordinary document changes heading levels',()=>{
  const heading=level=>({type:'docHeading',attrs:{level}})
  const blocks=[heading(1),heading(2),{type:'docParagraph'},heading(3)]
  assert.equal(formatDraft(blocks,false),blocks)
  const list=[heading(1),heading(1)]
  assert.equal(formatDraft(list,true),list)
  assert.deepEqual(formatDraft(blocks,true).map(p=>p.attrs?.styleId),['Title','Heading1',undefined,'Heading2'])
})
