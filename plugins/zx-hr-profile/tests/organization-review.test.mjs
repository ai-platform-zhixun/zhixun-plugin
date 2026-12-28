import test from 'node:test'
import assert from 'node:assert/strict'
import { skillRows, skillDecision, workloadRows, rollout } from '../src/review-evidence.ts'

test('skill evidence separates unreported from below-reference assessments and groups bands',()=>{
  const s={team:{staffing:{posts:[{label:'算法工程师',register:[
    ['模型评测',0,3,0,2,0,0],['模型评测',1,2,0,2,0,0],['模型评测',2,1,0,0,1,0]
  ]}]}}}
  const [r]=skillRows(s)
  assert.deepEqual([r.total,r.below,r.missing,r.met,r.upper],[6,2,1,3,2])
  assert.match(skillDecision(r).advice,/专业评定/)
  assert.doesNotMatch(skillDecision(r).advice,/案例|误判|试做/)
  assert.deepEqual(skillRows({team:{}}),[])
})

test('monthly pressure uses the occupation at settlement and a zero denominator is unknown',()=>{
  const job={label:'甲',month:'2026-11',hours:[4,2,110],absence:[0,0]}
  const input={team:{staffing:{posts:[job]}},review:{pressure:[['甲',1]]}}
  const [r]=workloadRows(input)
  assert.equal(r.lasting,1)
  assert.equal(r.leave,null)
  assert.equal(r.rate>110,false)
})

test('a rollout recommendation needs a matched initiative and a valid monthly denominator',()=>{
  const s={review:{allocation:[['研发',2121,1890]],project:['跨模块代码联调',817]}}
  assert.match(rollout(s).analysis,/38.5%/)
  assert.match(rollout(s).advice,/长期.*调配/)
  assert.doesNotMatch(rollout(s).analysis,/试接|明年推广/)
  assert.equal(rollout({review:{...s.review,project:['其他项目',NaN]}}),undefined)
  s.review.allocation[0][1]=0
  assert.equal(rollout(s),undefined)
  assert.equal(rollout({}),undefined)
})
