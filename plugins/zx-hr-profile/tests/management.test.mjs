import test from 'node:test'
import assert from 'node:assert/strict'
import { peerSummary, branches, measures, workloadNote, questions } from '../src/management.ts'
import { catalog, standard, restore } from '../src/studio.ts'
test('只按已登记的分管关系合并部门，未登记不推断', () => {
  const leader = { name: '主管', code: 'a' }
  const departments = [{ i: 0, leader }, { i: 1 }, { i: 2, leader }, { i: 3, leader: { name: '主管', code: 'b' } }]
  assert.deepEqual(
    branches(departments).map((g) => g.items.map((v) => v.i)),
    [[0, 2], [1], [3]],
  )
  assert.equal(branches(departments)[1].leader, undefined)
})
test('周工时缺失不当零，差旅按人均，可用工时需匹配覆盖人数', () => {
  const a = { count: 10, present: 8, trips: 0, weeks: 0, hours: null, leave: 0 }
  assert.deepEqual(measures(a), [null, 0, 80, 0, 0, null, null])
  const b = { ...a, weeks: 8, hours: 45, trips: 15, availableHours: 320, availableWeeks: 8, lateCount: 0 }
  assert.deepEqual(measures(b), [45, 15, 80, 0, 1.5, 112.5, 0])
  assert.equal(measures({ ...b, availableWeeks: 9 })[5], null)
  assert.equal(measures({ ...b, availableHours: 0 })[5], null)
})
test('周投入不推断人员绩效，缺失、同值和有差异分别处理', () => {
  assert.match(workloadNote([{ hours: null }]), /没有/)
  assert.match(workloadNote([{ hours: 37 }, { hours: 37 }]), /相同/)
  assert.match(workloadNote([{ hours: 30 }, { hours: 40 }, { hours: 50 }, { hours: null }]), /20 小时/)
})
test('组织与员工每张子卡都有管理问题', () => {
  for (const id of Object.keys(catalog)) assert.ok(questions[id], id)
})

test('出差总数、人均与当日在岗分别指向正确对象，换图后可恢复', () => {
  const rows = [
    { label: '甲', count: 20, trips: 20, present: 19 },
    { label: '乙', count: 5, trips: 10, present: 2 },
  ]
  assert.match(peerSummary(rows, 1).brief, /甲.*20 次/)
  assert.match(peerSummary(rows, 4).brief, /乙.*2 次/)
  assert.match(peerSummary(rows, 2).brief, /乙.*40 %/)
  const p = standard('org', 4)
  assert.equal(p.order[0], 'compare')
  assert.equal(restore({ ...p, peerMetric: 4 }, 'org').peerMetric, 4)
})

import { SnapshotPool } from '../src/display.ts'
test('并排组织读取为模型保留一个请求位置，刷新取消排队的旧分支',async()=>{
  const calls=[]
  const releases=[]
  const pool=new SnapshotPool(async body=>{
    calls.push(body.id)
    return new Promise(resolve=>releases.push(resolve))
  })
  const tasks=[1,2,3,4].map(id=>pool.get({id}))
  const finished=Promise.allSettled(tasks)
  assert.deepEqual(calls,[1,2])
  releases[0](1)
  await tasks[0]
  assert.deepEqual(calls,[1,2,3])
  pool.reset()
  releases[1](2)
  releases[2](3)
  assert.equal((await finished)[3].status,'rejected')
  assert.deepEqual(calls,[1,2,3])
})
