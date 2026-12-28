import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleReading,examples } from '../src/executive-reading.ts'
import { topicPage } from '../src/dimension-topics.ts'
import { work } from '../src/reading-basis.ts'
import { readFileSync } from 'node:fs'

test('九维专题有独立的事实、图、判读和适用方法，首页与维度共用摘要',()=>{
  let count=0
  for(const {id} of examples){
    const r=exampleReading(id)
    for(const [i,d] of r.dimensions.entries()){
      const page=topicPage(id,i,r)
      assert.equal(page.summary,d.summary)
      const {topics}=page
      assert.ok(topics.length>=2,id+d.name)
      assert.equal(new Set(topics.map(t=>t.name)).size,topics.length)
      assert.equal(new Set(topics.map(t=>t.insight)).size,topics.length)
      for(const t of topics){
        assert.ok(t.insight.length>6,t.name)
        assert.ok(t.plots.length&&t.plots.every(p=>p.points.length||p.rows.length),id+t.name)
        assert.ok(t.checks.length&&t.checks.every(([k,v])=>['比','拆','联','缺'].includes(k)&&v.length>4),t.name)
        assert.equal(t.checks.length,new Set(t.checks.map(c=>c[0])).size)
        assert.doesNotMatch(JSON.stringify(t),/undefined|NaN|Infinity|演示数据|复核岗位/)
      }
      if(i===r.dimensions.length-1)assert.ok(JSON.stringify(page).includes(String(work(id).at(-1).rate)))
      count++
    }
  }
  assert.equal(count,43)
})
test('集团看持续表现与新人，部门看交接，员工缺考核或缺月时不补数',()=>{
  const view=(id,i)=>JSON.stringify(topicPage(id,i,exampleReading(id)).topics)
  assert.match(view('group',2),/558.*51|51.*558/)
  assert.match(view('group',2),/6 人获过优秀.*23 人至少一次达到良好/)
  assert.match(view('dept',1),/独立主持/)
  assert.match(view('staff-gao',4),/32.*35.*38/)
  assert.match(view('staff-gao',4),/2 小时/)
  assert.doesNotMatch(view('staff-zhang',4),/\["(?:9|10) 月",\d|连续三个月|连续 3 个月/)
  assert.doesNotMatch(view('staff-zhang',3),/2025 年优秀|92\.4/)
  assert.equal(topicPage('unknown',1,exampleReading('dept')),undefined)
})
test('部门和集团沿用相同饱和度基准，出差采用同一期间和单位，不把加班写进学历',()=>{
  const values=(id,i)=>topicPage(id,i,exampleReading(id)).topics
  for(const id of ['group','dept']){
    const plots=values(id,3).flatMap(t=>t.plots)
    assert.equal(plots.find(p=>p.benchmark).benchmark,work('group').at(-1).rate)
    const trips=plots.find(p=>p.previous)
    const total=items=>items.reduce((sum,n)=>sum+n,0)
    assert.deepEqual([trips.unit,total(trips.previous),total(trips.points.map(p=>p[1]))],
      id==='group'?['人次',199,287]:['人天',18,22])
  }
  assert.doesNotMatch(JSON.stringify(values('staff-gao',0)[0]),/替班|演练时段|时值守|排班冲突/)
})
test('主洞察页复用两行功能栏，四维五维均为通栏',()=>{
  const css=readFileSync('src/reading-density.css','utf8')
  assert.doesNotMatch(css,/data-reading=true\][^{]*\{\s*& \.profile-ribbon/)
  assert.match(css,/\.rd-board \{display:grid;grid-template-columns:minmax\(0,1fr\)/)
})
