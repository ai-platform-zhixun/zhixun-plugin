import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkOfficeRequestOrigin, editorFrameAncestorsPolicy, isTrustedOfficeFrameSource} from '../src/office-origin.ts'

const editor = 'https://editor.example.test'
const app = 'https://app.example.test'

test('request origin accepts the exact host and explicit origin', () => {
  assert.deepEqual(checkOfficeRequestOrigin('POST', {host: 'editor.example.test', origin: editor}, editor), {allow: true, explicitOrigin: true})
  assert.deepEqual(checkOfficeRequestOrigin('GET', {host: 'editor.example.test'}, editor), {allow: true, explicitOrigin: false})
  assert.deepEqual(checkOfficeRequestOrigin('head', {host: 'editor.example.test', origin: editor}, editor), {allow: true, explicitOrigin: true})
})

test('rejects forged host, wrong origin and writes without an Origin', () => {
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'evil.example.test', origin: editor}, editor).reason, 'host-mismatch')
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'editor.example.test', origin: 'https://evil.example.test'}, editor).reason, 'origin-mismatch')
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'editor.example.test', origin: 'http://editor.example.test'}, editor).reason, 'origin-mismatch')
  assert.equal(checkOfficeRequestOrigin('POST', {host: 'editor.example.test'}, editor).reason, 'write-origin-required')
  assert.equal(checkOfficeRequestOrigin('DELETE', {host: 'editor.example.test'}, editor).reason, 'write-origin-required')
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'editor.example.test:444'}, editor).reason, 'host-mismatch')
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'editor.example.test', origin: 'null'}, editor).reason, 'origin-mismatch')
  assert.equal(checkOfficeRequestOrigin('GET', {host: 'editor.example.test'}, '').allow, false)
})

test('a frame message needs the expected origin, the exact source and an active binding', () => {
  const source = {origin: editor, expectedOrigin: editor, sourceMatches: true, active: true}
  assert.equal(isTrustedOfficeFrameSource(source), true)
  assert.equal(isTrustedOfficeFrameSource({...source, sourceMatches: false}), false)
  assert.equal(isTrustedOfficeFrameSource({...source, active: false}), false)
  assert.equal(isTrustedOfficeFrameSource({...source, origin: 'https://evil.example.test'}), false)
  assert.equal(isTrustedOfficeFrameSource({...source, origin: null}), false)
  assert.equal(isTrustedOfficeFrameSource({...source, origin: 'http://editor.example.test'}), false)
  assert.equal(isTrustedOfficeFrameSource({...source, origin: `${editor}/path`}), false)
})

test('editor frame policy names one exact HTTPS ancestor', () => {
  assert.equal(editorFrameAncestorsPolicy(app), `frame-ancestors ${app}`)
  assert.throws(() => editorFrameAncestorsPolicy('*'))
  assert.throws(() => editorFrameAncestorsPolicy('http://app.example.test'))
  assert.throws(() => editorFrameAncestorsPolicy('https://app.example.test/path'))
})
