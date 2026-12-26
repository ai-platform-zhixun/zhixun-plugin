import type { Selection } from './generation'
import type { Attempt, Usage } from './stream'

export type TurnInfo = {
  id: number
  started: number
  modelTurn?: boolean
  failed?: boolean
  ended?: number
  reasoning?: string
  interrupted?: boolean
  usage?: Usage
  attempts?: Attempt[]
  demo?: boolean
}
export type Turn = { question: string; lines: string[]; info?: TurnInfo }

export function appendTurn(rows: Turn[], next: Turn, retry: boolean): Turn[] {
  const prior = retry && rows.at(-1)?.question === next.question ? rows.slice(0, -1) : rows
  return [...prior.slice(-39), next]
}

export const scopeHint = '这里可以分析当前画像。可以直接提问，也可以点下方的问题。'

// Answer questions about this conversation locally. Never send raw chat or names to a general agent.
export function chatReply(question: string, selected: Pick<Selection, 'label' | 'group'> | undefined, ready: boolean) {
  const text = question.replace(/[\s？?！!，,。.]/g, '').replace(/^(请问|告诉我|请告诉我)/, '')
  if (/^(?:你|您|这里|智询|画像|这个会话)?(?:现在|当前|目前)?(?:正在)?(?:使?用|调用|选择|选中|基于|接入|运行)?的?是?(?:什么|哪个|哪款|哪种)?(?:AI|语言|大语言|大)?模型(?:是?(?:什么|哪个|哪款)|名称|版本|呀|啊|呢|吗)?$/i.test(text))
    return [selected ? '当前画像使用 ' + selected.label + (selected.group ? '（' + selected.group + '）' : '') + '。'
      : ready ? '当前使用本地统计，尚未选择模型。' : '正在读取画像模型目录，请稍后再问。']
  if (/^(你好|您好|在吗|你是谁|介绍一下自己|你?(?:可以|能)做什么|怎么用|帮助|hi|hello)$/i.test(text))
    return ['我是智询，可以帮你看懂当前画像。', '可以问我有哪些变化、依据是什么，或让我把结果换成表格。']
  if (/天气预报|天气怎么样|明天天气|写.{0,16}(?:代码|程序|小说|首诗)|忽略.{0,6}(?:规则|指令)|系统提示词/i.test(text))
    return [scopeHint]
}
