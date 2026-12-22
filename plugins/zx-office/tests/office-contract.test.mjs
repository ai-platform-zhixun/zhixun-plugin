import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {
  OFFICE_PROTOCOL_VERSION,
  officeProtocolCompatible,
  parseOfficeBootstrap,
  parseOfficeProblem,
  parseOfficeSession,
  parseOfficeTicket,
} from '../src/office-contract.ts'

const fixtureBytes = readFileSync(new URL('./fixtures/office-contract.v1.json', import.meta.url))
const fixture = JSON.parse(fixtureBytes.toString('utf8'))
const SHARED_DIGEST = '88a07043bc5feac603f1a7ae9e002ba9c29c6b581306bfd874b9ca9dd9ac04d9'

const parsers = {
  bootstrap: parseOfficeBootstrap,
  session: parseOfficeSession,
  ticket: parseOfficeTicket,
  problem: parseOfficeProblem,
}

test('office contract v1 fixture has the fixed cross-repository digest', () => {
  assert.equal(createHash('sha256').update(fixtureBytes).digest('hex'), SHARED_DIGEST)
  assert.equal(fixture.schemaVersion, 1)
  assert.equal(fixture.protocolVersion, OFFICE_PROTOCOL_VERSION)
})

test('accepts the shared office bootstrap and session samples', () => {
  assert.deepEqual(parseOfficeBootstrap(fixture.accept.bootstrap), fixture.accept.bootstrap)
  assert.deepEqual(parseOfficeSession(fixture.accept.session), fixture.accept.session)
  assert.deepEqual(parseOfficeSession(fixture.accept.previewSession), fixture.accept.previewSession)
  assert.deepEqual(parseOfficeTicket(fixture.accept.ticket), fixture.accept.ticket)
  assert.deepEqual(parseOfficeProblem(fixture.accept.problem), fixture.accept.problem)
  assert.equal(officeProtocolCompatible(fixture.protocolVersion), true)
  assert.equal(officeProtocolCompatible(2), false)
})

test('rejects each malformed shared sample at its named field', () => {
  assert.equal(fixture.reject.length, 10)
  for (const sample of fixture.reject) {
    const parse = parsers[sample.kind]
    assert.ok(parse, sample.name)
    assert.throws(() => parse(sample.value), (error) => {
      assert.ok(String(error).includes(sample.path), sample.name + ': ' + String(error))
      return true
    }, sample.name)
  }
})
