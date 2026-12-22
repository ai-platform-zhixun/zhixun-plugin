import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {OfficeInstance} from '../src/office-instance.ts'
import {parseOfficeSession} from '../src/office-contract.ts'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/office-contract.v1.json', import.meta.url), 'utf8'))
const edit = parseOfficeSession(fixture.accept.session)
const editorOrigin = 'https://editor.example.test'
const now = Date.parse('2026-12-22T15:00:00.000Z')

test('officeInstanceStartsOnceBindsSessionAndClosesIdempotently', async () => {
  let started
  let closed = 0
  const handle = {url: 'http://127.0.0.1:43119/docs/?token=internal', port: 43119, ready: true, close: async () => { closed++ }}
  const instance = new OfficeInstance({
    editorOrigin,
    start: async (...args) => { started = args; return handle },
  })
  const input = {profile: '/tmp/profile', trustedOrigin: 'https://app.example.test', modelBridge: {port: 9}, signal: new AbortController().signal}
  const result = await instance.start(input)
  assert.equal(result, handle)
  assert.equal(instance.url, handle.url)
  assert.equal(started[0], input.profile)
  assert.equal(started[1], input.trustedOrigin)
  await assert.rejects(() => instance.start(input), /already started/)
  const binding = instance.bindSession(edit, now)
  assert.equal(instance.isActive(now), true)
  assert.equal(instance.acceptFrameMessage({type: 'ready', origin: editorOrigin, sourceMatches: true, sessionId: edit.sessionId, generation: binding.generation}, now), true)
  assert.equal(instance.acceptFrameMessage({type: 'ready', origin: 'https://evil.example.test', sourceMatches: true}, now), false)
  await instance.close()
  await instance.close()
  assert.equal(closed, 1)
  assert.equal(instance.url, undefined)
  assert.equal(instance.isActive(now), false)
})
