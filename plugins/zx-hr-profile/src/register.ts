import { models } from './generation.ts'
import { fields, validatePlan, type ViewPlan } from './directory.ts'
import { tags } from './studio.ts'
import { profileRole } from './profilePrompt.ts'
export { validatePlan, validPage, initial } from './directory.ts'

type Task = { op: 'roster-plan'; provider: string; model: string; question: string; current: ViewPlan }
export function isRosterTask(x: unknown): x is Task {
  const a = x as Task
  return (
    !!a &&
    a.op === 'roster-plan' &&
    Object.keys(a).length === 5 &&
    validatePlan(a.current) &&
    [a.model, a.provider, a.question].every((t) => typeof t === 'string' && t.trim().length > 0 && t.length <= 240)
  )
}
const words = new RegExp(
  [
    ...tags,
    ...Object.values(fields),
    '员工|花名册|工作投入|工作时长|学历|能力|任职|资质|测评|资格|360|工时|专业|毕业|在册|出差|休假|请假|考勤|轮岗|退休|晋升|抽调|入职|司龄|在岗年限|年限|姓名|工号|成果|报告|文稿|签报|奖励|现岗|升序|降序|从高到低|从低到高|从近到远|从早到晚|从大到小|从小到大|排序|依次|按|排在前面|优先|只显示|只看|筛选|同时|都有|以及|且|和|新增|加上|增加|保留|取消|不要|去掉|全部|清空|移除|有|无|没有|满|计划|日期|情况|次数|天数|明年|未来|五年|十年|10年|5年',
  ].join('|'),
  'g',
)
type Host = { get(key: string): unknown }
type Llm = {
  resolveCallConfig(o: { provider: string; model: string }): Promise<unknown>
  stream(o: Record<string, unknown>): AsyncIterable<{
    type: string
    index: number
    text?: string
    block?: { type: string; text?: string }
    reason?: { kind: string }
  }>
}
export async function planRoster(ctx: Host, t: Task, signal: AbortSignal) {
  if (!isRosterTask(t)) throw Error('task')
  const { provider, model, current } = t
  const terms = t.question.match(words)?.slice(0, 60)
  if (!terms?.length) throw Error('terms')
  const llm = ctx.get('llm') as Llm | undefined
  if (!llm?.stream || !(await models(ctx)).some((x) => x.model === model && x.provider === provider))
    throw Error('model')
  await llm.resolveCallConfig({ provider, model })
  const system =
    profileRole +
    ' 设计花名册。严格返回一个 JSON 对象，键为 columns 字段英文键数组，sort 为一列的英文键或 emp 或 name，desc 为布尔值，tags 为标签序号数字数组。姓名和工号固定，不放进 columns。按需组合列，未指定时含部门及岗位。追加或删除列时保留其他列。仅明确要求筛选人员才用标签，多项取交集。未要求改人员范围时保留原有标签。不能执行的筛选请返回 null。不输出脚本、解释或真实记录。'
  const input = JSON.stringify({
    字段: fields,
    可选人员条件: Object.fromEntries(tags.entries()),
    当前方案: current,
    意图: terms,
  })
  let raw = '',
    done = false
  const seen = new Set<number>()
  for await (const part of llm.stream({
    provider,
    model,
    signal,
    system,
    maxTokens: 2400,
    messages: [{ role: 'user', content: [{ type: 'text', text: input }] }],
  })) {
    signal.throwIfAborted()
    if (part.type === 'text-delta') {
      raw += part.text ?? ''
      seen.add(part.index)
    }
    if (part.type === 'block-end' && part.block?.type === 'text' && !seen.has(part.index))
      raw += part.block.text ?? ''
    if (part.type === 'finish') done = part.reason?.kind === 'stop'
    if (raw.length > 3000) throw Error('length')
  }
  signal.throwIfAborted()
  if (!done) throw Error('incomplete')
  const result: unknown = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
  if (!validatePlan(result)) throw Error('invalid')
  return result
}
