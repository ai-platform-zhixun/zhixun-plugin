import test from 'node:test'
import assert from 'node:assert/strict'
import { readAnswer, partialText, streamResponse } from '../src/stream.ts'
import { generate } from '../src/generation.ts'
import { profileSystem } from '../src/profilePrompt.ts'
import { tabs } from '../src/studio.ts'

test('each of the nine dimensions has a role, a specific lens and advice rules including cross-dimension evidence', () => {
  for (const kind of ['org', 'person']) {
    for (const [index, label] of tabs[kind].entries()) {
      const system = profileSystem(kind, index, '任务', [])
      assert.match(system, /集团人力资源专家/)
      assert.match(system, /验收信号/)
      if (index && index < tabs[kind].length - 1) assert.ok(system.includes(label + '：'), label)
    }
  }
  const work = profileSystem('org', 4, '任务', ['rotation', 'weekly'])
  assert.match(work, /未来计划/)
  assert.match(work, /饱和度/)
  assert.doesNotMatch(work, /能力素质：/)
})

test('only partial visible fields leave the model response, with complete escapes and verified numbers', () => {
  const known = new Set([14, 3.5])
  assert.deepEqual(partialText('{"title":"部门","analysis":"有效\\n人\\u6570为14', known), {
    title: '部门',
    analysis: '有效\n人数为',
    advice: '',
  })
  assert.equal(
    partialText('{"analysis":"有14人，差3.5小时","sources":["status"]}', known).analysis,
    '有14人，差3.5小时',
  )
  assert.equal(partialText('{"analysis":"有199人","advice":"建议"}', known).analysis, '')
  assert.equal(partialText('{"thought":{"analysis":"内部"},"other":"unused"}', known).analysis, '')
})
test('multi-byte frames decode without replay and truncated output fails closed', async () => {
  const data = new TextEncoder().encode(
    '{"kind":"text","analysis":"中文"}\n{"kind":"done","result":{"title":"完成"}}\n',
  )
  const seen = []
  const result = await readAnswer(
    new Response(
      new ReadableStream({
        start(c) {
          for (const b of data) c.enqueue(Uint8Array.of(b))
          c.close()
        },
      }),
    ),
    (e) => seen.push(e),
  )
  assert.equal(seen[0].analysis, '中文')
  assert.equal(result.title, '完成')
  await assert.rejects(
    readAnswer(new Response('{"kind":"text","title":"部分"}\n'), () => {}),
    /incomplete/,
  )
})
test('cancel aborts upstream and releases one slot', async () => {
  let stopped = false,
    released = 0
  const res = streamResponse(
    async (signal, send) => {
      send({ kind: 'lookup' })
      await new Promise((resolve) =>
        signal.addEventListener('abort', () => {
          stopped = true
          resolve()
        }),
      )
    },
    new AbortController().signal,
    () => released++,
  )
  const reader = res.body.getReader()
  await reader.read()
  await reader.cancel()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(stopped)
  assert.equal(released, 1)
})
test('WeKnora lookup precedes plan, calculated chart and genuine partial text before model finish', async () => {
  const events = []
  const target = { provider: 'local', model: 'test' }
  const task = {
    ...target,
    op: 'generate',
    question: '按人员状态统计人数占比',
    tab: 2,
    focus: ['status'],
    scope: { path: [], tags: [] },
  }
  let calls = 0
  const ctx = {
    get: (k) =>
      k === 'modelController'
        ? {
            catalog: async () => ({
              default: target,
              groups: [{ id: 'local', name: 'Local', models: [{ id: 'test', name: 'Test' }] }],
            }),
          }
        : {
            resolveCallConfig: async () => {},
            async *stream({ system }) {
              assert.match(system, /集团人力资源专家/)
              assert.match(system, /证据边界/)
              if (calls) assert.match(system, /验收信号/)
              else assert.doesNotMatch(system, /验收信号/)
              if (!calls++)
                yield {
                  type: 'text-delta',
                  index: 0,
                  text: '{"queries":[{"by":"field","metric":"status","calc":"share","order":"desc","limit":0,"chart":"bar"}]}',
                }
              else {
                yield { type: 'reasoning-delta', index: 2, text: 'hidden' }
                yield { type: 'text-delta', index: 0, text: '{"title":"人员状态","analysis":"在岗' }
                assert.equal(events.at(-1).analysis, '在岗')
                yield { type: 'text-delta', index: 0, text: '占80%。","advice":"核实登记","sources":["status"]}' }
              }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          },
  }
  const result = await generate(
    ctx,
    task,
    new AbortController().signal,
    async (s) => ({
      edition: 'simulation',
      version: 'P1-20261219.1',
      date: '2026-12-19',
      ...s,
      count: 10,
      org: [{}, {}, {}, {}],
      status: { 在岗: 8, 出差: 2 },
    }),
    (e) => events.push(e),
  )
  assert.equal(events[0].kind, 'lookup')
  assert.ok(events.findIndex((e) => e.kind === 'chart') > 0)
  assert.equal(result.analysis, '在岗占80%。')
  assert.doesNotMatch(JSON.stringify(events), /hidden/)
})

test('time query rejects unrelated fields and replans a mean gap before rendering', async () => {
  const task = {
    provider: 'local',
    model: 'test',
    op: 'generate',
    question: '按日比较工时与均值之差，用折线图',
    tab: 4,
    focus: ['hours'],
    scope: { path: [], tags: [] },
  }
  const q = { by: 'day', metric: 'hours', calc: 'meanGap', limit: 0, order: 'natural', chart: 'line' }
  const replies = [
    { queries: [{ ...q, by: 'peer', chart: 'bar' }] },
    { queries: [q] },
    { title: '差异', analysis: '首日较低', advice: '核对记录', sources: ['hours'] },
  ]
  const ctx = {
    get: (k) =>
      k === 'modelController'
        ? {
            catalog: async () => ({ groups: [{ id: 'local', name: 'local', models: [{ id: 'test', name: 'test' }] }] }),
          }
        : {
            resolveCallConfig: async () => {},
            async *stream() {
              yield { type: 'text-delta', index: 0, text: JSON.stringify(replies.shift()) }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          },
  }
  const data = {
    edition: 'simulation',
    version: 'P1-20261219.1',
    date: '2026-12-19',
    ...task.scope,
    count: 10,
    org: [{}, {}, {}, {}],
    days: [
      { date: '2026-12-18', hours: 6, n: 5 },
      { date: '2026-12-19', hours: 8, n: 5 },
    ],
  }
  assert.deepEqual((await generate(ctx, task, new AbortController().signal, async () => data)).queries, [q])
})

test('management follow-up about a rotation plan reuses the focused source without replanning moves', async () => {
  const task = {
    provider: 'local',
    model: 'test',
    op: 'generate',
    scope: { path: [], tags: [] },
    tab: 2,
    focus: ['rotation'],
    question: '结合轮岗计划给出人才培养建议',
  }
  const data = {
    edition: 'simulation',
    version: 'P1-20261219.1',
    date: '2026-12-19',
    ...task.scope,
    count: 10,
    org: [{}, { 快照次日至次年末计划轮岗人数: 3, 截至次年末计划轮岗人数: 6 }, {}, {}],
  }
  let calls = 0
  const ctx = {
    get: (k) =>
      k === 'modelController'
        ? {
            catalog: async () => ({ groups: [{ id: 'local', name: 'Local', models: [{ id: 'test', name: 'Test' }] }] }),
          }
        : {
            resolveCallConfig: async () => {},
            async *stream({ system }) {
              calls++
              assert.match(system, /集团人力资源专家/)
              assert.match(system, /导师带教/)
              assert.match(system, /未来计划/)
              assert.match(system, /验收信号/)
              assert.doesNotMatch(system, /建议限60字/)
              yield {
                type: 'text-delta',
                index: 0,
                text: JSON.stringify({
                  title: '轮岗带教',
                  analysis: '根据rotation制定计划',
                  advice: '由接收部门指定导师。',
                  sources: ['rotation'],
                }),
              }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          },
  }
  const r = await generate(ctx, task, new AbortController().signal, async () => data)
  assert.equal(calls, 1)
  assert.equal(r.analysis, '根据轮岗计划制定计划')
  assert.deepEqual(r.sources, ['rotation'])
})

test('scoped UI accepts display-only thinking and exact usage, rejects invalid metadata', async () => {
  const read = async frames => {
    const events = []
    const all = [...frames, {kind:'done', result:{title:'已核对'}}]
    await readAnswer(new Response(all.map(frame=>JSON.stringify(frame)+'\n').join('')), e=>events.push(e))
    return events
  }
  const frames = [{kind:'thinking', delta:'核对'}, {kind:'thinking',delta:'在岗人数'},
    {kind:'usage', usage:{uncachedInputTokens:7,outputTokens:5,totalTokens:12}}]
  assert.deepEqual(await read(frames), frames)
  for(const frame of [{kind:'thinking',delta:17},{kind:'thinking',delta:'<signature>private'},
    {kind:'usage',usage:{totalTokens:-1}},{kind:'reasoning-delta',text:'hidden'}])
    await assert.rejects(read([frame]), /format/)
})
