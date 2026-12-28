import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decorate} from '../src/reading-basis.ts'
import {scenarios} from '../src/reading-examples.ts'
import {catalogPlans,corePlans,newPlan,flow,scopeRows,blockers,promptFor} from '../src/demo-rules.ts'
import {dimensionOf,dimensions,origins,portraitKeys} from '../src/portrait-tags.ts'
import {derive,supportsCondition} from '../src/tag-condition.ts'
import {executeNow} from '../src/demo-queue.ts'
import {entries} from '../src/demo-results.ts'

const plans=catalogPlans()
test('Every portrait badge is traceable to its original subject and one of nine dimensions',()=>{
  const names=plans.map(p=>p.names[p.focus])
  assert.equal(new Set(names).size,names.length)
  assert.equal(dimensions.length,9)
  assert.deepEqual(new Set(plans.map(dimensionOf)),new Set(dimensions))
  const all=[...corePlans(),...portraitKeys.map(key=>newPlan(key))].flatMap(origins)
  for(const s of scenarios){
    const displayed=[true,false].flatMap(mode=>{
      const r=decorate(s,s.id,mode)
      return [...r.tags,...r.dimensions.flatMap(d=>d.tags),...r.lead.map(v=>v.tag)]
    })
    for(const term of [...s.tags,...s.dimensions.flatMap(d=>d.tags),...s.lead.map(v=>v.title),...displayed]){

      assert.ok(all.some(x=>x.subject===s.name&&(x.label===term||x.aliases?.includes(term))),s.name+' / '+term)
    }
  }
})
test('Only reusable definitions are offered for management and new rules',()=>{
  const names=plans.map(p=>p.names[p.focus])
  assert.equal(names.length,36)
  assert.deepEqual(dimensions.map(d=>plans.filter(p=>dimensionOf(p)===d).length),[2,5,6,3,6,3,3,2,6])
  for(const name of ['演练改期','协助线路恢复','投入接近集团水平','制定验收方案','名校经历覆盖','40岁以下人员过半']){
    assert.ok(!names.includes(name),name)
  }
  const age=plans.find(p=>p.names[p.focus]==='40岁以下人员占比')
  assert.deepEqual(scopeRows(age).map(row=>row.values[0]),['51.6%','30.8%'])
  const cutoff=derive(age,'under40','40岁以下占比达到五成')
  assert.deepEqual(scopeRows(cutoff).map(row=>row.values.at(-1)),['命中','未命中'])
  assert.equal(scopeRows(plans.find(p=>p.names[p.focus]==='年内净增人数'))[0].values[0],'12 人')
})

test('Performance headcounts stay numeric for follow-up rules and never cross organization scope',()=>{
  const find=name=>plans.find(p=>p.names[p.focus]===name)
  const excellent=find('连续优秀人数')
  assert.deepEqual(scopeRows(excellent).map(row=>[row.subject,row.values[0]]),[['全集团','51 人'],['信息科技二部','5 人']])
  assert.equal(scopeRows(find('连续中低绩效人数'))[0].values[0],'2 人')
  const next=derive(excellent,'filter','至少十人')
  next.condition.value='10'
  assert.deepEqual(scopeRows(next).map(row=>row.values[1]),['命中','未命中'])
})
test('Each new definition supports inspection, conditions and an independent local run',()=>{
  for(const p of plans.filter(p=>p.topic.startsWith('portrait:'))){
    const stage=flow(p)[0]
    assert.equal(stage.target,dimensions.indexOf(dimensionOf(p))<4?'组织':'员工')
    assert.ok(stage.fields.length&&stage.rule&&origins(p).length)
    assert.ok(supportsCondition(p),stage.name)
    assert.ok(!promptFor(p).includes('undefined'))
    assert.equal(blockers(p,plans),'')
    const tag=derive(p,'reference','引用判定')
    assert.equal(scopeRows(tag)[0].values[1],'命中',stage.name)
    const job=executeNow(p,86,plans,1000)
    const results=entries([job])
    assert.equal(results.length,scopeRows(p).length)
    for(const result of results)assert.ok(result.row.evidence[0]&&result.proofs[0].source)
  }
})
