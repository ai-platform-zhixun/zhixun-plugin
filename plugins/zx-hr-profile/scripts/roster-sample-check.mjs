import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { liveReading } from '../src/executive-reading.ts'
import { hasCoverage, scopeAnswer } from '../src/scope-insights.ts'
import { signalsFor } from '../src/insight-signals.ts'

const sample = JSON.parse(readFileSync(0, 'utf8'))
const team = sample.pop()
assert.equal(sample.length,11)
assert.ok(liveReading(team, '交易产品一部').lead.every(p => p.text.length < 190))
for (const x of sample) {
  const b = x.person.基本信息
  const task = x.person.成就信息.个人贡献[0]
  const r = liveReading(x,b.姓名)
  assert.ok(hasCoverage(x) && !hasCoverage({...x,release:'other'}))
  assert.deepEqual(r.dimensions.map(d => d.name), ['基本信息','关键历练','能力素质','成就信息','工作投入'])
  assert.equal(new Set(r.lead.map(p => p.index)).size,5)
  for(const [i,d] of r.dimensions.entries()){
    assert.ok(d.tags.length && d.summary && d.proof.length && r.coverage.panels[i].length, d.name)
  }
  assert.doesNotMatch(JSON.stringify([r.lead,r.dimensions,r.employee.performance.rows,r.tags]),
    /undefined|NaN|本人|缺记录|最高学历为。|DCE试用|DCE博士后|在岗0个月|现岗0个月|null ·/)
  assert.ok(r.dimensions[1].summary.includes(task.事项))
  assert.ok(r.dimensions[3].summary.includes(task.个人贡献))
  assert.ok(scopeAnswer(r,'最近承担了什么工作？').includes(task.个人贡献))
  assert.ok(scopeAnswer(r,'这项工作下一步看什么？').includes(task.跟进))
  assert.ok(signalsFor(r).every(t => t.fact && t.source))
  assert.ok(r.review.groups.every(g => g.count >= 3 && g.scores.length === 6))
  assert.ok(r.review.groups[0].original.includes(task.事项))
  assert.equal(r.review.groups.length,task.带队 ? 3 : 2)
  if(b.登记岗位.endsWith('总监'))assert.equal(r.review.groups.length,3)
  if(!b.司龄整月){
    assert.equal(r.employee.performance.tag,'首年待考核')
    assert.doesNotMatch(r.dimensions[4].summary,/饱和度.*%|连续高负荷/)
  }
}
console.log('PASS 11 sampled profiles, five dimensions, results, feedback and follow-up')
