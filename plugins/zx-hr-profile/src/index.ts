import { query } from './bridge.mjs'
import { interpret, isPrompt } from './semantic.ts'
export const name = 'zx-hr-profile'
export const inject = ['connection']
interface Context {
  get(key: string): unknown
  get(key: 'connection'): {
    fetch: {
      register(config: {
        path: string
        methods: string[]
        requestBody: string
        fetch(r: Request): Promise<Response>
      }): () => Promise<void>
    }
  }
  effect(setup: () => () => Promise<void>, label: string): void
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}
export function apply(ctx: Context) {
  ctx.effect(() => {
    const lifetime = new AbortController()
    let pending = 0
    const stop = ctx.get('connection').fetch.register({
      path: '/api/zx-hr-profile/v1',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return json(null, 415)
        const raw = await request.text()
        const body =
          raw.length <= 256
            ? await Promise.resolve()
                .then(() => JSON.parse(raw))
                .catch(() => null)
            : null
        if (isPrompt(body)) {
          if (pending >= 3) return json(null, 429)
          pending++
          try {
            const plan = await interpret(ctx, body, AbortSignal.any([lifetime.signal, request.signal]))
            return plan ? json(plan) : json(null, plan === null ? 409 : 422)
          } catch {
            return json(null, 503)
          } finally {
            pending--
          }
        }
        if (
          !body ||
          Object.keys(body).length !== 1 ||
          !Array.isArray(body.path) ||
          body.path.length > 2 ||
          body.path.some((n: unknown) => typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= 512)
        )
          return json(null, 400)
        if (pending >= 3) return json(null, 429)
        pending++
        try {
          const signal = AbortSignal.any([lifetime.signal, request.signal])
          return json(await query(body.path, signal))
        } catch {
          return json(null, 503)
        } finally {
          pending--
        }
      },
    })
    return async () => {
      lifetime.abort()
      await stop()
    }
  }, '人力画像 · WeKnora 只读统计')
}
