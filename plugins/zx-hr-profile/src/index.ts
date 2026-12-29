import {quarterly,windows} from './quarterly-files.mjs'
import { validPage } from './directory.ts'
import { isRosterTask } from './register.ts'
import { generate, models, validGeneration } from './generation.ts'
import { media, streamResponse } from './stream.ts'
import { isPrompt } from './semantic.ts'
import { requestOK } from './studio.ts'
import { query } from './bridge.mjs'
import { validTagRequest } from './tag-model.ts'

export const name = 'zx-hr-profile'
export const inject = ['connection']

interface Context {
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
  get(key: string): unknown
  effect(setup: () => () => Promise<void>, label: string): void
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

export function apply(ctx: Context) {
  registerProfile(ctx, false, query)
}

// Only the isolated test harness supplies a model and synthetic data reader.
export function registerProfile(ctx: Context, scopedChat: boolean, read: typeof query) {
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
        if (raw.length > 4096) return json(null, 400)
        const body: Record<string, unknown> | null = await Promise.resolve()
          .then(() => JSON.parse(raw))
          .catch(() => null)
        if (!body || typeof body !== 'object' || Array.isArray(body)) return json(null, 400)
        if(body.op==='quarterly'){
          if(!windows||!request.headers.has('cookie')||body.origin!=='dsh-app://app')return json({error:'请从 Windows 桌面打开。'},403)
          const {origin,...input}=body
          if(pending>=4)return json({error:'当前任务较多，请稍后重试。'},429)
          pending++
          try{return json(await quarterly(input))}
          catch(e){return json({error:e instanceof Error&&/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'请检查本机文件及保存权限。'},409)}
          finally{pending--}
        }
        if (body.op === 'models') {
          if (Object.keys(body).length === 1) return json([])
          if (Object.keys(body).length !== 2 || body.scope !== 'portrait') return json(null, 400)
          if (!scopedChat) return json([])
          try {
            return json(ctx.get('llm') ? await models(ctx) : [])
          } catch {
            return json([], 503)
          }
        }
        if (validGeneration(body)) {
          if (!scopedChat || body.audience || !request.headers.get('accept')?.includes(media))
            return json({ error: 'model' }, 403)
          if (pending >= 3) return json(null, 429)
          const parent = AbortSignal.any([lifetime.signal, request.signal, AbortSignal.timeout(155000)])
          pending++
          return streamResponse((signal, send) => generate(ctx, body, signal, read, send), parent, () => { pending-- })
        }
        if (isRosterTask(body) || isPrompt(body)) return json({ error: 'model' }, 403)
        if (body.op === 'rosterPhotos') {
          const ids=body.ids
          if (Object.keys(body).length!==2 || !Array.isArray(ids) || !ids.length || ids.length>12 ||
              ids.some(id=>typeof id!=='string'||!/^E11-\d{7}$/.test(id)) || new Set(ids).size!==ids.length)
            return json(null,400)
        } else if (body.op === 'tag') {
          if (!validTagRequest(body)) return json(null, 400)
        } else if (body.op === 'analysis') {
          if (Object.keys(body).length !== 1) return json(null, 400)
        } else {
          if (body.refresh === true) delete body.refresh
          if (!validPage(body) && (raw.length > 256 || !requestOK(body))) return json(null, 400)
        }
        if (pending >= 3) return json(null, 429)
        pending++
        try {
          return json(await query(body, AbortSignal.any([lifetime.signal, request.signal])))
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
  }, '人力画像 · 本地文件只读统计')
}
