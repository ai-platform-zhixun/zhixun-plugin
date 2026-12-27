import test from 'node:test'
import assert from 'node:assert/strict'
import { analysisGroups, panelMethod } from '../src/analysis-groups.ts'
import { exampleReading, examples } from '../src/executive-reading.ts'
import { topicPage } from '../src/dimension-topics.ts'

test('按方法重排不丢失、不复制原图组，保留组内顺序与关联对象',()=>{
  const panels=['同级组织比较','部门投入分布','出差与休假','哪些日期更需要安排现场接手','未知图组'].map((name,i)=>({name,count:i+1}))
  const result=analysisGroups([],panels)
  assert.deepEqual(result.map(g=>g.key),['比','拆','联','缺'])
  assert.deepEqual(result.map(g=>g.count),[1,7,3,4])
  assert.deepEqual(result.flatMap(g=>g.panels).sort((a,b)=>a.count-b.count),panels)
  assert.deepEqual(result[1].panels,[panels[1],panels[4]])
  assert.equal(panelMethod('轮岗与退休计划'),'缺')
  assert.equal(panelMethod('课程与任务时间对照'),'联')
  assert.deepEqual(analysisGroups([],[]),[])
})

test('一个子维度只进入一个有实际依据的主方法，其他适用分析留在洞察内',()=>{
  for(const {id} of examples){
    const r=exampleReading(id)
    for(const i of r.dimensions.keys()){
      const {topics}=topicPage(id,i,r)
      const groups=analysisGroups(topics,[])
      assert.deepEqual(groups.flatMap(g=>g.findings.map(t=>t.name)).sort(),topics.map(t=>t.name).sort())
      for(const g of groups)assert.ok(g.findings.every(t=>t.checks.some(([method])=>method===g.key)))
    }
  }
})
