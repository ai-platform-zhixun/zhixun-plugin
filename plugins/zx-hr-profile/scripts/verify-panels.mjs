import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'
import { liveHost } from './live-model.mjs'
const { HR_CHECKOUT, HR_SAMPLE, HR_DEPT } = process.env
const useModel = process.argv.includes('--live')
const live = useModel ? await liveHost(HR_CHECKOUT) : undefined
const target = live
  ? { provider: 'mimo-token-plan', model: 'mimo-v2.6-flash' }
  : { provider: 'local', model: 'stub' }
let stop,
  api,
  calls = 0
const llm = {
  async resolveCallConfig(route) {
    await live?.get('llm')?.resolveCallConfig(route)
  },
  async *stream(req) {
    calls++
    const input = JSON.parse(req.messages[0].content[0].text)
    const edit = !!input.模式
    if (!edit) {
      assert.ok(input.证据)
      assert.ok(req.system.includes('hr-competency'))
      assert.ok(req.system.includes('人力视角｜') && !req.system.includes('领导视角｜'))
      assert.ok(!req.system.includes('**用人**'))
      assert.ok(JSON.stringify(input.证据).includes('岗位专业技能及等级'))
      assert.ok(!JSON.stringify(input.证据).includes(HR_SAMPLE))
      assert.ok(JSON.stringify(input.证据).includes('技能关键词'))
    }
    if (live) {
      yield* live.get('llm').stream(req)
      return
    }
    const draft = edit
      ? { mode: 'list' }
      : {
          title: '可围绕登记技能安排一次练习',
          analysis: '有技能登记。\n还需结合实际工作看具体分工。',
          advice: '建议下次交接前安排跟岗练习，由主管反馈哪些步骤可以独立办理。',
          sources: Object.keys(input.证据),
        }
    yield { type: 'text-delta', text: JSON.stringify(draft) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
}
try {
  apply({
    effect(fn) {
      stop = fn()
    },
    get(key) {
      if (key === 'connection')
        return {
          fetch: {
            register(r) {
              api = r
              return async () => {}
            },
          },
        }
      if (key === 'llm') return llm
      if (key === 'modelController')
        return (
          live?.get(key) ?? {
            catalog: async () => ({ groups: [{ id: target.provider, models: [{ id: target.model }] }] }),
          }
        )
    },
  })
  async function request(body) {
    const res = await api.fetch(
      new Request('http://localhost' + api.path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )
    return await res.json()
  }
  const scope = { employee: (await request({ find: HR_SAMPLE })).matches.find((m) => m.dept === HR_DEPT).code }
  const revision = (await request(scope)).revision
  const base = {
    op: 'generate',
    ...target,
    scope,
    revision,
    tab: 3,
    question: '解读岗位专业技能及等级',
    focus: [],
    audience: 'hr-full',
    panels: ['3.1.0.0'],
  }
  for (const invalid of [{ revision: '0'.repeat(32) }, { panels: ['3.1.0.99'] }, { panels: ['1.1.0.0'] }]) {
    assert.ok((await request({ ...base, ...invalid })).error)
  }
  assert.equal(calls, 0)
  const edit = await request({ ...base, question: '调整当前图表 · 改成清单' })
  assert.equal(edit.cards?.[0]?.mode, 'list', edit.error)
  for (const focus of [[], ['cert']]) {
    const result = await request({ ...base, focus })
    assert.deepEqual(result.skills, ['hr-competency'], result.error)
    assert.deepEqual(result.panels, ['岗位专业技能及等级'])
    assert.ok(result.analysis && result.advice)
    console.log('PASS', focus.length ? 'joint' : 'single', result.skills.join(), useModel ? 'live' : 'stub')
  }
} finally {
  await stop?.()
  await live?.dispose()
}
