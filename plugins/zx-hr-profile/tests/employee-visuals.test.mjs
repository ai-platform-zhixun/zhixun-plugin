import assert from 'node:assert/strict'
import test from 'node:test'
import { layoutSkills, loadHistory } from '../src/employee-visuals.ts'

test('按结算月回溯半年，遗漏月份、空值和重复月份一律不补零或跨月相连',()=>{
  const series=loadHistory([{month:'2026-01',rate:30},{month:'2026-06',rate:104.2},
    {month:'2026-07',rate:null},{month:'2026-09',rate:106},{month:'2026-09',rate:102},
    {month:'2026-10',rate:106.5},{month:'2026-11',rate:108.9},{month:'2026-12',rate:98}],'2026-11')
  assert.deepEqual(series.months.map(m=>m.value),[104.2,null,null,null,106.5,108.9])
  assert.deepEqual(series.runs.map(r=>r.length),[1,2])
  assert.ok(series.max>108.9&&series.min<104.2)
  assert.equal(loadHistory([], '2026-01').months[0].month,'2025-08')
  assert.equal(loadHistory([], '').runs.length,0)
})
test('云图核心居中，按熟练度定字号，垂直和水平词在各种宽度均有间隔',()=>{
  const sample='模型回归测试|自动化测试|Python|数据质量核对|验收设计|质量分析|SQL|大模型评测集构建|监管规则评测|标注规范|模型评测|评测集建设'.split('|')
    .map((name,i)=>({name,level:['精通','熟练','熟悉','了解'][Math.floor(i/3)],active:i<5}))
  const measure=(name,size)=>Array.from(name).reduce((n,c)=>n+(c.charCodeAt(0)<128?.6:1)*size,0)
  for(const width of [306,390,480,628,820]){
    const box=layoutSkills(sample,width,248,measure)
    assert.equal(box.length,12)
    assert.deepEqual(box,layoutSkills(sample,width,248,measure))
    assert.ok(new Set(box.map(w=>w.y)).size>4)
    assert.equal(box[0].x,width/2)
    assert.equal(box[0].name,'模型回归测试')
    assert.ok(box[0].size>box.at(-1).size)
    for(const a of box){
      assert.ok(a.size>=14&&a.x>=a.width/2&&a.x+a.width/2<=width&&a.y>=a.height/2&&a.y+a.height/2<=248)
      for(const b of box)if(a!==b)assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2||Math.abs(a.y-b.y)>=(a.height+b.height)/2)
    }
  }
  assert.deepEqual(layoutSkills([],640,240,measure),[])
})
test('窄卡片内保留核心技能的字号与全部次要技能的可读下限',()=>{
  const skills='业务需求分析|用户旅程|模型评估|用户体验设计|产品运营|数据分析|需求管理|流程设计|用户研究|数据治理|交互设计|场景建模|知识库建设|业务分析'.split('|')
    .map((name,i)=>({name,level:i<4?'熟练':'熟悉',active:true}))
  const words=layoutSkills(skills,294,166,(name,size)=>name.length*size)
  assert.equal(words[0].name,skills[0].name)
  assert.ok(words[0].size>=22&&words.every(w=>w.size>=14))
  assert.ok(words.length>=10)
})
