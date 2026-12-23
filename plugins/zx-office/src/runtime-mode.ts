import {posix} from 'node:path'

/** The only run modes accepted by the office host. The mode is never inferred from a request or page. */
export const OFFICE_MODES = ['windows-desktop', 'local-web-preview', 'windows-web', 'linux-web'] as const
export type OfficeMode = typeof OFFICE_MODES[number]

export type OfficeModeErrorCode =
  | 'OFFICE_MODE_INVALID'
  | 'OFFICE_MODE_REQUIRED'
  | 'OFFICE_MODE_PLATFORM_CONFLICT'
  | 'OFFICE_MODE_PREVIEW_CONFLICT'
  | 'OFFICE_MODE_PREVIEW_REQUIRED'
  | 'OFFICE_MODE_ORIGIN_INVALID'
  | 'OFFICE_MODE_ORIGIN_CONFLICT'
  | 'OFFICE_MODE_USER_DIR_INVALID'
  | 'OFFICE_MODE_INTERNAL_INVALID'

/** A configuration refusal that callers translate into "office disabled" without failing the whole host. */
export class OfficeModeConfigError extends Error {
  readonly code: OfficeModeErrorCode
  constructor(code: OfficeModeErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'OfficeModeConfigError'
  }
}

/** Values come only from the trusted host environment, never from HTTP input or a browser message. */
export type OfficeModeConfig = Record<string, string | undefined>

function text(config: OfficeModeConfig, key: string): string | undefined {
  const value = config[key]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function refuse(code: OfficeModeErrorCode, message: string): never {
  throw new OfficeModeConfigError(code, message)
}

function httpsOrigin(config: OfficeModeConfig, key: string): string {
  const raw = text(config, key)
  if (!raw || raw.includes('*')) refuse('OFFICE_MODE_ORIGIN_INVALID', key + ' must be an exact HTTPS origin')
  let url: URL
  try { url = new URL(raw) } catch { refuse('OFFICE_MODE_ORIGIN_INVALID', key + ' is not a valid URL') }
  if (url.protocol !== 'https:' || url.origin !== raw) {
    refuse('OFFICE_MODE_ORIGIN_INVALID', key + ' must be an HTTPS origin without a path, credentials, wildcard or trailing slash')
  }
  return url.origin
}

function linuxSettings(config: OfficeModeConfig): void {
  const appOrigin = httpsOrigin(config, 'ZX_OFFICE_APP_ORIGIN')
  const editorOrigin = httpsOrigin(config, 'ZX_OFFICE_EDITOR_ORIGIN')
  if (appOrigin === editorOrigin) refuse('OFFICE_MODE_ORIGIN_CONFLICT', 'the application and editor origins must differ')
  const userDir = text(config, 'ZX_OFFICE_USER_DIR')
  if (!userDir || userDir.includes('\0') || !posix.isAbsolute(userDir)) {
    refuse('OFFICE_MODE_USER_DIR_INVALID', 'ZX_OFFICE_USER_DIR must be an absolute directory')
  }
  const internal = text(config, 'ZX_OFFICE_INTERNAL_URL')
  if (!internal) refuse('OFFICE_MODE_INTERNAL_INVALID', 'ZX_OFFICE_INTERNAL_URL must be configured')
  let internalUrl: URL
  try { internalUrl = new URL(internal) } catch { refuse('OFFICE_MODE_INTERNAL_INVALID', 'ZX_OFFICE_INTERNAL_URL is not a valid URL') }
  if (!['http:', 'https:'].includes(internalUrl.protocol) || internalUrl.username || internalUrl.password || internalUrl.hash) {
    refuse('OFFICE_MODE_INTERNAL_INVALID', 'ZX_OFFICE_INTERNAL_URL must be an HTTP(S) URL without credentials or fragment')
  }
}

/**
 * Resolve the host's run mode from trusted startup configuration.
 * Windows without a mode keeps the existing desktop branch; an explicit
 * Linux Web setting must carry both origins and its private directory.
 * @param config - Host startup environment values.
 * @param platform - Host platform, supplied by Node at startup.
 * @returns One of the three supported office modes.
 */
export function resolveOfficeMode(config: OfficeModeConfig = process.env, platform: NodeJS.Platform = process.platform): OfficeMode {
  const explicit = text(config, 'ZX_OFFICE_MODE')
  if (explicit !== undefined && !(OFFICE_MODES as readonly string[]).includes(explicit)) {
    refuse('OFFICE_MODE_INVALID', 'ZX_OFFICE_MODE must be windows-desktop, local-web-preview, windows-web or linux-web')
  }
  if (platform !== 'win32' && platform !== 'linux') {
    refuse('OFFICE_MODE_PLATFORM_CONFLICT', 'office runs only on Windows desktop or Linux Web')
  }
  const externalElectron = text(config, 'DSH_OFFICE_ELECTRON')
  const embedded = text(config, 'DSH_OFFICE_ENGINE') === '1'

  if (platform === 'linux') {
    if (explicit === undefined) refuse('OFFICE_MODE_REQUIRED', 'Linux requires an explicit ZX_OFFICE_MODE=linux-web')
    if (explicit !== 'linux-web') refuse('OFFICE_MODE_PLATFORM_CONFLICT', explicit + ' is not available on Linux')
    linuxSettings(config)
    return 'linux-web'
  }

  if (explicit === undefined) {
    // Existing Windows commands have no ZX_OFFICE_MODE. Keep their exact
    // preference: an external Electron preview, otherwise the embedded desktop.
    return externalElectron ? 'local-web-preview' : 'windows-desktop'
  }
  if (explicit === 'linux-web') refuse('OFFICE_MODE_PLATFORM_CONFLICT', 'linux-web is not available on Windows')
  if (explicit === 'windows-web') {
    if (!/^[a-z]:[\\/]/i.test(text(config,'ZX_OFFICE_BUNDLE') ?? '') || embedded || externalElectron)
      refuse('OFFICE_MODE_PLATFORM_CONFLICT','Windows Web requires a private server bundle without desktop settings')
    return 'windows-web'
  }
  if (explicit === 'windows-desktop') {
    if (externalElectron) refuse('OFFICE_MODE_PREVIEW_CONFLICT', 'windows-desktop conflicts with DSH_OFFICE_ELECTRON')
    return 'windows-desktop'
  }
  if (!externalElectron) refuse('OFFICE_MODE_PREVIEW_REQUIRED', 'local-web-preview requires DSH_OFFICE_ELECTRON')
  if (embedded) refuse('OFFICE_MODE_PREVIEW_CONFLICT', 'local-web-preview conflicts with DSH_OFFICE_ENGINE=1')
  return 'local-web-preview'
}
