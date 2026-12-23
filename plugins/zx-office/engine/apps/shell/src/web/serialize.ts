/**
 * Wire codec for the web bridge. Electron's IPC moves values by structured
 * clone; the web bridge moves them over one WebSocket. Shared by the server
 * dispatch and the browser shim — isomorphic: no node/electron builtins.
 *
 * A frame without binaries is JSON text. A frame carrying binaries goes as one
 * binary message: the 4 bytes "GOB1", then u32s (little endian) for the number
 * of binaries, each binary's length and the header's length, the header (UTF-8
 * JSON of the frame with each binary replaced by a marker naming its index),
 * then the binaries back to back. Binaries used to travel
 * as base64 inside the JSON: a third bigger on the wire, and both ends built
 * and parsed strings of tens of MB for a document with large pictures. Text
 * frames with base64 markers are still decoded (a page loaded before an update).
 *
 * Semantics mirror structured clone as Electron delivers it: binaries arrive
 * as typed-array views (Uint8Array), which is exactly what a main-process
 * handler receives for a renderer Buffer or ArrayBuffer over real IPC.
 *
 * Values are walked manually rather than through a JSON.stringify replacer:
 * Buffer's toJSON() would intercept binary payloads before any replacer ran,
 * and unsupported mutable types must fail loudly instead of silently losing
 * their contents.
 */

const BLOB_TAG = '__genofficeBlob'
/** the older text encoding of a binary (still decoded) */
const BYTES_TAG = '__genofficeBytes'
const MAGIC = [0x47, 0x4f, 0x42, 0x31] // "GOB1"
const U32 = 4

/** base64 chunks must split on group boundaries: 32766 bytes is 3-aligned,
 *  and the decode side slices the text on 4-aligned lengths */
const BYTE_CHUNK = 0x7ffe
const B64_CHUNK = (BYTE_CHUNK * 4) / 3

const utf8 = new TextEncoder()
const fromUtf8 = new TextDecoder()

function base64ToBytes(b64: string): Uint8Array {
  const out = new Uint8Array((b64.length * 3) / 4)
  let written = 0
  for (let i = 0; i < b64.length; i += B64_CHUNK) {
    const bin = atob(b64.slice(i, i + B64_CHUNK))
    for (let j = 0; j < bin.length; j++) out[written++] = bin.charCodeAt(j)
  }
  return out.subarray(0, written)
}

/** the frame with each binary moved into `blobs` and replaced by its index */
function encodeDeep(value: unknown, blobs: Uint8Array[]): unknown {
  if (value instanceof ArrayBuffer) {
    blobs.push(new Uint8Array(value))
    return { [BLOB_TAG]: blobs.length - 1 }
  }
  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView
    // Buffer shares its backing store; send the live byte range only
    blobs.push(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
    return { [BLOB_TAG]: blobs.length - 1 }
  }
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((entry) => encodeDeep(entry, blobs))
  if (value instanceof Date || value instanceof Map || value instanceof Set) {
    // structured clone keeps these; the JSON wire would mangle them — say so
    throw new Error(`web bridge cannot carry a ${value.constructor.name} over IPC`)
  }
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    out[key] = encodeDeep(entry, blobs)
  }
  return out
}

export function encodeFrame(payload: unknown): string | Uint8Array {
  const blobs: Uint8Array[] = []
  const encoded = encodeDeep(payload, blobs)
  if (blobs.length === 0) return JSON.stringify(encoded)
  const head = utf8.encode(JSON.stringify(encoded))
  const fixed = MAGIC.length + U32 * (blobs.length + 2)
  const out = new Uint8Array(
    blobs.reduce((total, blob) => total + blob.byteLength, fixed + head.byteLength),
  )
  const view = new DataView(out.buffer)
  out.set(MAGIC, 0)
  const lengths = [blobs.length, ...blobs.map((blob) => blob.byteLength), head.byteLength]
  lengths.forEach((length, i) => view.setUint32(MAGIC.length + U32 * i, length, true))
  out.set(head, fixed)
  let at = fixed + head.byteLength
  for (const blob of blobs) {
    out.set(blob, at)
    at += blob.byteLength
  }
  return out
}

/** every binary arrives as a Uint8Array view: Electron's IPC delivers a renderer
 *  ArrayBuffer to main-process handlers the same way, and the handlers'
 *  Buffer.from(data) calls depend on it (Buffer.from(arrayBuffer) one-arg throws) */
function reviver(blobs: Uint8Array[]) {
  return (_key: string, value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value
    const marker = value as Record<string, unknown>
    if (typeof marker[BLOB_TAG] === 'number') {
      const blob = blobs[marker[BLOB_TAG]]
      if (!blob) throw new Error('web bridge frame names a binary it does not carry')
      return blob
    }
    if (typeof marker[BYTES_TAG] === 'string') return base64ToBytes(marker[BYTES_TAG])
    return value
  }
}

/** a text frame, or a binary one as the browser (ArrayBuffer) or Node's ws (Buffer) hands it over */
export function decodeFrame<T>(data: string | ArrayBuffer | Uint8Array): T {
  if (typeof data === 'string') return JSON.parse(data, reviver([])) as T
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (i: number): number => {
    const at = MAGIC.length + U32 * i
    if (at + U32 > bytes.byteLength) throw new Error('web bridge frame is cut short')
    return view.getUint32(at, true)
  }
  if (bytes.byteLength < MAGIC.length || MAGIC.some((byte, i) => bytes[i] !== byte)) {
    throw new Error('not a web bridge frame')
  }
  const count = u32(0)
  const headLength = u32(count + 1)
  let at = MAGIC.length + U32 * (count + 2)
  const head = bytes.subarray(at, at + headLength)
  at += headLength
  const blobs: Uint8Array[] = []
  for (let i = 1; i <= count; i++) {
    const length = u32(i)
    if (at + length > bytes.byteLength) throw new Error('web bridge frame is cut short')
    blobs.push(bytes.subarray(at, at + length))
    at += length
  }
  return JSON.parse(fromUtf8.decode(head), reviver(blobs)) as T
}
