import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scenario,topics} from '../src/demo-catalog.ts'
import {blockers,chain,focusPlan,fork,initialPlans,scopeRows,catalogPlans,resolvePlan,refreshText,completedFor,signalFor,signalError,recipeOf,withSignal} from '../src/demo-rules.ts'

test('Portrait demonstration keeps field requirements and upstream rules attached to each example',()=>{
  const plans=initialPlans()
  assert.equal(plans.length,topics.length)
  assert.equal(plans.flatMap(p=>p.names).length,15)
  for(const p of plans){
    const {stages,stories}=scenario(p.topic)
    for(const [i,s] of stages.entries()){
      assert.ok(s.fields.length>0&&s.refs.every(ref=>ref>=0&&ref<i))
      for(const row of scopeRows(focusPlan(p,i)))assert.ok(row.values[i]&&row.evidence[i])
    }
    for(const story of stories){
      assert.equal(story.evidence.length,story.values.length)
      assert.equal(chain(p,story).length,story.values.length)
    }
  }
  const performance=plans.find(p=>p.topic==='performance')
  const dept=scopeRows(performance).find(r=>r.subject==='信息科技二部')
  assert.deepEqual(dept.values,['5 人','3 人','2 人','66.7%'])
  assert.equal(scopeRows(performance).find(r=>r.subject==='张晨').values[0],'资料不足')
})

test('Tags in a topic keep independent schedules and copies track the current upstream state',()=>{
  const plans=catalogPlans()
  assert.equal(plans.length,117)
  const [employee,org]=plans
  assert.equal(refreshText(org),'定时 · 每月 1 日 09:00')
  const updated={...employee,frequency:'手动',degree:'仅博士',names:['博士学历',employee.names[1]],enabled:[false,true]}
  const live=[updated,...plans.slice(1)]
  const copy=fork(org,1,'org-copy')
  const resolved=resolvePlan(copy,live)
  assert.equal(resolved.names[0],'博士学历')
  assert.equal(resolved.degree,'仅博士')
  assert.equal(resolved.frequency,'定时')
  assert.match(blockers(resolved,[...live,resolved]),/请先启用「博士学历」/)
  assert.equal(refreshText(updated),'手动')
  assert.equal(employee.names[0],'高学历')
})

test('A tag only links to completed results for its own scope and matching inputs',()=>{
  const [employee,org]=catalogPlans()
  const history=[{id:1,phase:3,plan:employee}]
  assert.equal(completedFor(org,history)?.id,1)
  const copy=fork(org,1,'new')
  const pending={id:2,phase:0,plan:copy}
  assert.equal(completedFor(copy,[pending,...history]),undefined)
  assert.equal(completedFor({...org,degree:'仅博士'},history),undefined)
  assert.equal(completedFor(copy,[{...pending,phase:3},...history])?.id,2)
})

const match=(p,row,index)=>signalFor(p,recipeOf(p).stories[row],index)

test('The tag meaning describes a matching result, never a person, missing data or a total',()=>{
  const [, ,performance,,delivered,,,load]=catalogPlans()
  assert.equal(match(performance,2,0),'达标')
  assert.equal(match(performance,0,0),null)
  assert.equal(match(performance,5,0),null)
  assert.equal(match(delivered,3,2),null)
  assert.equal(match(delivered,4,2),null)
  assert.equal(match(load,2,1),'预警')
  const next=withSignal(load,{kind:'关注'})
  assert.equal(match(next,2,1),'关注')
  assert.equal(match(load,2,1),'预警')
  assert.equal(completedFor(next,[{id:1,phase:3,plan:load}]),undefined)
})

test('Numeric tags need an explicit, valid and inclusive boundary to show a signal',()=>{
  const metric=catalogPlans().find(p=>p.names[p.focus]==='成果应用率')
  assert.equal(match(metric,0,metric.focus),null)
  for(const limit of ['', '-1','101','nan'])assert.ok(signalError(withSignal(metric,{kind:'达标',limit})))
  const goal=withSignal(metric,{kind:'达标',limit:'62.5',op:'≥'})
  assert.equal(signalError(goal),'')
  assert.equal(match(goal,0,2),null)
  assert.equal(match(goal,1,2),'达标')
  assert.equal(match(withSignal(goal,{op:'≤',limit:'38.1',kind:'关注'}),0,2),'关注')
})

test('A task keeps its version and scope when an operator makes another tag or disables a dependency',()=>{
  const base=initialPlans()[0]
  const copy={...fork(base,0,'doctor'),degree:'仅博士',scope:'全集团'}
  assert.deepEqual(scopeRows(copy)[0].values,['70 人','4.6%'])
  assert.equal(scopeRows(copy).length,1)
  assert.deepEqual(scopeRows(base)[0].values,['593 人','38.7%'])
  assert.match(blockers(base,[{...base,enabled:[false,true]}]),/请先启用/)
  assert.match(blockers(base,[{...base,version:2}]),/版本已更新/)
  assert.equal(blockers(base,[base]),'')
})
