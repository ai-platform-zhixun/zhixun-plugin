/** Pure origin checks for the Office Web gateway boundary. The caller still owns credentials and resource authorization. */

export type OfficeOriginSide = 'app' | 'editor'
export type OfficeOriginRefusal = 'host-mismatch' | 'origin-mismatch' | 'write-origin-required'
export interface OfficeOriginDecision {
  allow: boolean
  explicitOrigin: boolean
  reason?: OfficeOriginRefusal
}
export interface OfficeOriginHeaders {
  host?: string
  origin?: string
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function expectedHost(origin: string): string | null {
  try {
    const url = new URL(origin)
    if (url.protocol !== 'https:' || url.origin !== origin) return null
    return url.host.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Decide whether an inbound request names the configured site.
 * A missing Origin is allowed only for a safe method with the exact Host;
 * the gateway must still check the login/session and resource grant.
 * @param method - HTTP method, case-insensitive.
 * @param headers - The externally visible Host and Origin headers.
 * @param expectedOrigin - Exact configured HTTPS origin for this site.
 */
export function checkOfficeRequestOrigin(method: string, headers: OfficeOriginHeaders, expectedOrigin: string): OfficeOriginDecision {
  const host = expectedHost(expectedOrigin)
  if (!host || !headers.host || headers.host.trim().toLowerCase() !== host) {
    return {allow: false, explicitOrigin: false, reason: 'host-mismatch'}
  }
  if (headers.origin !== undefined) {
    if (headers.origin !== expectedOrigin) {
      return {allow: false, explicitOrigin: true, reason: 'origin-mismatch'}
    }
    return {allow: true, explicitOrigin: true}
  }
  if (!SAFE_METHODS.has(method.toUpperCase())) {
    return {allow: false, explicitOrigin: false, reason: 'write-origin-required'}
  }
  return {allow: true, explicitOrigin: false}
}

export interface OfficeFrameMessageSource {
  origin: string | null
  expectedOrigin: string
  sourceMatches: boolean
  active: boolean
}

/**
 * A parent/child iframe message is accepted only while its session binding
 * is active and both the origin and the Window source match. A merely equal
 * origin from another window is not sufficient.
 * @param source - The event origin, expected origin and live-source flags.
 */
export function isTrustedOfficeFrameSource(source: OfficeFrameMessageSource): boolean {
  return source.active && source.sourceMatches && source.origin === source.expectedOrigin && typeof source.origin === 'string' && source.origin.startsWith('https://')
}

/** frame-ancestors policy for the editor document; the app page must use its own origin list. */
export function editorFrameAncestorsPolicy(appOrigin: string): string {
  if (!expectedHost(appOrigin)) throw Error('Application origin must be an exact HTTPS origin')
  return `frame-ancestors ${appOrigin}`
}
