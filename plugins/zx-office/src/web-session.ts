import type { OfficeSession } from './office-contract.ts'
import { isTrustedOfficeFrameSource } from './office-origin.ts'

export interface OfficeWebSessionBinding {
  sessionId: string
  parentProof: string
  editorOrigin: string
  mode: OfficeSession['mode']
  baseVersion: number
  expiresAt: number
  leaseEpoch?: number
  generation: number
  active: boolean
}

export interface OfficeFrameMessage {
  type: string
  origin: string | null
  sourceMatches: boolean
  sessionId?: string
  generation?: number
  nonce?: unknown
}

export interface OfficeFrameReadyMessage {
  type: 'ready'
  nonce: string
}

export interface OfficeFrameInitMessage {
  type: 'init'
  nonce: string
  sessionId: string
  ticket: string
}

const FRAME_MESSAGE_TYPES = new Set(['ready', 'bound', 'saved', 'error'])

/** Only the small set of bridge messages the host understands may enter the session. */
export function isKnownOfficeFrameMessage(type: unknown): boolean {
  return typeof type === 'string' && FRAME_MESSAGE_TYPES.has(type)
}

/** Parse the child's ready frame; a nonce must be a random opaque string. */
export function parseOfficeFrameReady(value: unknown): OfficeFrameReadyMessage | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  if (record.type !== 'ready' || typeof record.nonce !== 'string' || record.nonce.length < 16 || record.nonce.length > 256) return undefined
  return { type: 'ready', nonce: record.nonce }
}

/** Build the parent's init frame after the child's ready frame was verified. */
export function officeFrameInitMessage(ready: OfficeFrameReadyMessage, session: OfficeSession): OfficeFrameInitMessage {
  if (session.mode !== 'edit' || !session.ticket) throw Error('Only edit sessions can initialize an editor frame')
  return { type: 'init', nonce: ready.nonce, sessionId: session.sessionId, ticket: session.ticket }
}

/**
 * Host-side binding for one Office iframe. Installing a new session clears the
 * previous frame binding; every accepted message must match the current
 * generation, origin, source window and expiry.
 */
export class OfficeWebSessionStore {
  private readonly expectedEditorOrigin: string
  private binding: OfficeWebSessionBinding | undefined
  private session: OfficeSession | undefined
  private generation = 0

  constructor(expectedEditorOrigin: string) {
    this.expectedEditorOrigin = expectedEditorOrigin
  }

  install(session: OfficeSession, now: number): OfficeWebSessionBinding {
    if (session.mode === 'edit' && session.editorOrigin !== this.expectedEditorOrigin) {
      throw Error('Office session editor origin does not match the configured editor')
    }
    this.clear()
    const binding: OfficeWebSessionBinding = {
      sessionId: session.sessionId,
      parentProof: session.parentProof,
      editorOrigin: session.editorOrigin ?? this.expectedEditorOrigin,
      mode: session.mode,
      baseVersion: session.baseVersion,
      expiresAt: Date.parse(session.expiresAt),
      ...(session.leaseEpoch === undefined ? {} : { leaseEpoch: session.leaseEpoch }),
      generation: ++this.generation,
      active: true,
    }
    this.binding = binding
    this.session = session
    return binding
  }

  current(): OfficeWebSessionBinding | undefined {
    return this.binding
  }

  isActive(now: number): boolean {
    return Boolean(this.binding?.active && this.binding.expiresAt > now)
  }

  /** Switch account, logout or expiry: the old iframe and its messages stop being valid. */
  clear(): void {
    if (this.binding) this.binding.active = false
    this.binding = undefined
    this.session = undefined
  }

  expire(now: number): void {
    if (this.binding && this.binding.expiresAt <= now) this.clear()
  }

  acceptFrameMessage(message: OfficeFrameMessage, now = Date.now()): boolean {
    const binding = this.binding
    if (!binding || !binding.active || binding.expiresAt <= now) return false
    if (!isKnownOfficeFrameMessage(message.type)) return false
    if (message.sessionId !== undefined && message.sessionId !== binding.sessionId) return false
    if (message.generation !== undefined && message.generation !== binding.generation) return false
    return isTrustedOfficeFrameSource({
      origin: message.origin,
      expectedOrigin: binding.editorOrigin,
      sourceMatches: message.sourceMatches,
      active: binding.active,
    })
  }

  /** Accept a ready frame from the current iframe and return the init payload. */
  acceptReady(message: OfficeFrameMessage, now = Date.now()): OfficeFrameInitMessage | undefined {
    if (!this.acceptFrameMessage(message, now) || !this.session) return undefined
    const ready = parseOfficeFrameReady({ type: message.type, nonce: message.nonce })
    if (!ready) return undefined
    try { return officeFrameInitMessage(ready, this.session) } catch { return undefined }
  }
}
