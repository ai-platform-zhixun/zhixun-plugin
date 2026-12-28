import assert from 'node:assert/strict'
import {test} from 'node:test'
import {apply} from '../dist/index.js'

test('飞创按主岗核对语言，轮岗前、中、后与入职前可追溯，其他单位隔离', {skip:process.env.HR_VERIFY_SKILLS!=='1'},async()=>{
  let api
  apply({effect:f=>f(),get:()=>({fetch:{register:r=>{api=r;return ()=>{}}}})})
  const get=async body=>{
    const r=await api.fetch(new Request('http://localhost'+api.path,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)}))
    assert.equal(r.status,200)
    return r.json()
  }
  const {directory}=await get({path:[]})
  const fc=directory.filter(m=>m.unit==='飞创公司')
  assert.equal(fc.length,435)
  assert.equal(fc.filter(m=>m.rotated).length,44)
  assert.ok(directory.every(m=>m.unit==='飞创公司'||(!('rotated' in m)&&!('currentSkills' in m))))
  const group=d=>fc.filter(m=>m.department===d)
  const ai=group('智能产品部')
  assert.equal(ai.filter(m=>m.rotated).length,18)
  assert.ok(ai.filter(m=>m.rotated).every(m=>!['总监','副总监'].includes(m.position)))
  assert.ok(fc.every(m=>!/提出改进|试验验证|方案复用|沟通表达|团队培养|资源统筹|任务分解/.test(m.skills)))
  const hr=group('人力资源部').map(m=>m.currentSkills).join('、')
  assert.match(hr,/薪酬核算/)
  assert.match(hr,/绩效考核/)
  for(const [d,lang,n] of [['交易产品部','C++',35],['业务产品部','Java',29],['智能产品部','TypeScript',8],['智能产品部','Python',15]]){
    const names=group(d).filter(m=>m.currentSkills.split('、').includes(lang))
    assert.equal(names.length,n,d+' '+lang)
    assert.ok(names.every(m=>m.skills.split('、').includes(lang)))
  }
  const table=(s,title)=>s.tables.find(t=>t.title===title)
  const {profile:team}=await get({path:ai[0].path})
  const rotations=table(team.sections[1],'轮岗经历').rows
  assert.deepEqual(rotations.map(r=>r.employee).sort(),ai.filter(m=>m.rotated).map(m=>m.id).sort())
  assert.ok(rotations.every(r=>r.values[3].startsWith('数据产品部')&&r.values[2]==='2026-01-01 至 今'&&r.values[7]===null))
  const langs=table(team.sections[1],'现岗技术使用').rows
  for(const lang of ['TypeScript','Python']){
    const values=langs.find(r=>r.values[0]===lang).values
    assert.equal(values[1],ai.filter(m=>m.currentSkills.split('、').includes(lang)).length)
    assert.equal(values.slice(2,6).reduce((a,b)=>a+b,0),values[1])
  }
  for(const person of [ai.find(m=>m.rotated),ai.find(m=>m.position==='总监'),
    ai.find(m=>m.specialty==='智能会议产品设计'),fc.find(m=>m.rotated&&m.department!=='智能产品部')]){
    const {profile:p}=await get({employee:person.id})
    const skills=p.sections[2]
    assert.equal(Boolean(table(p.sections[1],'轮岗经历')),person.rotated)
    const history=table(skills,'技能来源').rows
    const stages=new Set(history.map(r=>r.values[0]))
    assert.ok(stages.has('入职前')&&stages.has('现岗'))
    assert.equal(stages.has('轮岗前'),person.rotated)
    assert.equal(stages.has('返岗后'),person.rotated&&person.department!=='智能产品部')
    const claims=table(skills,'本人申报').rows
    assert.ok(claims.every(r=>['专业','专项技能'].includes(r.values[0])))
    assert.equal(new Set(claims.map(r=>r.values[2])).size,claims.length)
    assert.equal(new Set(history.map(r=>r.values[2])).size,claims.length)
  }
})
