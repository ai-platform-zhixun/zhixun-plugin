/** Client-side Office Web v1 envelope checks. It never imports the server package at runtime. */

export const OFFICE_PROTOCOL_VERSION = 1 as const
export type OfficeEditor = 'docs' | 'sheets' | 'slides'
export type OfficeSessionMode = 'edit' | 'preview'

export class OfficeContractError extends Error {
  readonly field: string
  constructor(field: string, message: string) {
    super(`${field}: ${message}`)
    this.name = 'OfficeContractError'
    this.field = field
  }
}

export interface OfficeBootstrap {
  protocolVersion: 1
  appOrigin: string
  editorOrigin: string
  capabilities: Record<string, boolean>
  limits: Record<string, number>
  retention: { days: number; noticeDays: number }
  csrfToken: string
}

export interface OfficeSession {
  sessionId: string
  parentProof: string
  mode: OfficeSessionMode
  baseVersion: number
  expiresAt: string
  editorOrigin?: string
  ticket?: string
  leaseEpoch?: number
}

export interface OfficeTicket {
  tabProof: string
  expiresAt: string
}

export interface OfficeProblem {
  code: string
  message: string
  requestId: string
  retryable: boolean
}

function invalid(field: string, message: string): never {
  throw new OfficeContractError(field, message)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u
const PROOF = /^[A-Za-z0-9_-]{16,200}$/u
const CODE = /^[A-Z][A-Z0-9_]{1,63}$/u

function object(value: unknown, field: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(field, 'expected an object')
  return value as Record<string, unknown>
}

function only(row: Record<string, unknown>, field: string, keys: readonly string[]): void {
  for (const key of Object.keys(row)) if (!keys.includes(key)) invalid(`${field}.${key}`, 'unexpected field')
}

function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) invalid(field, 'expected a lowercase UUID')
  return value
}

function timestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || !TIMESTAMP.test(value) || !Number.isFinite(Date.parse(value))) {
    invalid(field, 'expected a UTC ISO timestamp')
  }
  return value
}

function proof(value: unknown, field: string): string {
  if (typeof value !== 'string' || !PROOF.test(value)) invalid(field, 'expected an opaque proof token')
  return value
}

function exactHttpsOrigin(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.includes('*') || value.length > 512) invalid(field, 'expected an exact HTTPS origin')
  let url: URL
  try { url = new URL(value) } catch { invalid(field, 'expected an exact HTTPS origin') }
  if (url.protocol !== 'https:' || url.origin !== value) invalid(field, 'expected an exact HTTPS origin without path or userinfo')
  return value
}

function positiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) invalid(field, 'expected a positive safe integer')
  return value
}

function nonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) invalid(field, 'expected a non-negative safe integer')
  return value
}

/** True only for this client's protocol major version; callers stop before starting a session. */
export function officeProtocolCompatible(value: unknown): value is 1 {
  return value === OFFICE_PROTOCOL_VERSION
}

export function parseOfficeBootstrap(value: unknown): OfficeBootstrap {
  const row = object(value, 'bootstrap')
  only(row, 'bootstrap', ['protocolVersion', 'appOrigin', 'editorOrigin', 'capabilities', 'limits', 'retention', 'csrfToken'])
  if (!officeProtocolCompatible(row.protocolVersion)) invalid('bootstrap.protocolVersion', 'unsupported office protocol version')
  const appOrigin = exactHttpsOrigin(row.appOrigin, 'bootstrap.appOrigin')
  const editorOrigin = exactHttpsOrigin(row.editorOrigin, 'bootstrap.editorOrigin')
  if (appOrigin === editorOrigin) invalid('bootstrap.editorOrigin', 'the application and editor origins must differ')
  const capabilities: Record<string, boolean> = {}
  for (const [key, item] of Object.entries(object(row.capabilities, 'bootstrap.capabilities'))) {
    if (typeof item !== 'boolean') invalid(`bootstrap.capabilities.${key}`, 'expected a boolean')
    capabilities[key] = item
  }
  const limits: Record<string, number> = {}
  for (const [key, item] of Object.entries(object(row.limits, 'bootstrap.limits'))) {
    limits[key] = nonNegativeInteger(item, `bootstrap.limits.${key}`)
  }
  const retention = object(row.retention, 'bootstrap.retention')
  only(retention, 'bootstrap.retention', ['days', 'noticeDays'])
  const days = positiveInteger(retention.days, 'bootstrap.retention.days')
  const noticeDays = nonNegativeInteger(retention.noticeDays, 'bootstrap.retention.noticeDays')
  if (noticeDays > days) invalid('bootstrap.retention.noticeDays', 'noticeDays must not exceed days')
  return {
    protocolVersion: 1,
    appOrigin,
    editorOrigin,
    capabilities,
    limits,
    retention: { days, noticeDays },
    csrfToken: proof(row.csrfToken, 'bootstrap.csrfToken'),
  }
}

export function parseOfficeSession(value: unknown): OfficeSession {
  const row = object(value, 'session')
  only(row, 'session', ['sessionId', 'parentProof', 'mode', 'baseVersion', 'expiresAt', 'editorOrigin', 'ticket', 'leaseEpoch'])
  if (row.mode !== 'edit' && row.mode !== 'preview') invalid('session.mode', 'expected edit or preview')
  const session: OfficeSession = {
    sessionId: uuid(row.sessionId, 'session.sessionId'),
    parentProof: proof(row.parentProof, 'session.parentProof'),
    mode: row.mode,
    baseVersion: positiveInteger(row.baseVersion, 'session.baseVersion'),
    expiresAt: timestamp(row.expiresAt, 'session.expiresAt'),
  }
  if (row.mode === 'edit') {
    session.editorOrigin = exactHttpsOrigin(row.editorOrigin, 'session.editorOrigin')
    session.ticket = proof(row.ticket, 'session.ticket')
    session.leaseEpoch = positiveInteger(row.leaseEpoch, 'session.leaseEpoch')
  } else {
    for (const key of ['editorOrigin', 'ticket', 'leaseEpoch']) {
      if (row[key] !== undefined) invalid(`session.${key}`, 'not allowed on a preview session')
    }
  }
  return session
}

export function parseOfficeTicket(value: unknown): OfficeTicket {
  const row = object(value, 'ticket')
  only(row, 'ticket', ['tabProof', 'expiresAt'])
  return { tabProof: proof(row.tabProof, 'ticket.tabProof'), expiresAt: timestamp(row.expiresAt, 'ticket.expiresAt') }
}

export function parseOfficeProblem(value: unknown): OfficeProblem {
  const row = object(value, 'problem')
  only(row, 'problem', ['code', 'message', 'requestId', 'retryable'])
  if (typeof row.code !== 'string' || !CODE.test(row.code)) invalid('problem.code', 'expected an uppercase problem code')
  if (typeof row.message !== 'string' || row.message.length < 1 || row.message.length > 512) invalid('problem.message', 'expected a short message')
  if (typeof row.requestId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/u.test(row.requestId)) invalid('problem.requestId', 'expected a request id')
  if (typeof row.retryable !== 'boolean') invalid('problem.retryable', 'expected a boolean')
  return { code: row.code, message: row.message, requestId: row.requestId, retryable: row.retryable }
}
