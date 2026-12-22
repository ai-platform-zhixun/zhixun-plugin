import {existsSync, lstatSync} from 'node:fs'
import {isAbsolute, join, relative, resolve, sep} from 'node:path'
import {version as pluginVersion} from './version.mjs'

/** Targets are fixed platform names; never accept a path or a partially matched target. */
export const BUILD_TARGETS = Object.freeze(['windows-x64', 'linux-x64'])
export const DEFAULT_BUILD_TARGET = 'windows-x64'

export class BuildTargetError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'BuildTargetError'
    this.code = code
  }
}

function fail(code, message) {
  throw new BuildTargetError(code, message)
}

export function validateBuildTarget(target) {
  if (!BUILD_TARGETS.includes(target)) {
    fail('BUILD_TARGET_UNSUPPORTED', 'Build target must be windows-x64 or linux-x64')
  }
  return target
}

/** argv wins over env only when they agree; either side accepts only the two known targets. */
export function parseBuildTarget(argv = process.argv.slice(2), env = process.env) {
  let fromArgv
  for (let index = 0; index < argv.length; index++) {
    const item = argv[index]
    if (item === '--target') fromArgv = argv[++index]
    else if (item.startsWith('--target=')) fromArgv = item.slice('--target='.length)
  }
  const fromEnv = env.ZX_OFFICE_BUILD_TARGET
  if (fromArgv !== undefined) validateBuildTarget(fromArgv)
  if (fromEnv !== undefined) validateBuildTarget(fromEnv)
  if (fromArgv !== undefined && fromEnv !== undefined && fromArgv !== fromEnv) {
    fail('BUILD_TARGET_CONFLICT', '--target and ZX_OFFICE_BUILD_TARGET disagree')
  }
  if (fromArgv === '') fail('BUILD_TARGET_UNSUPPORTED', '--target needs a value')
  return fromArgv ?? fromEnv ?? DEFAULT_BUILD_TARGET
}

function assertBuildHost(target, platform, arch) {
  const expectedPlatform = target === 'windows-x64' ? 'win32' : 'linux'
  if (platform !== expectedPlatform || arch !== 'x64') {
    fail('BUILD_PLATFORM_MISMATCH', `Build target ${target} cannot be built on ${platform}/${arch}`)
  }
}

function inside(root, candidate) {
  const rel = relative(root, candidate)
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel) && !rel.startsWith(sep)
}

function overlaps(first, second) {
  return first === second || inside(first, second) || inside(second, first)
}

function checkLinks(root, candidate) {
  let current = root
  for (const part of relative(root, candidate).split(sep).filter(Boolean)) {
    current = join(current, part)
    if (!existsSync(current)) break
    if (lstatSync(current).isSymbolicLink()) {
      fail('BUILD_PATH_LINK', `Build output path contains a link: ${part}`)
    }
  }
}

/**
 * Validate one output path inside its approved build root before any write.
 * @param candidate - Absolute directory or file path.
 * @param root - Absolute root that owns this build output.
 * @returns The normalized candidate path.
 */
export function assertSafeBuildOutput(candidate, root) {
  if (typeof candidate !== 'string' || !isAbsolute(candidate)) {
    fail('BUILD_PATH_NOT_ABSOLUTE', 'Build output must be an absolute path')
  }
  const normalizedRoot = resolve(root)
  const normalized = resolve(candidate)
  if (normalized === normalizedRoot) fail('BUILD_PATH_IS_ROOT', 'Build output cannot be the repository root')
  if (!inside(normalizedRoot, normalized)) fail('BUILD_PATH_OUTSIDE_ROOT', 'Build output escapes its approved root')
  checkLinks(normalizedRoot, normalized)
  return normalized
}

/**
 * Return the existing Windows paths or the isolated Linux staging layout.
 * The returned paths do not write anything; callers validate them before use.
 * @param target - windows-x64 or linux-x64.
 * @param options - Optional plugin root, version and host platform.
 */
export function resolveBuildLayout(target, options = {}) {
  validateBuildTarget(target)
  const pluginRoot = options.pluginRoot ?? resolve(import.meta.dirname, '..')
  const version = options.version ?? pluginVersion
  const platform = options.platform ?? process.platform
  const arch = options.arch ?? process.arch
  if (typeof pluginRoot !== 'string' || !isAbsolute(pluginRoot)) {
    fail('BUILD_PATH_NOT_ABSOLUTE', 'pluginRoot must be absolute')
  }
  assertBuildHost(target, platform, arch)
  const root = resolve(pluginRoot)
  if (target === 'windows-x64') {
    const engineRoot = assertSafeBuildOutput(join(root, 'runtime', 'native-brand-' + version), root)
    const distRoot = assertSafeBuildOutput(join(root, 'dist'), root)
    const releaseRoot = assertSafeBuildOutput(join(root, 'release'), root)
    if (overlaps(engineRoot, distRoot) || overlaps(engineRoot, releaseRoot) || overlaps(distRoot, releaseRoot)) {
      fail('BUILD_PATH_OVERLAP', 'Windows build outputs overlap')
    }
    return {target, root, engineRoot, distRoot, releaseRoot}
  }
  const stageRoot = assertSafeBuildOutput(join(root, 'runtime', 'linux-x64', version), root)
  for (const desktopOutput of [
    join(root, 'dist'),
    join(root, 'release'),
    join(root, 'runtime', 'native-brand-' + version),
  ]) {
    if (overlaps(stageRoot, resolve(desktopOutput))) fail('BUILD_PATH_OVERLAP', 'Linux staging overlaps a desktop output')
  }
  return {
    target,
    root,
    stageRoot,
    engineRoot: assertSafeBuildOutput(join(stageRoot, 'engine'), root),
    distRoot: assertSafeBuildOutput(join(stageRoot, 'dist'), root),
    releaseRoot: assertSafeBuildOutput(join(stageRoot, 'release'), root),
  }
}

/**
 * Candidate identity for a build target. The T03 builder writes this record
 * with the actual engine revision once the Linux payload exists.
 * @param options - Target, pinned engine revision and protocol version.
 */
export function buildTargetManifest(options) {
  const target = validateBuildTarget(options?.target)
  const engineRevision = options.engineRevision
  if (typeof engineRevision !== 'string' || !/^[0-9a-f]{40}$/.test(engineRevision)) {
    fail('BUILD_MANIFEST_INVALID', 'engineRevision must be a full commit id')
  }
  const protocolVersion = options.protocolVersion ?? 1
  if (!Number.isSafeInteger(protocolVersion) || protocolVersion < 1) {
    fail('BUILD_MANIFEST_INVALID', 'protocolVersion must be a positive integer')
  }
  return {
    schemaVersion: 1,
    target,
    platform: target === 'windows-x64' ? 'win32' : 'linux',
    arch: 'x64',
    plugin: {name: 'zx-office', version: options.pluginVersion ?? pluginVersion},
    engine: {name: 'GenOffice-KW', revision: engineRevision},
    protocol: {version: protocolVersion},
  }
}
