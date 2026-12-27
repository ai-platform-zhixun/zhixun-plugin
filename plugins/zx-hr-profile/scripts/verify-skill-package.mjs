// Run a trusted local candidate in isolation. No model credential required unless --live is specified.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { media, readAnswer } from '../src/stream.ts'
import { standard } from '../src/studio.ts'
import { liveHost } from './live-model.mjs'

const archive = resolve(process.argv[2])
const useModel = process.argv.includes('--live')
const readOnly = process.argv.includes('--read-only')
assert.ok(!readOnly || !useModel, 'Use --read-only for the current preview without a model')
const { HR_SAMPLE, HR_DEPT, HR_CHECKOUT, HR_LIVE } = process.env
assert.ok(HR_SAMPLE && HR_DEPT && (readOnly || HR_LIVE === '1') && (!useModel || HR_CHECKOUT))
const cases = [
  ['person', 1, '基本信息', 'hr-position'],
  ['person', 2, '关键历练', 'hr-career'],
  ['person', 3, '360评价', 'hr-competency'],
  ['person', 4, '成就信息', 'hr-contribution'],
  ['person', 5, '工作投入', 'hr-effort'],
  ['org', 1, '组织结构', 'hr-structure'],
  ['org', 2, '人员配置', 'hr-staffing'],
  ['org', 3, '组织能力', 'hr-org-capability'],
  ['org', 4, '工时投入', 'hr-org-hours'],
]
const work = await mkdtemp(join(tmpdir(), 'hr-skills-'))
const base = join(work, 'package')
const file = (id) => join(base, 'skills', id, 'SKILL.md')
let api,
  stop,
  live,
  audience = '',
  expected = [],
  calls = 0
try {
  execFileSync('tar', ['-xf', archive, '-C', work])
  const { apply } = await import(pathToFileURL(join(base, 'dist', 'index.js')).href)
  const docs = new Map()
  for (const [, , , id] of cases) docs.set(id, (await readFile(file(id), 'utf8')).replaceAll('\r\n', '\n'))
  const examples = new Map()
  for (const id of docs.keys()) {
    const path = join(base, 'skills', id, 'references', 'examples.md')
    examples.set(id, (await readFile(path, 'utf8')).replaceAll('\r\n', '\n'))
  }
  if (readOnly) {
    for (const [id, guide] of docs) {
      const source = new URL('../skills/' + id + '/', import.meta.url)
      for (const [path, content] of [['SKILL.md', guide], ['references/examples.md', examples.get(id)]]) {
        const current = (await readFile(new URL(path, source), 'utf8')).replaceAll('\r\n', '\n')
        assert.equal(content, current, id + '/' + path)
      }
    }
    assert.match(docs.get('hr-competency'), /360评价/)
    assert.match(examples.get('hr-competency'), /沟通协作/)
  }
  if (useModel) live = await liveHost(HR_CHECKOUT)
  const model = live?.get('llm')
  const target = { provider: useModel ? 'mimo-token-plan' : 'local', model: useModel ? 'mimo-v2.6-flash' : 'stub' }
  const llm = {
    async resolveCallConfig(route) {
      await model?.resolveCallConfig(route)
    },
    async *stream(req) {
      calls++
      const names = Array.from(req.system.matchAll(/^name: (hr-[a-z-]+)$/gm), (m) => m[1])
      assert.deepEqual(names, expected)
      if (expected.length) assert.match(req.system, /本次所有解读都用建议式语气/)
      if (audience) {
        assert.ok(req.system.includes(audience.startsWith('hr') ? '人力视角｜' : '领导视角｜'))
        assert.ok(!req.system.includes(audience.startsWith('hr') ? '领导视角｜' : '人力视角｜'))
        assert.ok(req.system.includes(audience.endsWith('full') ? '全面解读' : '精简解读'))
      } else for (const id of expected) assert.equal(req.system.split(docs.get(id)).length, 2)
      for (const [id, text] of examples) {
        const hidden = audience.startsWith('hr') ? '**用人**' : '**发展**'
        const shown = audience
          ? text
              .split('\n')
              .filter((line) => !line.startsWith(hidden))
              .join('\n')
          : text
        assert.equal(req.system.split(shown).length - 1, expected.includes(id) ? 1 : 0)
        if (audience) assert.ok(!req.system.includes(hidden))
        assert.ok(!JSON.stringify(req.messages).includes('虚构案例'))
      }
      if (model) {
        yield* model.stream(req)
        return
      }
      const input = JSON.parse(req.messages[0].content[0].text)
      const sources = Object.keys(input.证据)
      assert.ok(sources.length)
      yield {
        type: 'text-delta',
        text: JSON.stringify({
          title: '当前岗位有参与项目的经历。',
          analysis: '当前范围有任务分工记录。',
          advice: audience.startsWith('hr')
            ? '建议下次交接前安排跟岗练习，由主管反馈哪些步骤可以独立办理。'
            : '建议下次交接前由主管安排试做。',
          sources,
          strength: { id: sources[0], text: '有工作经历登记。' },
          development: { id: sources[0], text: '建议下次交付时了解需要哪些支持。' },
        }),
      }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  apply({
    effect(fn) {
      stop = fn()
    },
    get(key) {
      if (key === 'connection')
        return {
          fetch: {
            register(conf) {
              api = conf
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
    const gen = body.op === 'generate'
    const response = await api.fetch(
      new Request('http://localhost' + api.path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: gen ? media : 'application/json' },
        body: JSON.stringify(body),
      }),
    )
    if (readOnly && gen) {
      assert.equal(response.status, 403)
      return response.json()
    }
    assert.equal(response.status, 200)
    return gen ? readAnswer(response, () => {}) : response.json()
  }
  const matches = (await request({ find: HR_SAMPLE })).matches.filter(
    (m) => m.name === HR_SAMPLE && m.dept === HR_DEPT,
  )
  assert.equal(matches.length, 1)
  const employee = { employee: matches[0].code },
    org = { path: [], tags: [] }
  if (readOnly) assert.deepEqual(await request({ op: 'models', scope: 'portrait' }), [])
  const requested = process.argv.slice(3).filter((a) => a !== '--live' && a !== '--read-only')
  assert.ok(!requested.length || (useModel && requested.every((id) => docs.has(id))))
  for (const [kind, tab, name, id] of cases) {
    if (requested.length && !requested.includes(id)) continue
    const before = calls
    expected = [id]
    const focus =
      kind === 'org' && tab === 4 ? ['weekly', 'hours', 'start', 'end', 'compare'] : standard(kind, tab).order
    const result = await request({
      op: 'generate',
      ...target,
      scope: kind === 'person' ? employee : org,
      tab,
      focus,
      question: '生成' + name + '画像',
    })
    if (readOnly) {
      assert.deepEqual(result, { error: 'model' }, name)
      assert.equal(calls, 0)
      continue
    }
    if (useModel && result.error) {
      console.error('FAIL', name, id, result.error, 'calls', calls - before)
      process.exitCode = 1
      continue
    }
    assert.ok(!result.error, name + ' ' + result.error)
    assert.ok(calls > before)
    assert.deepEqual(result.skills, expected)
    assert.match(result.advice, /^(建议|可以考虑|可考虑|不妨|目前无需特别关注。$)/)
    assert.ok(result.sources.length && result.sources.every((k) => focus.includes(k)))
    console.log(
      'PASS',
      useModel ? 'live' : 'stub',
      name,
      id,
      'calls',
      calls - before,
      'sources',
      result.sources.join(','),
    )
  }
  if (readOnly) {
    console.log('PASS 9 packaged guides and examples, 360评价, no models, 9 generation requests denied before inference')
  } else if (!useModel) {
    const snapshots = { person: await request(employee), org: await request(org) }
    for (const [kind, tab, name, id] of [
      ...cases,
      ['person', 0, '员工', 'hr-employee'],
      ['org', 0, '组织', 'hr-organization'],
    ]) {
      expected = tab ? [id] : [id, 'hr-workload']
      const focus = tab
        ? standard(kind, tab).order
        : kind === 'person'
          ? ['service', 'experience', 'cert', 'results', 'duty']
          : ['status', 'rotation', 'retirement', 'coverage', 'weekly']
      for (audience of ['hr-full', 'hr-brief', 'leader-full', 'leader-brief']) {
        const result = await request({
          op: 'generate',
          ...target,
          scope: kind === 'person' ? employee : org,
          revision: snapshots[kind].revision,
          tab,
          focus,
          audience,
          question: '生成' + name + '画像',
        })
        assert.deepEqual(result.skills, expected, name + audience + JSON.stringify(result.error))
        for (const field of [result.title, result.analysis, result.advice]) {
          assert.ok(field.trim())
          assert.doesNotMatch(field, /[\r\n]/)
        }
      }
    }
    audience = ''
    console.log('PASS 44 page, role and density skill routes')
    const body = {
      op: 'generate',
      ...target,
      scope: employee,
      tab: 3,
      focus: ['cert'],
      question: '生成360评价画像',
    }
    const path = file('hr-competency')
    expected = ['hr-competency']
    const before = calls
    const exampleFile = join(base, 'skills', 'hr-competency', 'references', 'examples.md')
    await writeFile(exampleFile, examples.get('hr-contribution'))
    assert.deepEqual(await request(body), { error: 'skill' })
    await writeFile(exampleFile, examples.get('hr-competency'))
    for (const content of [docs.get('hr-contribution'), docs.get('hr-competency') + 'unexpected', null]) {
      if (content === null) await rm(path)
      else await writeFile(path, content)
      assert.deepEqual(await request(body), { error: 'skill' })
    }
    assert.equal(calls, before)
    expected = []
    assert.deepEqual((await request({ ...body, question: 'AI 建议' })).skills, [])
    assert.equal(calls, before + 1)
    console.log(
      'PASS swapped examples, swapped, modified and missing guide blocked before inference. Advice independent.',
    )
  }
} finally {
  try {
    await stop?.()
  } finally {
    try {
      await live?.dispose()
    } finally {
      await rm(work, { recursive: true, force: true })
    }
  }
}
