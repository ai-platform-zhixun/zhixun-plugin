import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import { I } from './Charts'
import type { TurnInfo } from './portrait-chat'

type Input = {
  draft?: { value: string; edit: (value: string) => void; label: string; placeholder: string; limit: number }
  transcript: ReactNode
  editor: ReactNode
  tools: ReactNode
  disabled: boolean
  busy: boolean
  sendLabel: string
  stopLabel: string
  send: () => void
  stop: () => void
}
type TurnInput = Omit<TurnInfo, 'id' | 'modelTurn'> & {turnId?: number; historical?: boolean; question: string; text: string; running: boolean}
export type HostConversation = {
  (slot: 'conversation.scoped', input: Input, options: { fallback: ReactNode }): ReactNode
  (slot: 'conversation.chat.scoped-turn', input: TurnInput, options: { fallback: ReactNode }): ReactNode
}
export const ConversationHost = createContext<HostConversation | undefined>(undefined)

import {Loading} from './Loading'

export function PortraitTurn({ children, question, lines, info, historical = false, running = false }: {
  children: ReactNode
  question: string
  lines: string[]
  info?: TurnInfo
  running?: boolean
  historical?: boolean
}) {
  const host = useContext(ConversationHost)
  if (!host || !info) return <>{children}</>
  const { started, ended, reasoning, interrupted, usage, attempts } = info
  const content = interrupted ? lines.slice(0, -1) : lines
  const text = content.filter(Boolean).join('\n\n')
  const starting=running&&info.modelTurn&&!text
  return <>{host('conversation.chat.scoped-turn',
    { question, text, started, ended, reasoning, interrupted, running, usage, attempts,
      turnId: info.modelTurn ? info.id : undefined, historical, failed: info.failed }, { fallback: children })}
    {starting&&<div className="hr-turn-start"><Loading inline/></div>}</>
}

export function PortraitConversation({ children, draft, edit, placeholder, tools, busy, submit, cancel, native = false }: {
  native?: boolean
  children: ReactNode
  draft: string
  edit: (value: string) => void
  placeholder: string
  tools: ReactNode
  busy: boolean
  submit: () => void
  cancel: () => void
}) {
  const host = useContext(ConversationHost)
  const field = useRef<HTMLTextAreaElement>(null)
  const disabled = !draft.trim()
  const send = () => {
    if (!busy && !disabled) submit()
    field.current?.focus()
  }
  const stop = () => {
    cancel()
    field.current?.focus()
  }
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [draft])
  const editor = (
    <textarea ref={field} className="hr-draft" aria-label="输入画像问题" placeholder={placeholder}
      rows={1} maxLength={240} value={draft} onChange={e => edit(e.target.value)}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === 'Escape' && busy) {
          e.preventDefault()
          e.stopPropagation()
          stop()
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          if (!e.repeat) send()
        }
      }} />
  )
  const input: Input = { transcript: children, editor, tools, busy, disabled, sendLabel: '提问', stopLabel: '停止生成', send, stop }
  if (native) input.draft = { value: draft, edit, label: '输入画像问题', placeholder, limit: 240 }
  const fallback = (
    <>
      {children}
      <div className="ai-input-box">
        {editor}
        <div className="ai-input-footer">
          {tools}
          <button type="button" className="ai-send-btn" aria-label={busy ? input.stopLabel : input.sendLabel}
            disabled={!busy && disabled} onClick={busy ? stop : send}>
            {busy ? <span className="hr-stop" /> : <I k="send" />}
          </button>
        </div>
      </div>
    </>
  )
  return <>{host ? host('conversation.scoped', input, { fallback }) : fallback}</>
}
