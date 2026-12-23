import {execFile, spawn, type ChildProcess} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {join,dirname,isAbsolute} from 'node:path'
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
  if (platform === 'win32') {
    const allowed=/^(Path|SystemRoot|windir|APPDATA|LOCALAPPDATA|ProgramData|ProgramFiles|ProgramFiles\(x86\)|USERPROFILE|HOMEDRIVE|HOMEPATH|COMSPEC|USERNAME|SystemDrive|PATHEXT|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS)$/i
    for (const [key,value] of Object.entries(base)) if (allowed.test(key) && value!==undefined) result[key]=value
  }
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

export function windowsArchitecture(bytes:Buffer):'x64' {
  const offset=bytes.length>=64?bytes.readUInt32LE(60):0
  if(offset<64||offset+26>bytes.length||bytes.readUInt16LE(0)!==0x5a4d||
     bytes.readUInt32LE(offset)!==0x4550||bytes.readUInt16LE(offset+4)!==0x8664||
     bytes.readUInt16LE(offset+24)!==0x20b)throw Error('Windows x64 PE32+ 程序无效')
  return 'x64'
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
  if (!address || typeof address === 'string') throw Error('未能分配 Web 引擎内部端口')
  return address.port
}

/** Same GenOffice web protocol on both hosts. The launch token stays on loopback. */
export async function startWebOffice(
  profile: string,
  trustedOrigin: string,
  modelBridge: LinuxModelBridge,
  signal: AbortSignal,
  options: StartLinuxOfficeOptions = {},
): Promise<LinuxOfficeHandle> {
  const windows=process.platform==='win32'
  if(!windows)assertLinuxHost(process.platform,process.arch)
  else if(process.arch!=='x64')throw Error('需要 Windows x64')
  if(!trustedOrigin.startsWith('https://')||new URL(trustedOrigin).origin!==trustedOrigin)
    throw Error('trustedOrigin 必须为精确 HTTPS 来源')
  const engineRoot=options.engineRoot??(windows?undefined:process.env.ZX_OFFICE_LINUX_ENGINE_ROOT)
  if(!engineRoot||!isAbsolute(engineRoot)||!existsSync(join(engineRoot,'shell','out','main','local-only.cjs')))
    throw Error('缺少 Web 引擎目录')
  const electron=options.electronPath??(windows?undefined:process.env.ZX_OFFICE_LINUX_ELECTRON)
    ??join(dirname(engineRoot),'electron',windows?'electron.exe':'electron')
  if(!isAbsolute(electron)||!existsSync(electron))throw Error('缺少本平台 Electron 可执行文件')
  const sidecar=join(engineRoot,'sheets','native','xlsx-engine','target','release',windows?'xlsx-sidecar.exe':'xlsx-sidecar')
  if(!existsSync(sidecar))throw Error('缺少 xlsx-sidecar')
  if(windows)windowsArchitecture(readFileSync(sidecar))
  else linuxSidecarArchitecture(readFileSync(sidecar))
  if(signal.aborted)throw Error('Web 引擎启动已取消')
  mkdirSync(profile, {recursive: true})

  const port = await freePort()
  const token = randomBytes(32).toString('hex')
  const env = {
    ...linuxEngineEnvironment(process.env, process.platform),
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
  const useXvfb = !windows && !process.env.DISPLAY
  const command = useXvfb ? process.env.ZX_OFFICE_XVFB_RUN ?? 'xvfb-run' : electron
  const spawnArgs = useXvfb ? ['-a', electron, ...args] : args
  let stderr = ''
  let spawnError = ''
  let child: ChildProcess
  try {
    child = spawn(command, spawnArgs, {cwd: profile, env, detached: !windows, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true})
  } catch (error) {
    throw Error('无法启动 Web 引擎：' + (error instanceof Error ? error.message : String(error)))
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
    if(windows){
      // Only terminate the tree created for this plugin instance. Never match by executable name.
      if(signal==='SIGKILL'){child.kill();return}
      const util=join(process.env.SystemRoot??'C:\\Windows','System32','taskkill.exe')
      execFile(util,['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:1800},error=>{
        if(error&&child.exitCode===null&&child.signalCode===null)child.kill()
      })
      return
    }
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
      if (closed) throw Error('Web 引擎启动已取消')
      if (spawnError) throw Error('无法启动 Web 引擎：' + spawnError)
      if (child.exitCode !== null || child.signalCode !== null) throw Error('Web 引擎提前退出：' + stderr)
      let response: Response | undefined
      try {
        response = await fetch(probeUrl, {redirect: 'manual', signal: AbortSignal.timeout(700)})
        const cookie = response.headers.get('set-cookie') ?? ''
        await response.body?.cancel()
        if (!closed && response.status === 302 && cookie.includes(token)) {
          const hostUrl = new URL(probeUrl)
          hostUrl.searchParams.set('zxHost', trustedOrigin)
          hostUrl.searchParams.set('new', '1')
          return {url: hostUrl.href, port, ready: true, close}
        }
      } catch {
        if (closed) throw Error('Web 引擎启动已取消')
      }
      await sleep(200)
    }
    throw Error('Web 引擎启动超时：' + stderr)
  } catch (error) {
    await close()
    throw error
  }
}
