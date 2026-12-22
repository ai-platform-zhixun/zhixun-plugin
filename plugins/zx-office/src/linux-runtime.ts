/** Linux-only runtime guards. No Electron or filesystem side effects live in this module. */
import {spawn, type ChildProcess} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'

export type LinuxRuntimeErrorCode = 'LINUX_SIDECAR_INVALID' | 'LINUX_PLATFORM_REQUIRED'

export class LinuxRuntimeError extends Error {
  readonly code: LinuxRuntimeErrorCode
  constructor(code: LinuxRuntimeErrorCode, message: string) {
    super(message)
    this.name = 'LinuxRuntimeError'
    this.code = code
  }
}

/**
 * Check the ELF header of the table sidecar. A Windows PE file or a
 * wrong-architecture ELF must be rejected before it is copied into staging.
 * @param bytes - Complete file bytes.
 * @returns The supported architecture marker.
 */
export function linuxSidecarArchitecture(bytes: Uint8Array): 'x64' {
  if (bytes.length < 20 || bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
    throw new LinuxRuntimeError('LINUX_SIDECAR_INVALID', 'xlsx-sidecar must be an ELF executable')
  }
  if (bytes[4] !== 2 || bytes[5] !== 1 || (bytes[18] | (bytes[19] << 8)) !== 0x3e) {
    throw new LinuxRuntimeError('LINUX_SIDECAR_INVALID', 'xlsx-sidecar must be a little-endian x86-64 ELF')
  }
  return 'x64'
}

/**
 * Build the child environment for a Linux engine. Only an explicitly Linux
 * host inherits display hooks; secrets from the caller's environment never
 * enter the engine process.
 * @param base - The host environment to copy selected values from.
 * @param platform - Runtime platform that will own the child process.
 */
export function linuxEngineEnvironment(base: NodeJS.ProcessEnv, platform: NodeJS.Platform): Record<string, string> {
  const result: Record<string, string> = {}
  const common = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TMPDIR', 'TMP', 'TEMP', 'FONTCONFIG_PATH', 'FONTCONFIG_FILE']
  for (const key of common) if (typeof base[key] === 'string') result[key] = base[key]
  if (platform === 'linux') {
    for (const key of ['DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS']) {
      if (typeof base[key] === 'string') result[key] = base[key]
    }
  }
  return result
}

/** Ensure the build gate runs only on the Linux host whose ABI the binary was built for. */
export function assertLinuxHost(platform: NodeJS.Platform, arch: string): void {
  if (platform !== 'linux' || arch !== 'x64') {
    throw new LinuxRuntimeError('LINUX_PLATFORM_REQUIRED', 'Linux x64 build must run on a Linux x64 host')
  }
}

export interface LinuxModelBridge {
  port: number
  secret?: string
}

export interface LinuxOfficeHandle {
  /** Internal host-only URL; it contains the engine token and must not reach the browser. */
  url: string
  port: number
  ready: true
  close(): Promise<void>
}

export interface StartLinuxOfficeOptions {
  electronPath?: string
  engineRoot?: string
  startupTimeoutMs?: number
}

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  await new Promise<void>(resolve => server.close(() => resolve()))
  if (!address || typeof address === 'string') throw Error('未能分配 Linux 引擎内部端口')
  return address.port
}

/**
 * Start the private Linux engine under the current display server. The caller
 * either owns an Xvfb display or starts this inside xvfb-run. Only the
 * loopback address and a per-launch token are returned.
 * @param profile - Private GENOFFICE_USER_DATA directory for this instance.
 * @param trustedOrigin - Exact parent origin allowed as the frame ancestor.
 * @param modelBridge - Local model bridge endpoint injected into the engine.
 * @param signal - Abort signal that tears the engine down.
 * @param options - Optional explicit Electron binary and staged engine root.
 */
export async function startLinuxOffice(
  profile: string,
  trustedOrigin: string,
  modelBridge: LinuxModelBridge,
  signal: AbortSignal,
  options: StartLinuxOfficeOptions = {},
): Promise<LinuxOfficeHandle> {
  assertLinuxHost(process.platform, process.arch)
  if (!/^https:\/\/[^\s]+$/u.test(trustedOrigin)) throw Error('trustedOrigin 必须为精确 HTTPS 来源')
  const electron = options.electronPath ?? process.env.ZX_OFFICE_LINUX_ELECTRON
  const engineRoot = options.engineRoot ?? process.env.ZX_OFFICE_LINUX_ENGINE_ROOT
  if (!electron || !existsSync(electron)) throw Error('缺少 Linux Electron 可执行文件')
  if (!engineRoot || !existsSync(join(engineRoot, 'shell', 'out', 'main', 'local-only.cjs'))) {
    throw Error('缺少 Linux 引擎暂存目录')
  }
  const sidecar = join(engineRoot, 'sheets', 'native', 'xlsx-engine', 'target', 'release', 'xlsx-sidecar')
  if (!existsSync(sidecar)) {
    throw Error('缺少 Linux xlsx-sidecar')
  }
  try { linuxSidecarArchitecture(readFileSync(sidecar)) } catch { throw Error('Linux xlsx-sidecar 不是 x64 ELF') }
  if (signal.aborted) throw Error('Linux 引擎启动已取消')
  mkdirSync(profile, {recursive: true})

  const port = await freePort()
  const token = randomBytes(32).toString('hex')
  const env = {
    ...linuxEngineEnvironment(process.env, 'linux'),
    GENOFFICE_USER_DATA: profile,
    GENOFFICE_LANG: 'zh-CN',
    GENOFFICE_NO_SPARE_VIEW: '1',
    GENOFFICE_WEB_TOKEN: token,
    ZX_PARENT_ORIGIN: trustedOrigin,
    ZX_MODEL_PORT: String(modelBridge.port),
    ZX_MODEL_SECRET: modelBridge.secret ?? '',
    ZX_OWNER_PID: String(process.pid),
    ZX_ALLOW_MCP: '0',
    ZX_UNIFIED_WORD: '1',
  }
  const args = [
    join(engineRoot, 'shell'),
    '--web-server', '--web-only',
    '--web-host', '127.0.0.1',
    '--web-port', String(port),
  ]
  const useXvfb = !process.env.DISPLAY
  const command = useXvfb ? process.env.ZX_OFFICE_XVFB_RUN ?? 'xvfb-run' : electron
  const spawnArgs = useXvfb ? ['-a', electron, ...args] : args
  let stderr = ''
  let spawnError = ''
  let child: ChildProcess
  try {
    child = spawn(command, spawnArgs, {cwd: profile, env, detached: true, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true})
  } catch (error) {
    throw Error('无法启动 Linux 引擎：' + (error instanceof Error ? error.message : String(error)))
  }
  const exited = new Promise<void>(resolve => child.once('exit', () => resolve()))
  child.stderr?.on('data', data => {
    let text = (stderr + String(data)).replaceAll(token, '[redacted]')
    if (modelBridge.secret) text = text.replaceAll(modelBridge.secret, '[redacted]')
    stderr = text.slice(-1200)
  })

  let closed = false
  let closing: Promise<void> | undefined
  function signalGroup(signal: NodeJS.Signals): void {
    if (!child.pid) return
    try {
      process.kill(-child.pid, signal)
    } catch {
      try { child.kill(signal) } catch { /* the group already exited */ }
    }
  }
  function close(): Promise<void> {
    if (closing) return closing
    closed = true
    signal.removeEventListener('abort', abort)
    closing = (async () => {
      if (child.exitCode !== null || child.signalCode !== null) return
      signalGroup('SIGTERM')
      await Promise.race([exited, sleep(2000)])
      if (child.exitCode === null && child.signalCode === null) {
        signalGroup('SIGKILL')
        await Promise.race([exited, sleep(1000)])
      }
    })()
    return closing
  }
  function abort() { void close() }
  signal.addEventListener('abort', abort, {once: true})
  if (signal.aborted) abort()
  child.once('exit', () => { signal.removeEventListener('abort', abort) })
  child.once('error', error => { spawnError = String(error); stderr += String(error).slice(-200) })

  const probeUrl = new URL('http://127.0.0.1:' + port + '/docs/')
  probeUrl.searchParams.set('token', token)
  const deadline = Date.now() + (options.startupTimeoutMs ?? 20000)
  try {
    while (Date.now() < deadline) {
      if (closed) throw Error('Linux 引擎启动已取消')
      if (spawnError) throw Error('无法启动 Linux 引擎：' + spawnError)
      if (child.exitCode !== null || child.signalCode !== null) throw Error('Linux 引擎提前退出：' + stderr)
      let response: Response | undefined
      try {
        response = await fetch(probeUrl, {redirect: 'manual', signal: AbortSignal.timeout(700)})
        const cookie = response.headers.get('set-cookie') ?? ''
        await response.body?.cancel()
        if (response.status === 302 && cookie.includes(token)) {
          const hostUrl = new URL(probeUrl)
          hostUrl.searchParams.set('zxHost', trustedOrigin)
          hostUrl.searchParams.set('new', '1')
          return {url: hostUrl.href, port, ready: true, close}
        }
      } catch {
        if (closed) throw Error('Linux 引擎启动已取消')
      }
      await sleep(200)
    }
    throw Error('Linux 引擎启动超时：' + stderr)
  } catch (error) {
    await close()
    throw error
  }
}
