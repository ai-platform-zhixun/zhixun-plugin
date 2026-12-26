import type { Result } from './generation'
import type { Spec } from './explore'

export type Copy = Pick<Result, 'title' | 'analysis' | 'advice'>
export type Attempt = {
  provider: string
  model: string
  usage: {
    inputTokens: number
    outputTokens: number
    totalTokens?: number
    cacheReadTokens?: number
    cacheWriteTokens?: number
    reasoningTokens?: number
  }
}

// Never copy provider metadata or replay envelopes into the transcript.
export function sampleUsage(value: Attempt['usage']): Attempt['usage'] {
  const { inputTokens, outputTokens, totalTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens } = value
  return {
    inputTokens, outputTokens,
    ...(totalTokens === undefined ? {} : {totalTokens}),
    ...(cacheReadTokens === undefined ? {} : {cacheReadTokens}),
    ...(cacheWriteTokens === undefined ? {} : {cacheWriteTokens}),
    ...(reasoningTokens === undefined ? {} : {reasoningTokens}),
  }
}

export function validAttempt(value: Attempt) {
  if (!value?.usage || ![value.provider, value.model].every(s => typeof s === 'string' && s.trim() && s.length <= 240))
    return false
  const sample = sampleUsage(value.usage)
  return Number.isSafeInteger(sample.inputTokens) && Number.isSafeInteger(sample.outputTokens)
    && Object.values(sample).every(n => n === undefined || (Number.isSafeInteger(n) && n >= 0))
}

export type Usage = {
  totalTokens: number
  uncachedInputTokens: number
  outputTokens: number
  reasoningTokens?: number
  routes?: { provider: string; model: string }[]
}

function validUsage(value: Usage) {
  const count = (n: number) => Number.isSafeInteger(n) && n >= 0
  return value && count(value.totalTokens) && count(value.uncachedInputTokens) && count(value.outputTokens)
    && value.totalTokens === value.uncachedInputTokens + value.outputTokens
    && (value.reasoningTokens === undefined || (count(value.reasoningTokens) && value.reasoningTokens <= value.outputTokens))
    && (value.routes === undefined || (Array.isArray(value.routes) && value.routes.length <= 8 &&
      value.routes.every(r => r && [r.provider, r.model].every(s => typeof s === 'string' && s.length <= 240))))
}

export type Progress =
  | { kind: 'thinking'; delta: string }
  | { kind: 'usage'; usage: Usage }
  | { kind: 'attempts'; attempts: Attempt[] }
  | { kind: 'lookup' | 'planning' | 'writing' | 'retry' } | { kind: 'chart'; queries: Spec[] } | ({ kind: 'text' } & Copy)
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

// Only the model's explicit public basis may enter the disclosure. Never parse private chunks as prose.
export function publicCopy(raw: string, known: Set<number>) {
  const start = raw.replace(/^\s*(?:\x60{3}(?:json)?\s*)?\{\s*/i, '')
  const key = start.match(/^"basis"\s*:\s*"/)
  if (!key) return { basis: '', copy: partialText(raw, known) }
  const tail = start.slice(key[0].length)
  const encoded = tail.match(/^(?:[^"\\\x00-\x1F]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*/)?.[0] ?? ''
  const rest = tail.slice(encoded.length)
  const value: string = JSON.parse('"' + encoded + '"')
  const basis = /^[\p{Script=Han}，。！？、；：\s]+$/u.test(value) && value.length <= 240 ? value : ''
  return { basis, copy: partialText(rest.startsWith('"') ? rest.replace(/^"\s*,\s*/, '{') : '', known) }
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
  let thoughtSize = 0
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
        if (frame.kind === 'done') {
          if (!frame.result) throw Error('format')
          return frame.result
        }
        if (frame.kind === 'error') return { error: frame.error }
        if (frame.kind === 'thinking') {
          if (typeof frame.delta !== 'string' || /[<>]/.test(frame.delta)) throw Error('format')
          thoughtSize += frame.delta.length
          if (thoughtSize > 16000) throw Error('format')
        } else if (frame.kind === 'attempts') {
          if (!Array.isArray(frame.attempts) || frame.attempts.length > 16 || !frame.attempts.every(validAttempt))
            throw Error('format')
          frame.attempts = frame.attempts.map(({provider, model, usage}) => ({provider, model, usage:sampleUsage(usage)}))
        } else if (frame.kind === 'usage') {
          if (!validUsage(frame.usage)) throw Error('format')
        } else if (frame.kind === 'retry') thoughtSize = 0
        else if (!['lookup', 'planning', 'chart', 'writing', 'text'].includes(frame.kind)) throw Error('format')
        onProgress(frame)
      }
      if (pending.length > 65536) throw Error('format')
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
