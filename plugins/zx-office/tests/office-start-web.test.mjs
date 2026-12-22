import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {createOfficeWebSession,exchangeOfficeWebTicket,officeWebBootstrap} from '../src/office-start.ts'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/office-contract.v1.json', import.meta.url), 'utf8'))
const json = (value, status = 200) => new Response(JSON.stringify(value), {status, headers: {'content-type': 'application/json'}})

test('officeWebBootstrapReadsAndValidatesTheMainSiteBootstrap', async () => {
  let seen
  const bootstrap = await officeWebBootstrap(async (url, init) => {
    seen = {url, init}
    return json(fixture.accept.bootstrap)
  })
  assert.equal(seen.url, '/v1/office/bootstrap')
  assert.equal(seen.init.credentials, 'same-origin')
  assert.equal(bootstrap.protocolVersion, 1)
  await assert.rejects(() => officeWebBootstrap(async () => json({}, 401)), /没有远程文档工作台访问权限/)
})

test('createOfficeWebSessionSendsCsrfAndParsesTheSession', async () => {
  let seen
  const request = {documentId: '11111111-1111-4111-8111-111111111111', editor: 'docs', tabId: 'tab-1', mode: 'edit', requestId: 'request-1'}
  const session = await createOfficeWebSession(fixture.accept.bootstrap, request, async (url, init) => {
    seen = {url, init}
    return json(fixture.accept.session, 201)
  })
  assert.equal(seen.url, '/v1/office/sessions')
  assert.equal(seen.init.headers['x-office-csrf'], fixture.accept.bootstrap.csrfToken)
  assert.equal(JSON.parse(seen.init.body).documentId, request.documentId)
  assert.equal(session.sessionId, fixture.accept.session.sessionId)
  await assert.rejects(() => createOfficeWebSession(fixture.accept.bootstrap, request, async () => json({}, 409)), /其他窗口编辑/)
})

test('exchangeOfficeWebTicketUsesTheEditorOriginAndReturnsTabProof', async () => {
  let seen
  const result = await exchangeOfficeWebTicket('https://editor.example.test/', 'ticket-1', 'session-1', async (url, init) => {
    seen = {url, init}
    return json({tabProof: 'tab-proof-1', expiresAt: '2026-12-22T16:00:00.000Z'})
  })
  assert.equal(seen.url, 'https://editor.example.test/v1/office/exchange')
  assert.equal(seen.init.credentials, 'include')
  assert.equal(JSON.parse(seen.init.body).ticket, 'ticket-1')
  assert.equal(result.tabProof, 'tab-proof-1')
})
