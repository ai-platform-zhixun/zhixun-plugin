/**
 * crypto.randomUUID only exists in secure contexts (https, localhost).
 * Private deployments often serve the editor over plain http on an IP
 * address, where the renderers' many calls to it throw; the AI panel calls
 * it while rendering, so the whole page comes up blank. Fill it in from
 * getRandomValues, which needs no secure context, in the same RFC 4122
 * version 4 format. Imported first by the client shim, which the page loads
 * before any renderer code.
 */

type Uuid = `${string}-${string}-${string}-${string}-${string}`

export function uuidFromRandom(getRandomValues: (bytes: Uint8Array) => Uint8Array): Uuid {
  const bytes = getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Uuid
}

export function installRandomUuid(target: Crypto | undefined): void {
  if (!target || typeof target.randomUUID === 'function') return
  Object.defineProperty(target, 'randomUUID', {
    value: () => uuidFromRandom((bytes) => target.getRandomValues(bytes)),
    configurable: true,
    writable: true,
  })
}

installRandomUuid(globalThis.crypto)
