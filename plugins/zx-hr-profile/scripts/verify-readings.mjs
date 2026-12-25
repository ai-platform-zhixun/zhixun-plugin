import { methodsFor } from '../src/methods.ts'
import { apply } from '../dist/index.js'
import { firstPage } from '../src/directory.ts'
import { liveHost } from './live-model.mjs'
import { standard, tabs } from '../src/studio.ts'
import { readAnswer, media } from '../src/stream.ts'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const { HR_LIVE, HR_CHECKOUT, HR_EVIDENCE, HR_SAMPLE, HR_DEPT, HR_CASES, HR_RUN = 'review' } = process.env
assert.ok(HR_LIVE === '1' && HR_CHECKOUT && HR_EVIDENCE && HR_SAMPLE && HR_DEPT && /^[a-z0-9-]+$/.test(HR_RUN))
await mkdir(HR_EVIDENCE, { recursive: true })
const live = await liveHost(HR_CHECKOUT)
let stop, api
async function get(body) {
  const gen = body.op === 'generate'
  const r = await api.fetch(
    new Request('http://localhost' + api.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: gen ? media : 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  assert.equal(r.status, 200)
  return gen ? readAnswer(r, () => {}) : r.json()
}
try {
  apply({
    effect(fn) {
      stop = fn()
    },
    get(k) {
      return k === 'connection'
        ? {
            fetch: {
              register(r) {
                api = r
                return async () => {}
              },
            },
          }
        : live.get(k)
    },
  })
  await get(firstPage)
  const matches = (await get({ find: HR_SAMPLE })).matches.filter((m) => m.name === HR_SAMPLE && m.dept === HR_DEPT)
  assert.equal(matches.length, 1, 'name and department must identify one active record')
  const employee = matches[0].code
  const first = (await get({ find: '' })).matches.find((m) => m.code !== employee && m.dept !== HR_DEPT)
  assert.ok(first, 'Missing distinct comparison employee')
  const jobs = []
  for (const [group, scope, kind, last] of [
    ['sample', { employee }, 'person', 5],
    ['org', { path: [], tags: [] }, 'org', 4],
    ['control', { employee: first.code }, 'person', 5],
    ['unit', { path: [0], tags: [] }, 'org', 4],
  ]) {
    for (let tab = 0; tab <= last; tab++) {
      const key = group + '-' + tab
      if (HR_CASES && !HR_CASES.split(',').includes(key)) continue
      const focus =
        tab === 0
          ? kind === 'person'
            ? ['service', 'experience', 'cert', 'results', 'grades']
            : ['status', 'rotation', 'retirement', 'coverage', 'weekly']
          : kind === 'org' && tab === 4
            ? ['weekly', 'hours', 'start', 'end', 'compare']
            : standard(kind, tab).order
      const question = '生成' + (tab ? tabs[kind][tab] : kind === 'person' ? '员工' : '组织') + '画像'
      jobs.push({
        key,
        body: { op: 'generate', provider: 'mimo-token-plan', model: 'mimo-v2.6-flash', scope, tab, question, focus },
      })
    }
  }
  assert.ok(jobs.length)
  const results = {}
  async function run() {
    while (jobs.length) {
      const { key, body } = jobs.shift()
      try {
        const result = await get(body)
        if (!result?.sources?.length) throw Error(result?.error || 'missing sources')
        assert.ok(result.sources.every((s) => body.focus.includes(s)))
        const { title, analysis, advice, sources, skills } = result
        if (body.tab > 0) assert.deepEqual(skills, methodsFor('employee' in body.scope ? 'person' : 'org', body.focus))
        results[key] = { title, analysis, advice, sources, skills }
        console.log(key, title)
      } catch (e) {
        results[key] = { error: e.message }
        console.log(key, e.message)
        process.exitCode = 1
      }
      await writeFile(join(HR_EVIDENCE, HR_RUN + '-' + key + '.json'), JSON.stringify(results[key], null, 2))
    }
  }
  await Promise.all([run(), run()])
  assert.ok(live.checks.length && live.checks.every((c) => c.role))
} finally {
  await stop?.()
  await live.dispose()
}
