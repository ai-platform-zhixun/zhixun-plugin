import {version} from '../scripts/version.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {assertLinuxHost, linuxEngineEnvironment, linuxSidecarArchitecture, startLinuxOffice} from '../src/linux-runtime.ts'
import {createServer} from 'node:net'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

function elf(machine = 0x3e) {
  const bytes = Buffer.alloc(64)
  bytes.write('\x7fELF', 0, 'latin1')
  bytes[4] = 2
  bytes[5] = 1
  bytes.writeUInt16LE(machine, 18)
  return bytes
}

test('rejectsWrongSidecar: PE and wrong-architecture ELF are refused', () => {
  assert.equal(linuxSidecarArchitecture(elf()), 'x64')
  assert.throws(() => linuxSidecarArchitecture(Buffer.from('MZ' + '0'.repeat(80))), error => error.code === 'LINUX_SIDECAR_INVALID')
  assert.throws(() => linuxSidecarArchitecture(elf(0xaa64)), error => error.code === 'LINUX_SIDECAR_INVALID')
  assert.throws(() => linuxSidecarArchitecture(Buffer.from('ELF')), error => error.code === 'LINUX_SIDECAR_INVALID')
})

test('inheritsDisplayOnlyOnLinux: display hooks do not cross the Windows boundary', () => {
  const base = {PATH: '/bin', HOME: '/home/u', DISPLAY: ':99', XAUTHORITY: '/tmp/x', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/dbus', OPENAI_API_KEY: 'secret'}
  const windows = linuxEngineEnvironment(base, 'win32')
  assert.deepEqual(windows, {PATH: '/bin', HOME: '/home/u'})
  const linux = linuxEngineEnvironment(base, 'linux')
  assert.equal(linux.DISPLAY, ':99')
  assert.equal(linux.XAUTHORITY, '/tmp/x')
  assert.equal(linux.OPENAI_API_KEY, undefined)
  assert.equal(linux.DBUS_SESSION_BUS_ADDRESS, 'unix:path=/run/dbus')
})

test('assertLinuxHost rejects the wrong platform and architecture', () => {
  assert.doesNotThrow(() => assertLinuxHost('linux', 'x64'))
  assert.throws(() => assertLinuxHost('win32', 'x64'), error => error.code === 'LINUX_PLATFORM_REQUIRED')
  assert.throws(() => assertLinuxHost('linux', 'arm64'), error => error.code === 'LINUX_PLATFORM_REQUIRED')
})

test('staged sidecar is a real x64 ELF when present', t => {
  const path = new URL('../runtime/linux-x64/' + version + '/engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar', import.meta.url)
  let bytes
  try { bytes = readFileSync(path) } catch { t.skip('Linux stage not built in this checkout'); return }
  assert.equal(linuxSidecarArchitecture(bytes), 'x64')
})

test('engineExitReleasesPort', {skip: !(process.platform === 'linux' && process.env.ZX_OFFICE_LINUX_ELECTRON && process.env.ZX_OFFICE_LINUX_ENGINE_ROOT), timeout: 60000}, async () => {
  const profile = mkdtempSync(join(tmpdir(), 'zx-linux-office-'))
  let handle
  try {
    handle = await startLinuxOffice(profile, 'https://app.example.test', {port: 9, secret: 'test'}, new AbortController().signal, {
      electronPath: process.env.ZX_OFFICE_LINUX_ELECTRON,
      engineRoot: process.env.ZX_OFFICE_LINUX_ENGINE_ROOT,
    })
    const probe = new URL(handle.url)
    probe.searchParams.delete('zxHost')
    probe.searchParams.delete('new')
    const response = await fetch(probe, {redirect: 'manual'})
    assert.equal(response.status, 302)
    await response.body?.cancel()
    await handle.close()
    handle = undefined
    let released = false
    for (let i = 0; i < 20 && !released; i++) {
      try {
        const server = createServer().listen(handle?.port ?? Number(new URL(probe).port), '127.0.0.1')
        await new Promise((resolve, reject) => { server.once('error', reject); server.once('listening', resolve) })
        released = true
        await new Promise(resolve => server.close(resolve))
      } catch {
        await new Promise(resolve => setTimeout(resolve, 150))
      }
    }
    assert.equal(released, true, 'closing the Linux engine must release its loopback port')
  } finally {
    if (handle) await handle.close()
    rmSync(profile, {recursive: true, force: true, maxRetries: 4})
  }
})

test('startLinuxOfficeFailurePathsCleanUp', {skip: !(process.platform === 'linux' && process.env.ZX_OFFICE_LINUX_ELECTRON && process.env.ZX_OFFICE_LINUX_ENGINE_ROOT), timeout: 60000}, async () => {
  const profile = mkdtempSync(join(tmpdir(), 'zx-linux-office-fail-'))
  const engineRoot = process.env.ZX_OFFICE_LINUX_ENGINE_ROOT
  const electronPath = process.env.ZX_OFFICE_LINUX_ELECTRON
  const trust = 'https://app.example.test'
  try {
    await assert.rejects(() => startLinuxOffice(profile, trust, {port: 9}, new AbortController().signal, {
      electronPath: join(profile, 'missing-electron'), engineRoot,
    }), /缺少 Linux Electron/)
    const aborted = new AbortController()
    aborted.abort()
    await assert.rejects(() => startLinuxOffice(profile, trust, {port: 9}, aborted.signal, {electronPath, engineRoot}), /启动已取消/)
    const mid = new AbortController()
    const pending = startLinuxOffice(profile, trust, {port: 9}, mid.signal, {electronPath, engineRoot})
    setTimeout(() => mid.abort(), 30)
    await assert.rejects(pending, /启动已取消/)
    await assert.rejects(() => startLinuxOffice(profile, trust, {port: 9}, new AbortController().signal, {
      electronPath, engineRoot, startupTimeoutMs: 1,
    }), /启动超时/)
  } finally {
    rmSync(profile, {recursive: true, force: true, maxRetries: 4})
  }
})
