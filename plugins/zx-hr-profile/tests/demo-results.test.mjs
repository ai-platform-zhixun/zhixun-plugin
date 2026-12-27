import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogPlans,newPlan,scopeRows} from '../src/demo-rules.ts'
import {initialQueue,counts,makeJob} from '../src/demo-queue.ts'
import {entries,queryResults,defaults,entryKey} from '../src/demo-results.ts'

test('Only completed subjects appear. Totals agree with the queue before grouping',()=>{
  const jobs=initialQueue()
  const all=entries(jobs)
  const totals=counts(jobs,catalogPlans())
  assert.equal(all.length,totals.org+totals.staff)
  assert.ok(all.length>60)
  assert.equal(new Set(all.map(e=>e.key)).size,all.length)
  assert.equal(all.filter(e=>e.org).length,totals.org)
  assert.ok(all.every(e=>e.job.phase===3&&e.proofs.every(s=>s.evidence&&s.fields.length&&s.value)))
  assert.equal(entries([makeJob(newPlan('load'),99)]).length,0)
})
test('Audience, source tag, search and business meaning use the same evidence as the detail',()=>{
  const all=entries(initialQueue())
  const list=queryResults(all,{...defaults,audience:'员工',topic:'load',text:'高帆',tag:'持续高负荷',tone:'预警'})
  assert.ok(list.length)
  assert.ok(list.every(e=>!e.org&&e.row.subject==='高帆'&&e.proofs.some(s=>s.signal==='预警')))
  assert.ok(queryResults(all,{...defaults,kind:'专题',text:'带教与演练记录'}).length)
  assert.deepEqual(queryResults(all,{...defaults,text:'无对应员工'}),[])
  assert.ok(queryResults(all,{...defaults,text:'#1'}).every(e=>e.job.id===1))
})
test('Equivalent results retain every batch. Changed versions and rules stay separate',()=>{
  const plan=newPlan('education')
  const job={...makeJob(plan,501),phase:3}
  const other={...job,id:502}
  const newer={...job,id:503,plan:{...plan,version:2}}
  const reports=entries([newer,other,job])
  const grouped=queryResults(reports,defaults)
  assert.equal(grouped.length,scopeRows(plan).length*2)
  const result=grouped.find(e=>e.key===entryKey(other.id,scopeRows(plan)[0].subject))
  assert.deepEqual(result.history.map(x=>x.job.id),[502,501])
  assert.ok(queryResults(reports,{...defaults,batch:'501'}).every(e=>e.job.id===501))
  assert.equal(queryResults(reports,{...defaults,merge:false}).length,reports.length)
})
