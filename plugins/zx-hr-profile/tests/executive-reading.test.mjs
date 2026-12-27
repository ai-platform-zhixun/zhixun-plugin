import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleReading, examples, liveReading, readingReport, selectedExample } from '../src/executive-reading.ts'

const empty = { date:'2026-12-19', path:[], tags:[], count:0, units:[], depts:[], facts:{} }
const sim = { ...empty, edition:'simulation', version:'V1.3-20261219',release:'SIM-1.3-ORG-d9ef64951f0b22488e60f6823ae7b6a7bb35b063acfa58800a3cd58894ebdf2f',count:1532 }

test('集团、部门及七人共用结论，完整版只增补依据',()=>{
  assert.equal(examples.length,9)
  for (const {id} of examples) {
    const r = exampleReading(id)
    assert.deepEqual(r.dimensions.map(d=>d.name), id.startsWith('staff-') ?
      ['基本信息','关键历练','360评价','成就信息','工作投入'] : ['组织结构','人员配置','组织能力','工时投入'])
    const brief = readingReport(r,false)
    const full = readingReport(r,true)
    for (const d of r.dimensions) {
      assert.ok(d.tags.length && d.proof.length)
      assert.ok(brief.includes(d.summary.replaceAll('*','')))
      assert.ok(full.includes(d.summary.replaceAll('*','')))
      assert.ok(full.includes(d.proof[0].replaceAll('*','')))
    }
    assert.ok(full.length>brief.length)
    assert.doesNotMatch(full,/undefined|NaN|Infinity|本月晋升|复核岗位/)
    assert.deepEqual(exampleReading(id,true).dimensions,r.dimensions)
    assert.notEqual(exampleReading(id,true).lead[0].text,r.lead[0].text)
  }
  assert.match(readingReport(exampleReading('staff-zhang'),true),/跟岗/)
  assert.match(readingReport(exampleReading('dept'),true),/灾备/)
  const reordered=exampleReading('dept',true).lead
  assert.equal(reordered[1].index,2)
  assert.equal(reordered[1].cue,'9 → 11 人')
  assert.equal(reordered[4].cue,'22 人天')
})

test('直接按集团、部门和花名册当前人员展示，不能借用其他对象的内容',()=>{
  assert.equal(selectedExample(sim),'group')
  const dept={...sim,path:[0,1],units:[{label:'集团本部'}],depts:[{label:'另一部门'},{label:'信息科技二部'}],count:52}
  assert.equal(selectedExample(dept),'dept')
  for(const scope of [empty,{...sim,tags:[1]},{...sim,date:'2026-12-20'},{...sim,edition:'local'},
    {...sim,release:'different'}, {...dept,path:[0]}, {...dept,path:[0,0]}, {...dept,units:[{label:'其他单位'}]}]){
    assert.equal(selectedExample(scope),undefined)
  }
  for(const entry of examples.slice(2)){
    const person={基本信息:{姓名:entry.name,工号:'demo',单位:'集团本部',部门:'信息科技二部'}}
    assert.equal(selectedExample({...sim,person}),entry.id)
    assert.equal(selectedExample({...sim,person:{基本信息:{...person.基本信息,部门:'另一部门'}}}),undefined)
  }
  assert.equal(selectedExample({...sim,person:{基本信息:{单位:'集团本部',部门:'信息科技二部',姓名:'其他人'}}}),undefined)
})

test('稀疏快照不补写工作、客户、休假或员工能力，不能把缺月算作连续',()=>{
  const facts = {months:[{月份:'2026-11',工作日:15,工时:120},{月份:'2026-09',工作日:20,工时:90}]}
  for(const scope of [empty,{...empty,person:{基本信息:{}}},{...empty,facts},{...empty,facts,tags:[1]}]){
    const r = liveReading(scope,'测试范围')
    const words = readingReport(r,true)
    assert.equal(r.dimensions.length,scope.person?5:4)
    assert.doesNotMatch(words,/undefined|NaN|Infinity|飞泰|陈岳|复核岗位|年度晋升 4|连续高负荷|休假 0|环比上升/)
    if(scope.tags.length)assert.doesNotMatch(words,/114.3%/)
    else if(scope.facts.months)assert.match(words,/114.3%/)
  }
})
