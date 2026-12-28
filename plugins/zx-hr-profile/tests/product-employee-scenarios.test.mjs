import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'

test('智能产品部合成快照按人区分职责、交付、反馈和经历，新入职人员不补写在岗成果', {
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
  const roles = new Set(), products = new Set(), details = new Set(), feedback = new Set()
  let joinedThisMonth = 0
  for (const m of team) {
    assert.ok(!m.record)
    const { profile, revision } = await read(m.id)
    assert.equal(revision, group.revision)
    assert.equal(profile.title, m.name)
    assert.equal(profile.sections.length, 7)
    const tables = profile.sections.flatMap(s => s.tables)
    const values = name => (tables.find(t => t.title === name)?.rows ?? []).map(r => r.values)
    assert.ok(!/（首轮）|（复验）|会议流程[试使]用记录|年度考核V1|模拟评价机构/.test(JSON.stringify(tables)))
    assert.equal(values('五因素性格测评').length, 1)
    assert.ok(!values('实际处理过程').some(r => r[1] === '亲自处理'))
    if (values('职责接续').some(r => r[3] < group.date)) {
      assert.doesNotMatch(profile.sections[0].detail, /计划于/)
    }
    const claims = values('本人申报')
    assert.ok(claims.length)
    assert.ok(claims.every(r => r[6]?.length >= 9 && !r[6].endsWith(' · ' + r[2])))
    for (const row of values('技能来源')) {
      assert.ok(row[2] !== 'RAG知识库构建' || row[4].slice(0, 4) >= '2020')
    }
    const contributions = values('已确认的贡献')
    const duties = values('分工与角色')
    assert.equal(duties.length, contributions.length)
    const start = values('岗位与职责').find(r => r[1] === m.department && r[2] === '主岗' && !r[4])?.[3]
    assert.match(start, /^\d{4}-\d{2}-\d{2}/)
    if (start.slice(0, 7) === group.date.slice(0, 7)) {
      joinedThisMonth++
      assert.equal(contributions.length, 0)
    }
    for (const row of duties) roles.add(row[4])
    for (const row of contributions) {
      if (row[7] === '现岗') assert.ok(row[0] >= start)
      products.add(row[1])
      details.add(row[3])
      assert.ok(!duties.some(r => r[4] === row[3]))
    }
    for (const row of values('360 评价')) feedback.add(row.at(-1))
    if (m.specialty === '智能会议应用') {
      assert.ok(contributions.some(r => /议题.*材料/.test(r[1])))
      assert.ok(contributions.some(r => /会后.*跟踪/.test(r[1])))
    }
  }
  assert.deepEqual([joinedThisMonth, roles.size, products.size, details.size, feedback.size], [2, 40, 16, 40, 164])
})
