import type { Result } from './generation'
import type { Spec } from './explore'

export type Copy = Pick<Result, 'title' | 'analysis' | 'advice'>
export type Progress =
  { kind: 'lookup' | 'planning' | 'writing' | 'retry' } | { kind: 'chart'; queries: Spec[] } | ({ kind: 'text' } & Copy)
type Frame = Progress | { kind: 'error'; error: string } | { kind: 'done'; result: Result }
export const media = 'application/x-ndjson'
export const failure = (e: unknown) => {
  const reason = e instanceof Error ? e.message : ''
  return ['insufficient', 'scope', 'model', 'numbers', 'terms', 'plan', 'incomplete', 'format', 'source', 'skill'].includes(
    reason,
  )
    ? reason
    : 'unavailable'
}

// Only read the leading top-level prose fields. Never forward tool JSON or reasoning blocks.
export function partialText(raw: string, known: Set<number>): Copy {
  const out = { title: '', analysis: '', advice: '' }
  let rest = raw.replace(/^\s*(?:\x60{3}(?:json)?\s*)?\{\s*/i, '')
  for (let i = 0; i < 3; i++) {
    const key = rest.match(/^"(title|analysis|advice)"\s*:\s*"/)
    if (!key) break
    rest = rest.slice(key[0].length)
    const encoded = rest.match(/^(?:[^"\\\x00-\x1F]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*/)?.[0] ?? ''
    const complete = rest[encoded.length] === '"'
    let value: string = JSON.parse('"' + encoded + '"')
    if (!complete) value = value.replace(/(?:\d+(?:\.\d*)?|[\uD800-\uDBFF])$/, '')
    if (value.length > 1600 || /[<>]/.test(value) || value.match(/\d+(?:\.\d+)?/g)?.some((n) => !known.has(Number(n))))
      break
    out[key[1] as keyof Copy] = value
    if (!complete) break
    rest = rest.slice(encoded.length + 1).replace(/^\s*,\s*/, '')
  }
  return out
}

export function streamResponse(
  run: (signal: AbortSignal, send: (e: Progress) => void) => Promise<Result>,
  parent: AbortSignal,
  release: () => void,
) {
  const stop = new AbortController()
  const signal = AbortSignal.any([stop.signal, parent])
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (e: Frame) => {
        if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(e) + '\n'))
      }
      void (async () => {
        try {
          signal.throwIfAborted()
          const result = await run(signal, send)
          signal.throwIfAborted()
          send({ kind: 'done', result })
        } catch (e) {
          send({ kind: 'error', error: failure(e) })
        } finally {
          release()
          if (!stop.signal.aborted) controller.close()
        }
      })()
    },
    cancel() {
      stop.abort()
    },
  })
  return new Response(body, {
    headers: {
      'content-type': media + '; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no',
    },
  })
}

export async function readAnswer(
  response: Response,
  onProgress: (p: Progress) => void,
): Promise<Result | { error: string }> {
  const reader = response.body?.getReader()
  if (!reader) throw Error('incomplete')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw Error('incomplete')
      pending += decoder.decode(value, { stream: true })
      let end = 0
      while ((end = pending.indexOf('\n')) !== -1) {
        const row = pending.slice(0, end)
        pending = pending.slice(end + 1)
        if (!row.trim()) continue
        const frame = JSON.parse(row) as Frame
        if (frame.kind === 'done' && frame.result) return frame.result
        if (frame.kind === 'error') return { error: frame.error }
        if (!['lookup', 'planning', 'chart', 'writing', 'retry', 'text'].includes(frame.kind)) throw Error('format')
        onProgress(frame as Progress)
      }
      if (pending.length > 65536) throw Error('format')
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
