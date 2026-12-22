import type { OfficeSession } from './office-contract.ts'
import { startLinuxOffice, type LinuxModelBridge, type LinuxOfficeHandle, type StartLinuxOfficeOptions } from './linux-runtime.ts'
import { OfficeWebSessionStore, type OfficeFrameMessage, type OfficeWebSessionBinding } from './web-session.ts'

export interface OfficeInstanceOptions extends StartLinuxOfficeOptions {
  editorOrigin: string
  /** Test seam; production uses startLinuxOffice. */
  start?: typeof startLinuxOffice
}

export interface OfficeInstanceStart {
  profile: string
  trustedOrigin: string
  modelBridge: LinuxModelBridge
  signal: AbortSignal
}

/** Owns one Linux engine handle and the iframe binding for its current session. */
export class OfficeInstance {
  private readonly startEngine: typeof startLinuxOffice
  private readonly engineOptions: StartLinuxOfficeOptions
  private readonly sessions: OfficeWebSessionStore
  private handle: LinuxOfficeHandle | undefined

  constructor(options: OfficeInstanceOptions) {
    const { editorOrigin, start, ...engineOptions } = options
    this.startEngine = start ?? startLinuxOffice
    this.engineOptions = engineOptions
    this.sessions = new OfficeWebSessionStore(editorOrigin)
  }

  async start(input: OfficeInstanceStart): Promise<LinuxOfficeHandle> {
    if (this.handle) throw Error('Office instance already started')
    const handle = await this.startEngine(input.profile, input.trustedOrigin, input.modelBridge, input.signal, this.engineOptions)
    this.handle = handle
    return handle
  }

  get url(): string | undefined {
    return this.handle?.url
  }

  bindSession(session: OfficeSession, now: number): OfficeWebSessionBinding {
    return this.sessions.install(session, now)
  }

  acceptFrameMessage(message: OfficeFrameMessage, now?: number): boolean {
    return this.sessions.acceptFrameMessage(message, now)
  }

  isActive(now: number): boolean {
    return this.sessions.isActive(now)
  }

  async close(): Promise<void> {
    this.sessions.clear()
    const handle = this.handle
    this.handle = undefined
    if (handle) await handle.close()
  }
}
