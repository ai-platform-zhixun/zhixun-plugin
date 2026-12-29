import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('the packaged portrait UI has no local demo badge or reasoning prefix', () => {
  const client = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8')
  const text = client.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  assert.equal(text.includes('演示'), false)
  const engine = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8')
  assert.doesNotMatch(engine.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))), /演示标记人数/)
})
