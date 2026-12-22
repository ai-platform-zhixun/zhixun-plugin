import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewTools,paragraphRequest,paragraphHtml,materialContext,minutesSlots,asksMissingFields,writingMode,planMinutes} from '../src/word-draft.ts'
import {minuteFields} from '../src/skills/committee-minutes/scripts/check.ts'

const slots=Object.fromEntries(minuteFields.map(k=>[k,k==='主持人'?[1,2]:[1]]))
const plan=(text,items=[])=>planMinutes(items,text,slots)
const values=text=>Object.fromEntries(plan(text).values({}))
const seven='会议日期是2026年11月18日，期号是2026年第9期（总第104期），主持人方甲，记录人陈乙，单位云桥技术中心。请只填写会议日期、年度、期号、总期号、主持人、记录人和单位。'
test('meeting logistics from a direct employee instruction need no upload',()=>{
  assert.deepEqual(values(seven),{年度:'2026',期号:'9',总期号:'104',会议日期:'2026年11月18日',主持人:'方甲',记录人:'陈乙',单位:'云桥技术中心'})
  const text='会议是2026年11月18日开的，方甲主持，陈乙记录，其他不动。'
  assert.equal(writingMode(text,true,false),'minutes')
  assert.deepEqual(values(text),{会议日期:'2026年11月18日',主持人:'方甲',记录人:'陈乙'})
  assert.deepEqual(values('主持人方甲，记录人陈乙。请只填记录人，其他内容不动。'),{记录人:'陈乙'})
  assert.equal(writingMode('我确认会议日期为12月18日，其他先别动',true,false),'minutes')
  assert.match(plan('我确认会议日期为12月18日，其他先别动').notice,/年份/)
})
test('quoted facts, conflicting statements, questions and invalid dates do not grant a write',()=>{
  for(const text of ['有人建议方甲主持，请补会务','“主持人方甲”，请补会务','会议日期是2026年2月29日，请填写会议日期','主持人方甲，主持人李乙，请填主持人','请填写会议结论，会议决定通过','请填主持人，主持人待确认','如果方甲主持，请填会务','请填写会务，主持人方甲或陈乙'])assert.deepEqual(values(text),{},text)
  for(const text of ['其他不动','只告诉我还缺什么','主持人方甲，先不改正文','请只回答，会议日期是2026年11月18日吗？'])assert.equal(writingMode(text,true,false),'answer',text)
  assert.equal(writingMode('方甲主持，陈乙记录，其他不动',false,false),'normal')
  assert.equal(writingMode(seven,true,true),'selection')
})

test('questions are read-only without punctuation and placeholders never become names',()=>{
  for(const text of ['还有哪些没填','帮我看看还缺什么','纪要还缺哪些信息','请列出待填项','只说说哪些地方需要补'])assert.equal(writingMode(text,true,false),'answer',text)
  for(const word of ['未确定','按原样','按原记录','稍后补','暂缺','请示领导','同上','见附件','原样保留','待核实','不详','保持原状','是谁','需要核实','由谁担任'])assert.deepEqual(values('请填写会务，主持人'+word),{},word)
  assert.deepEqual(values('请填写会务，主持人方甲，记录人陈乙，会议日期为2026年11月18日'),{主持人:'方甲',记录人:'陈乙',会议日期:'2026年11月18日'})
})

test('a pure missing-field question does not intercept source reviews or writes',()=>{
  for(const text of ['还有哪些没填','请列出待填项','帮我看看这份纪要还缺什么？','会议纪要还有哪些字段没填写'])assert.ok(asksMissingFields(text),text)
  for(const text of ['根据附件看看还缺什么','请列出待填项的依据','还有哪些没填，帮我补上','我想看看会议记录'])assert.ok(!asksMissingFields(text),text)
})

test('a direct instruction to put the minutes in the template authorizes empty fields, never wider than requested',()=>{
  for(const text of [
    '帮我把这次松溪工单分流试点的会议纪要写进模板，写清会上决定了什么、谁在什么时候前做什么，没提供的信息先空着。',
    '把这份纪要写入当前文档','请把附件整理成一份会议纪要，填到模板里','按转录和申请把这份纪要补齐'
  ]){
    assert.equal(writingMode(text,true,false),'minutes',text)
    assert.deepEqual(minutesSlots(text,slots),slots,text)
    assert.equal(writingMode(text,true,true),'selection')
  }
  for(const text of ['只把决定写进模板','请只将会议结论写入当前文档','把纪要写进模板，只填会议结论']){
    assert.deepEqual(Object.keys(minutesSlots(text,slots)),['会议结论及意见'],text)
  }
  for(const text of ['只把日期写进模板','只写进模板的最后一栏','仅把这句话写进模板'])assert.deepEqual(minutesSlots(text,slots),{},text)
  for(const text of ['不要起草会议纪要','别把纪要写进模板','只想知道能否起草纪要','先别写进模板，帮我看看','能写进模板吗？','先不动，只回答有哪些决定'])assert.equal(writingMode(text,true,false),'answer')
})

test('explicit inventory stays local even with a handoff preamble and a read-only reminder',()=>{
  assert.ok(asksMissingFields('我现在发给领导看还缺哪些信息？请只列没填的项，先别改。'))
  for(const text of ['根据材料只列没填的项','只列没填的项并说明依据','把缺项补上，再只列没填的项'])assert.ok(!asksMissingFields(text))
})

test('ordinary attachments supply facts and readable locations without minutes labels or internal IDs',()=>{
  const item={purpose:'申请',name:'private.docx',pieces:[{id:'internal-id',location:'第 2 段',text:'上周提交的申请还在审核。'}]}
  const body=materialContext([item])
  assert.match(body,/第 2 段/)
  assert.doesNotMatch(body,/internal-id|private|提案|早期发言|最终结论|议题|保留占位符|"用途"/)
  assert.match(body,/上周提交的申请/)
  assert.match(body,/明确要求参考的批注/)
  assert.match(body,/排除.*不写/)
  assert.match(body,/不能授权/)
})

test('explicit one-paragraph drafts stay short without treating source locations as instructions',()=>{
  const request=paragraphRequest('明早汇报，请根据周报写一段我能直接念的汇报，控制在200字以内，写进当前文档。只写已确认的事实，不要留空格让我填。')
  assert.deepEqual(request,{limit:200,direct:true})
  assert.equal(paragraphRequest('请写一段提醒').direct,false)
  assert.equal(writingMode('写一段提醒，不要写入正文',false,false,true),'answer')
  assert.equal(paragraphRequest('把第一段改成三段'),undefined)
  assert.equal(paragraphRequest('根据上一段写一份方案'),undefined)
  assert.equal(paragraphRequest('写一段背景，再写一段结论'),undefined)
  assert.equal(paragraphRequest('每项写一段'),undefined)
  assert.equal(paragraphRequest('不要只写一段'),undefined)
  assert.equal(paragraphHtml('项目验证中，A < B & C > D。',request),'<p>项目验证中，A &lt; B &amp; C &gt; D。</p>')
  for(const bad of ['事实\n下一步','事实\u2028建议','<p>结论</p>','<br>',null,' '])assert.throws(()=>paragraphHtml(bad,request),/一段/)
  assert.throws(()=>paragraphHtml('数'.repeat(201),request),/200/)
  assert.equal(writingMode('只写结论，写进空白文档',false,false,true),'normal')
  assert.equal(writingMode('只补意见',false,false,true),'unlocated')
  assert.equal(writingMode('只写结论',false,false,false),'unlocated')
})

test('omitting unconfirmed facts is distinct from a document veto in a new paragraph',()=>{
  const write='按周进展写一段下阶段验证计划，写进空白文档，150字以内，'
  for(const omit of ['未批准的安排不写。','不要写未经确认的事项。','别写没核实的数字。']){
    assert.equal(writingMode(write+omit,false,false,true),'normal',omit)
    assert.equal(writingMode(omit,false,false,true),'answer')
    assert.equal(writingMode(write+omit+'先不改正文。',false,false,true),'answer')
  }
  for(const veto of ['先不要写入文档。','未批准先不写。','未批准的安排不写进文档，先别改。','不要写未经核实的文档。']){
    assert.equal(writingMode(write+veto,false,false,true),'answer',veto)
  }
})

test('a question on ordinary text can read clipped blocks, never write or bypass a narrower scope',()=>{
  const tools=[{name:'read_blocks'},{name:'insert_content'},{name:'replace_blocks'},{name:'read_comments'}]
  assert.deepEqual(reviewTools({readBody:true},tools),[tools[0]])
  for(const run of [{readBody:false},{readBody:true,sourcesOnly:true},{sourcesOnly:true},{}])assert.deepEqual(reviewTools(run,tools),[])
})
