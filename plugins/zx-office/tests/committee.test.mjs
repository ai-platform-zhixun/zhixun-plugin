import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {officeSkills,wordPacks} from '../src/office-skills.ts'
import {inspect,skillName,validate,sections} from '../src/skills/committee-minutes/scripts/check.ts'
import {wordTemplates} from '../src/word-templates.ts'

const preview=wordTemplates.find(t=>t.title===skillName)
function lines(){
  const keys=Object.keys(sections)
  let pos=1
  return preview.text.split('\n').map((s,i)=>{
    const text=(keys[i]==='Imprint'?'示例单位':'')+s.replace(/^# /,'')
    const result={pos,text,length:text.length,key:keys[i]}
    pos+=text.length+2
    return result
  })
}
test('committee minutes finds actual slots and leaves intentional labels in place',()=>{
  const {findings,slots}=inspect(lines())
  assert.equal(findings.length,15)
  assert.equal(slots.主持人.length,2)
  assert.equal(slots.注意保管,undefined)
  assert.equal(slots.会议日期.length,1)
  assert.equal(slots.编发日期.length,1)
  assert.equal(slots.份数.length,1)
  const edited=lines().map(l=>({...l,text:l.text.replace('【主持人】',l.key==='Chair'?'乙':'甲')}))
  assert.ok(inspect(edited).findings.some(f=>f.message.includes('姓名')))
})
test('duplicate targets and missing paragraphs require review, never a blind replacement',()=>{
  const data=lines().filter(l=>l.key!=='Print')
  data.find(l=>l.key==='Brief').text+='【主持人】'
  data[0].text='【其他】'
  data[1].format='请核对字号'
  const {findings,slots}=inspect(data)
  assert.equal(slots.主持人,undefined)
  for(const message of ['缺少印制栏','请核对保管提示','请核对字号','位置重复'])assert.ok(findings.some(f=>f.message.includes(message)))
})
test('invalid periods, dates and nested placeholders cannot be inserted',()=>{
  for(const [key,value] of [['份数','-1'],['总期号','0'],['年度','20'],['会议日期','2027年2月29日'],['期号','1.2'],['议题','【议题】'],['记录人','甲\n乙'],['constructor','x']])
    assert.ok(validate(key,value))
  for(const [key,value] of [['编发日期','2028年2月29日'],['期号','10'],['份数','0'],['汇报情况','项目组提出建议。']])assert.equal(validate(key,value),'')
})
test('committee skill loads the standard, local exception and examples, honors administrator controls',async()=>{
  await assert.rejects(officeSkills({},undefined,'docs',skillName))
  assert.deepEqual(wordPacks({skills:{docs:{bundled:[]}}}),[])
  const body=wordPacks({}).find(p=>p.id==='docs.minutes').body
  for(const path of ['references/gb-t-9704-2012.md','references/layout.md','references/examples.md']){
    assert.ok(body.includes(readFileSync(new URL('../src/skills/committee-minutes/'+path,import.meta.url),'utf8').trim()))
  }
  assert.ok(body.includes('汇报材料仅能证明汇报内容')&&body.length<6000)
  assert.match(body,/10\.3/)
  assert.match(body,/单位例外.*宋体/)
  assert.match(body,/20 人.*不截断名单/)
  await assert.rejects(officeSkills({skills:{docs:{bundled:[]}}},undefined,'docs',skillName))
  for(const kind of ['sheets','slides'])assert.ok(!(await officeSkills({},undefined,kind)).entries.some(e=>e.name===skillName))
})

test('roster review counts people rather than departments and preserves all entries',()=>{
  const names=Array.from({length:21},(_,i)=>'员工'+(i+1))
  const groups=Array.from({length:5},(_,i)=>'部门'+i+'（'+names.slice(4*i,4*i+4).join('、')+'）')
  const review=(...values)=>{
    const data=lines().filter(l=>l.key!=='Attendees')
    values.forEach(text=>data.push({key:'Attendees',pos:170,text,length:text.length}))
    const issues=inspect(data).findings.filter(f=>f.message.includes('20 人'))
    assert.deepEqual(data.slice(-values.length).map(l=>l.text),values)
    return issues.length
  }
  const roster='参　加：'+groups.join('、')
  assert.equal(review(roster),0)
  assert.equal(review(roster.replace('员工20','员工20、员工21')),1)
  assert.equal(review(roster,'新组（员工21）'),1)
  assert.equal(review('参加：'+names.join('，')),1)
  assert.equal(review('参加：'+groups.join('、')+'、员工21'),1)
  assert.equal(validate('参会人员',names.join('、')),'')
})
