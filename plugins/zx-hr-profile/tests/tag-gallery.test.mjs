import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogPlans,blockers,scopeRows,signalFor,flow,completedFor,resolvePlan} from '../src/demo-rules.ts'
import {derive,conditionError,sourceOptions} from '../src/tag-condition.ts'
import {executeNow} from '../src/demo-queue.ts'
import {entries} from '../src/demo-results.ts'

const all=catalogPlans()
const base=all.find(p=>p.names[p.focus]==='高学历人员占比')
const tag=derive(base,'copy-1','高学历占比过半')
const limit=n=>({...tag,condition:{...tag.condition,value:String(n)}})
test('An independent rule computes hits, exact boundaries and evidence without modifying the base',()=>{
  assert.deepEqual(scopeRows(limit(50)).map(r=>r.values.at(-1)),['未命中','命中'])
  assert.deepEqual(scopeRows(limit(38.7)).map(r=>r.values.at(-1)),['命中','命中'])
  assert.deepEqual(scopeRows(limit(80)).map(r=>r.values.at(-1)),['未命中','未命中'])
  assert.equal(flow(tag).at(-1).target,'组织')
  assert.equal(signalFor(limit(50),scopeRows(limit(50))[1],tag.focus),'达标')
  assert.equal(scopeRows(base)[0].values.at(-1),'38.7%')
  for(const n of ['','NaN','-10','101'])assert.ok(conditionError(limit(n)))
})
test('A completed run appears in the gallery and follows the actual rule into insights',()=>{
  const p=limit(50)
  const job=executeNow(p,99,[p,...all],900)
  assert.equal(completedFor(p,[job]),job)
  assert.equal(entries([job]).length,2)
  assert.match(entries([job])[1].row.finding,/71.2%.*50%.*命中/)
  assert.equal(entries([job])[1].proofs.at(-1).references[0],'高学历人员占比')
  assert.ok(blockers(p,[p,...all.map(v=>v===base?{...base,version:2}:v)]))
  assert.ok(blockers(p,[p,...all.map(v=>v===base?{...base,enabled:[true,false]}:v)]))
  assert.equal(completedFor(limit(95),[job]),undefined)
  assert.ok(blockers(p,[p]))
})
test('Employee rules filter out organization aggregates and do not count missing evidence as a miss',()=>{
  const source=all.find(p=>p.names[p.focus]==='持续高绩效')
  const p=derive(source,'new','优秀员工')
  const rows=scopeRows(resolvePlan(p,[...all,p]))
  assert.ok(rows.every(r=>!['全集团','信息科技二部'].includes(r.subject)))
  assert.equal(rows.find(r=>r.subject==='张晨').values.at(-1),'待核对')
  assert.deepEqual(sourceOptions(source),['命中'])
})
