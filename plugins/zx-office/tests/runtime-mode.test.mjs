import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveOfficeMode} from '../src/runtime-mode.ts'
import {assertSafeBuildOutput, buildTargetManifest, parseBuildTarget, resolveBuildLayout} from '../scripts/build-target.mjs'

const root = join(import.meta.dirname, '..')

function failWith(code) {
  return error => {
    assert.equal(error?.code, code)
    return true
  }
}

test('desktopDefaultUnchanged', () => {
  assert.equal(resolveOfficeMode({}, 'win32'), 'windows-desktop')
  assert.equal(resolveOfficeMode({DSH_OFFICE_ENGINE: '1'}, 'win32'), 'windows-desktop')
  assert.equal(resolveOfficeMode({DSH_OFFICE_ELECTRON: 'C:/electron.exe'}, 'win32'), 'local-web-preview')
  assert.equal(resolveOfficeMode({ZX_OFFICE_MODE: 'windows-desktop', DSH_OFFICE_ENGINE: '1'}, 'win32'), 'windows-desktop')
  assert.equal(parseBuildTarget([], {}), 'windows-x64')

  const layout = resolveBuildLayout('windows-x64', {pluginRoot: root, version: '9.9.9-test', platform: 'win32', arch: 'x64'})
  assert.equal(layout.engineRoot, join(root, 'runtime', 'native-brand-9.9.9-test'))
  assert.equal(layout.distRoot, join(root, 'dist'))
  assert.equal(layout.releaseRoot, join(root, 'release'))
  assert.equal(layout.stageRoot, undefined)
})

test('linuxRequiresExplicitConfig', () => {
  const valid = {
    ZX_OFFICE_MODE: 'linux-web',
    ZX_OFFICE_APP_ORIGIN: 'https://app.example.test',
    ZX_OFFICE_EDITOR_ORIGIN: 'https://editor.example.test',
    ZX_OFFICE_USER_DIR: '/var/lib/zhixun-office/user-a',
    ZX_OFFICE_INTERNAL_URL: 'https://instance.internal.example.test',
  }
  assert.equal(resolveOfficeMode(valid, 'linux'), 'linux-web')
  assert.throws(() => resolveOfficeMode({}, 'linux'), failWith('OFFICE_MODE_REQUIRED'))
  assert.throws(() => resolveOfficeMode({query: 'mode=linux-web', page: '/docs/', origin: valid.ZX_OFFICE_APP_ORIGIN}, 'linux'), failWith('OFFICE_MODE_REQUIRED'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_MODE: 'other'}, 'linux'), failWith('OFFICE_MODE_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_MODE: 'windows-desktop'}, 'linux'), failWith('OFFICE_MODE_PLATFORM_CONFLICT'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_MODE: 'local-web-preview'}, 'linux'), failWith('OFFICE_MODE_PLATFORM_CONFLICT'))
  assert.throws(() => resolveOfficeMode({ZX_OFFICE_MODE: 'linux-web'}, 'win32'), failWith('OFFICE_MODE_PLATFORM_CONFLICT'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_APP_ORIGIN: 'http://app.example.test'}, 'linux'), failWith('OFFICE_MODE_ORIGIN_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_APP_ORIGIN: 'https://app.example.test/docs'}, 'linux'), failWith('OFFICE_MODE_ORIGIN_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_APP_ORIGIN: 'https://user:pass@app.example.test'}, 'linux'), failWith('OFFICE_MODE_ORIGIN_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_APP_ORIGIN: 'https://*.example.test'}, 'linux'), failWith('OFFICE_MODE_ORIGIN_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_EDITOR_ORIGIN: valid.ZX_OFFICE_APP_ORIGIN}, 'linux'), failWith('OFFICE_MODE_ORIGIN_CONFLICT'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_USER_DIR: 'relative/user'}, 'linux'), failWith('OFFICE_MODE_USER_DIR_INVALID'))
  assert.throws(() => resolveOfficeMode({...valid, ZX_OFFICE_INTERNAL_URL: ''}, 'linux'), failWith('OFFICE_MODE_INTERNAL_INVALID'))
})

test('linuxCannotOverwriteDesktop', () => {
  const temp = mkdtempSync(join(tmpdir(), 'zx-office-target-'))
  try {
    const options = {pluginRoot: temp, version: '9.9.9', arch: 'x64'}
    const windows = resolveBuildLayout('windows-x64', {...options, platform: 'win32'})
    const linux = resolveBuildLayout('linux-x64', {...options, platform: 'linux'})
    assert.equal(linux.stageRoot, join(temp, 'runtime', 'linux-x64', '9.9.9'))
    assert.notEqual(linux.stageRoot, windows.engineRoot)
    assert.ok(!linux.stageRoot.startsWith(windows.engineRoot))
    assert.ok(!windows.engineRoot.startsWith(linux.stageRoot))

    mkdirSync(windows.engineRoot, {recursive: true})
    mkdirSync(linux.stageRoot, {recursive: true})
    writeFileSync(join(windows.engineRoot, 'desktop.txt'), 'desktop')
    writeFileSync(join(linux.stageRoot, 'linux.txt'), 'linux')
    assert.equal(readFileSync(join(windows.engineRoot, 'desktop.txt'), 'utf8'), 'desktop')
    assert.equal(readFileSync(join(linux.stageRoot, 'linux.txt'), 'utf8'), 'linux')

    assert.throws(() => resolveBuildLayout('linux-x64', {...options, platform: 'win32'}), failWith('BUILD_PLATFORM_MISMATCH'))
    assert.throws(() => resolveBuildLayout('linux-x64', {...options, arch: 'arm64', platform: 'linux'}), failWith('BUILD_PLATFORM_MISMATCH'))
    assert.throws(() => resolveBuildLayout('linux-arm64', {...options, platform: 'linux'}), failWith('BUILD_TARGET_UNSUPPORTED'))
    assert.throws(() => parseBuildTarget(['--target', 'linux-arm64'], {}), failWith('BUILD_TARGET_UNSUPPORTED'))
    assert.throws(() => parseBuildTarget(['--target', 'linux-x64'], {ZX_OFFICE_BUILD_TARGET: 'windows-x64'}), failWith('BUILD_TARGET_CONFLICT'))
    assert.equal(parseBuildTarget(['--target=linux-x64'], {}), 'linux-x64')
  } finally {
    rmSync(temp, {recursive: true, force: true, maxRetries: 4})
  }
})

test('invalidAndOverlappingBuildPathsAreRejected', () => {
  const temp = mkdtempSync(join(tmpdir(), 'zx-office-path-'))
  try {
    assert.throws(() => assertSafeBuildOutput('relative/out', temp), failWith('BUILD_PATH_NOT_ABSOLUTE'))
    assert.throws(() => assertSafeBuildOutput(join(temp, '..', 'outside'), temp), failWith('BUILD_PATH_OUTSIDE_ROOT'))
    assert.throws(() => assertSafeBuildOutput(temp, temp), failWith('BUILD_PATH_IS_ROOT'))
    assert.equal(assertSafeBuildOutput(join(temp, 'runtime', 'a'), temp), join(temp, 'runtime', 'a'))

    mkdirSync(join(temp, 'runtime'), {recursive: true})
    mkdirSync(join(temp, 'desktop-dist'))
    symlinkSync(join(temp, 'desktop-dist'), join(temp, 'runtime', 'linux-x64'), 'junction')
    assert.throws(() => resolveBuildLayout('linux-x64', {pluginRoot: temp, version: '9.9.9', platform: 'linux', arch: 'x64'}), failWith('BUILD_PATH_LINK'))
  } finally {
    rmSync(temp, {recursive: true, force: true, maxRetries: 4})
  }
})

test('candidateManifestNamesPluginEngineProtocolAndPlatform', () => {
  const manifest = buildTargetManifest({target: 'linux-x64', engineRevision: 'a'.repeat(40)})
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.target, 'linux-x64')
  assert.equal(manifest.platform, 'linux')
  assert.equal(manifest.arch, 'x64')
  assert.equal(manifest.plugin.name, 'zx-office')
  assert.match(manifest.plugin.version, /^\d+\.\d+\.\d+$/)
  assert.equal(manifest.engine.name, 'GenOffice-KW')
  assert.equal(manifest.engine.revision, 'a'.repeat(40))
  assert.equal(manifest.protocol.version, 1)
  assert.throws(() => buildTargetManifest({target: 'windows-x64', engineRevision: 'short'}), failWith('BUILD_MANIFEST_INVALID'))
})
