import test from 'node:test'
import assert from 'node:assert/strict'
import { readEmployee } from '../src/employee-reading.ts'
import { employeeReview, questionGroups } from '../src/employee-review.ts'
import { apply } from '../dist/index.js'

test('智能产品部逐人核对专业经历、绩效与独立潜力，全部推荐问题均不得展示事务性工作', {
  skip: process.env.HR_VERIFY_PRODUCT_STAFF !== '1',
}, async () => {
  let api
  apply({ effect: f => f(), get: () => ({ fetch: { register: r => { api = r; return () => {} } } }) })
  async function read(employee) {
    const response = await api.fetch(new Request('http://localhost' + api.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(employee ? { employee } : { path: [] }),
    }))
    assert.equal(response.status, 200)
    return response.json()
  }
  const group = await read()
  const team = group.directory.filter(m => m.unit === '飞创公司' && m.department === '智能产品部')
  assert.equal(team.length, 22)
  const forbidden = /会后议题|会后决议|会后跟踪|会议流程[试使]用记录|（首轮）|（复验）|待办整理|成果贡献|已确认的贡献|实际处理过程|分工与角色|履职验证|模拟评价机构/
  let rated = 0, placed = 0, sustained = 0, twoYears = 0
  let joinedThisMonth = 0
  for (const m of team) {
    assert.ok(!m.record)
    const { profile, revision } = await read(m.id)
    assert.equal(revision, group.revision)
    assert.equal(profile.title, m.name)
    assert.equal(profile.sections.length, 7)
    const tables = profile.sections.flatMap(s => s.tables)
    const values = name => (tables.find(t => t.title === name)?.rows ?? []).map(r => r.values)
    assert.doesNotMatch(JSON.stringify(tables),forbidden)
    assert.ok(values('性格测评').length)
    assert.ok(values('本人申报').length)
    assert.ok(values('任职历程').length)
    for (const row of values('技能来源')) {
      assert.ok(row[2] !== 'RAG知识库构建' || row[4].slice(0, 4) >= '2020')
    }
    const x = readEmployee({profile,member:m,directory:group.directory,catalog:group.catalog,when:group.date})
    assert.ok(x.isExecutive)
    const p=x.performance
    assert.equal(p.year,2025)
    assert.deepEqual(p.team,{count:17,grades:[3,2,11,1]})
    assert.deepEqual(p.company,{count:394,grades:[70,122,171,31]})
    assert.equal(x.outputs.length,0)
    if(p.series[0] && p.series[0].level>=0) rated++
    if(p.grid) placed++
    if(p.streak>=3) sustained++
    if(p.streak===2){
      twoYears++
      assert.match(p.summary,/原岗/)
      assert.equal(p.tag,'连续两年优秀')
    }
    if (x.home.生效日.slice(0,7)===group.date.slice(0,7)) {
      joinedThisMonth++
      assert.equal(p.grid,undefined)
    }
    for(const item of questionGroups.flatMap(g=>g.items)){
      const reply=employeeReview(x,item.question)
      assert.equal(reply.key,item.key)
      assert.equal(new Set(reply.panels.map(panel=>panel.index)).size,3)
      assert.doesNotMatch(JSON.stringify(reply),forbidden)
    }
    const box=employeeReview(x,'绩效九宫格怎么判断？')
    assert.equal(box.panels[0].index,4)
    assert.ok(box.conclusion.includes(p.grid?'潜力'+p.grid.potential:'暂不定位'))
  }
  assert.deepEqual([joinedThisMonth,rated,sustained,twoYears],[2,17,0,1])
  // The independent local example is optional and must be absent on hosts without the sidecar.
  assert.equal(placed,process.env.HR_VERIFY_TALENT==='1'?16:0)
})
