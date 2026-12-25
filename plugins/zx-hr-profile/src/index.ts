import { validPage, isRosterTask, planRoster } from './register.ts'
import { streamResponse, media, failure } from './stream.ts'
import { models, generate, validGeneration } from './generation.ts'
import { requestOK } from './studio.ts'
import { connectorSession, query } from './bridge.mjs'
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
    const keepReady = connectorSession(lifetime.signal)
    let pending = 0
    const stop = ctx.get('connection').fetch.register({
      path: '/api/zx-hr-profile/v1',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return json(null, 415)
        const raw = await request.text()
        const body =
          raw.length <= 4096
            ? await Promise.resolve()
                .then(() => JSON.parse(raw))
                .catch(() => null)
            : null
        if (body?.op === 'models' && Object.keys(body).length === 1) {
          try {
            return json(await models(ctx))
          } catch {
            return json(null, 503)
          }
        }
        const refresh = body?.refresh === true
        if (refresh) delete body.refresh
        const read = () => (refresh ? { ...body, _refresh: true } : body)
        if (isRosterTask(body) || validPage(body)) {
          if (pending >= 3) return json(null, 429)
          pending++
          try {
            const signal = AbortSignal.any([lifetime.signal, request.signal, AbortSignal.timeout(90000)])
            if (isRosterTask(body)) return json(await planRoster(ctx, body, signal))
            const page = await query(read(), signal)
            keepReady()
            return json(page)
          } catch {
            return json(null, body.op === 'roster-plan' ? 422 : 503)
          } finally {
            pending--
          }
        }
        if (validGeneration(body)) {
          if (pending >= 3) return json(null, 429)
          pending++
          const signal = AbortSignal.any([lifetime.signal, request.signal, AbortSignal.timeout(155000)])
          if (request.headers.get('accept') === media)
            return streamResponse(
              (s, send) => generate(ctx, body, s, query, send),
              signal,
              () => {
                pending--
              },
            )
          try {
            return json(await generate(ctx, body, signal, query))
          } catch (e) {
            return json({ error: failure(e) }, 503)
          } finally {
            pending--
          }
        }
        if (raw.length > 256) return json(null, 400)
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
        if (!requestOK(body)) return json(null, 400)
        if (pending >= 3) return json(null, 429)
        pending++
        try {
          const signal = AbortSignal.any([lifetime.signal, request.signal])
          return json(await query(read(), signal))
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
