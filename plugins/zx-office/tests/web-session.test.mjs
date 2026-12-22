import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {OfficeWebSessionStore, isKnownOfficeFrameMessage, officeFrameInitMessage, parseOfficeFrameReady} from '../src/web-session.ts'
import {parseOfficeSession} from '../src/office-contract.ts'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/office-contract.v1.json', import.meta.url), 'utf8'))
const edit = parseOfficeSession(fixture.accept.session)
const preview = parseOfficeSession(fixture.accept.previewSession)
const editorOrigin = 'https://editor.example.test'
const now = Date.parse('2026-12-22T15:00:00.000Z')
const message = {type: 'ready', origin: editorOrigin, sourceMatches: true}

test('installs a session and accepts only the current frame binding', () => {
  const store = new OfficeWebSessionStore(editorOrigin)
  const binding = store.install(edit, now)
  assert.equal(binding.generation, 1)
  assert.equal(store.isActive(now), true)
  assert.equal(store.acceptFrameMessage({...message, sessionId: edit.sessionId, generation: binding.generation}, now), true)
  assert.equal(store.acceptFrameMessage({...message, origin: 'https://evil.example.test'}, now), false)
  assert.equal(store.acceptFrameMessage({...message, sourceMatches: false}, now), false)
  assert.equal(store.acceptFrameMessage({...message, type: 'unknown-bridge'}, now), false)
  assert.equal(store.acceptFrameMessage({...message, sessionId: '33333333-3333-4333-8333-333333333333'}, now), false)
  assert.equal(store.acceptFrameMessage({...message, generation: 99}, now), false)
  assert.equal(isKnownOfficeFrameMessage('ready'), true)
  assert.equal(isKnownOfficeFrameMessage('unknown-bridge'), false)
})

test('switchAccountClearsFrame: installing another session invalidates the old generation', () => {
  const store = new OfficeWebSessionStore(editorOrigin)
  const first = store.install(edit, now)
  store.clear()
  assert.equal(store.current(), undefined)
  assert.equal(store.acceptFrameMessage({...message, sessionId: edit.sessionId, generation: first.generation}, now), false)
  const second = store.install(preview, now)
  assert.equal(second.generation, 2)
  assert.equal(second.sessionId, preview.sessionId)
  assert.equal(store.acceptFrameMessage({...message, sessionId: edit.sessionId, generation: first.generation}, now), false)
  assert.equal(store.acceptFrameMessage({...message, sessionId: preview.sessionId, generation: second.generation}, now), true)
})

test('logoutClosesSocket: clear stops accepting messages and expiry closes the binding', () => {
  const store = new OfficeWebSessionStore(editorOrigin)
  store.install(edit, now)
  store.clear()
  assert.equal(store.isActive(now), false)
  assert.equal(store.acceptFrameMessage(message, now), false)
  store.install(edit, now)
  assert.equal(store.isActive(Date.parse(edit.expiresAt) + 1), false)
  store.expire(Date.parse(edit.expiresAt) + 1)
  assert.equal(store.current(), undefined)
})

test('rejects a session whose editor origin differs from the configured editor', () => {
  const store = new OfficeWebSessionStore('https://other-editor.example.test')
  assert.throws(() => store.install(edit, now), /editor origin/)
})

test('parses the child ready nonce and builds the edit init message', () => {
  const ready = parseOfficeFrameReady({type: 'ready', nonce: 'nonce-0123456789abcdef'})
  assert.deepEqual(ready, {type: 'ready', nonce: 'nonce-0123456789abcdef'})
  assert.equal(parseOfficeFrameReady({type: 'ready', nonce: 'short'}), undefined)
  assert.equal(parseOfficeFrameReady({type: 'other', nonce: 'nonce-0123456789abcdef'}), undefined)
  assert.deepEqual(officeFrameInitMessage(ready, edit), {
    type: 'init', nonce: ready.nonce, sessionId: edit.sessionId, ticket: edit.ticket,
  })
  assert.throws(() => officeFrameInitMessage(ready, preview), /Only edit sessions/)
})

test('acceptReady returns init only for the current frame and a valid nonce', () => {
  const store = new OfficeWebSessionStore(editorOrigin)
  const binding = store.install(edit, now)
  const ready = {type: 'ready', origin: editorOrigin, sourceMatches: true, sessionId: edit.sessionId, generation: binding.generation, nonce: 'nonce-0123456789abcdef'}
  assert.deepEqual(store.acceptReady(ready, now), {type: 'init', nonce: ready.nonce, sessionId: edit.sessionId, ticket: edit.ticket})
  assert.equal(store.acceptReady({...ready, nonce: 'short'}, now), undefined)
  assert.equal(store.acceptReady({...ready, origin: 'https://evil.example.test'}, now), undefined)
  assert.equal(store.acceptReady({...ready, generation: 99}, now), undefined)
  store.clear()
  assert.equal(store.acceptReady(ready, now), undefined)
})
