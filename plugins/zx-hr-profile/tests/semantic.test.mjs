import { test } from 'node:test'
import { apply } from '../dist/index.js'
import assert from 'node:assert/strict'
import { isPrompt, interpret } from '../src/semantic.ts'
import { modelPlan, localAlias } from '../src/canvas.ts'
test('compact chart actions normalize but invalid or mixed actions fail closed', () => {
  assert.deepEqual(modelPlan('{"end":"line"}'), { id: 'end', op: 'line' })
  for (const p of [
    '{"end":"ring"}',
    '{"end":"line","sql":"x"}',
    '{"id":["end"],"op":"line"}',
    '{"status":"reset"}',
    '{"id":"status","op":"reset"}',
    'null',
    '{"__proto__":"bar"}',
  ])
    assert.equal(modelPlan(p), undefined)
  assert.deepEqual(localAlias('每天离开办公室的走势', 'status'), { id: 'end', op: 'line' })
  assert.deepEqual(localAlias('把这张图逐行列出', 'education'), { id: 'education', op: 'table' })
})
test('reject raw prompts and partial model responses, never call provider after cancellation', async () => {
  const prompt = { current: 'education', words: ['逐行列出', '这张图'] }
  for (const req of [
    { ...prompt, path: [] },
    { ...prompt, current: 'foo' },
    { ...prompt, words: ['姓名'] },
    { ...prompt, words: [] },
    { ...prompt, words: ['学历', '学历'] },
  ])
    assert.equal(isPrompt(req), false)
  const c = new AbortController()
  let calls = 0
  const host = {
    get: (k) =>
      k === 'llm'
        ? {
            async *stream(p) {
              calls++
              assert.deepEqual(JSON.parse(p.messages[0].content[0].text), prompt)
              const text = '{"id":"education","op":"table"}'
              yield { type: 'text-delta', text, index: 0 }
              yield { type: 'block-end', index: 0, block: { type: 'text', text } }
              yield { type: 'finish', reason: { kind: calls === 1 ? 'stop' : 'length' } }
            },
          }
        : { currentSelection: () => ({ provider: 'local', model: 'local' }) },
  }
  assert.deepEqual(await interpret(host, prompt, c.signal), { id: 'education', op: 'table' })
  assert.equal(await interpret(host, prompt, c.signal), undefined)
  c.abort()
  await assert.rejects(interpret(host, prompt, c.signal))
  assert.equal(calls, 2)
})
test('packaged route admits only bounded public tokens and closes the inference stream on disposal', async () => {
  let route, stop, resolve
  const started = new Promise((r) => (resolve = r))
  let calls = 0
  const connection = {
    fetch: {
      register: (r) => {
        route = r
        return async () => {
          route = undefined
        }
      },
    },
  }
  const llm = {
    async *stream({ signal }) {
      calls++
      resolve()
      await new Promise((done) => signal.addEventListener('abort', done, { once: true }))
      signal.throwIfAborted()
    },
  }
  const services = {
    connection,
    llm,
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'local' }) },
  }
  apply({
    get: (key) => services[key],
    effect: (f) => {
      stop = f()
    },
  })
  const post = (body) =>
    route.fetch(
      new Request('http://localhost' + route.path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )
  const allowed = { words: ['受教育程度', '甜甜圈'], current: null }
  for (const input of [
    { ...allowed, q: 'raw' },
    { ...allowed, words: ['原始问题'] },
    { ...allowed, path: [0] },
    { ...allowed, current: 'staff' },
  ])
    assert.equal((await post(input)).status, 400)
  assert.equal(calls, 0)
  const request = post(allowed)
  await started
  await stop()
  assert.equal((await request).status, 503)
  assert.equal(route, undefined)
  assert.equal(calls, 1)
})
test('repeated or conflicting model instructions cannot change the canvas', () => {
  assert.equal(modelPlan('{"id":"ages","op":"table"}\n{"id":"ages","op":"table"}'), undefined)
  assert.equal(modelPlan('{"id":"education","op":"bar"}\n{"end":"table"}'), undefined)
})
