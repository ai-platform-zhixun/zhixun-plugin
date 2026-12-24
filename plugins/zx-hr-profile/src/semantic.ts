import { profileRole } from './profilePrompt.ts'
import { fields, ids, labels, modelPlan, validWords, type Id } from './canvas.ts'

type Chunk = {
  type: string
  index: number
  text?: string
  block?: { type: string; text?: string }
  reason?: { kind: string }
}
const system =
  '你只将通用词汇转为图表动作。严格按 {"id":"education","op":"ring"} 的格式输出一个JSON对象，禁止其他键。键id取下表英文键，op取允许动作键。例如这张图逐行列出必须沿用current并选择table，离开办公室是end。没有明确目标时沿用current，没有图形要求用read，不明确输出null。' +
  JSON.stringify({ cards: fields, actions: labels })
export function isPrompt(body: unknown): body is { current: Id | null; words: string[] } {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 2) return false
  const p = body as Record<string, unknown>
  return (p.current === null || ids.includes(p.current as Id)) && validWords(p.words)
}
export async function interpret(ctx: { get(k: string): unknown }, prompt: unknown, signal: AbortSignal) {
  if (!isPrompt(prompt)) return
  const target = (
    ctx.get('agentDefaultModel') as { currentSelection?(): { model: string; provider: string } } | undefined
  )?.currentSelection?.()
  const llm = ctx.get('llm') as { stream(args: Record<string, unknown>): AsyncIterable<Chunk> } | undefined
  if (!target?.model || !target.provider || !llm?.stream) return null
  const limit = AbortSignal.any([signal, AbortSignal.timeout(15000)])
  limit.throwIfAborted()
  const deltas = new Set<number>()
  let raw = '',
    done = false
  for await (const part of llm.stream({
    model: target.model,
    provider: target.provider,
    system: profileRole + '\n' + system,
    signal: limit,
    maxTokens: 800,
    messages: [{ role: 'user', content: [{ type: 'text', text: JSON.stringify(prompt) }] }],
  })) {
    limit.throwIfAborted()
    if (part.type === 'text-delta') {
      deltas.add(part.index)
      raw += part.text ?? ''
    }
    if (part.type === 'block-end' && part.block?.type === 'text' && !deltas.has(part.index))
      raw += part.block.text ?? ''
    if (part.type === 'finish') done = part.reason?.kind === 'stop'
    if (raw.length > 256) return
  }
  limit.throwIfAborted()
  return done ? modelPlan(raw) : undefined
}
