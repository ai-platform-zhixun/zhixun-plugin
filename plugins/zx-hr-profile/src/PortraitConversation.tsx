import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import { I } from './Charts'

type Input = {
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
export type HostConversation = (slot: 'conversation.scoped', input: Input, options: { fallback: ReactNode }) => ReactNode
export const ConversationHost = createContext<HostConversation | undefined>(undefined)

export function PortraitConversation({ children, draft, edit, placeholder, tools, busy, submit, cancel }: {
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
  const input = { transcript: children, editor, tools, busy, disabled, sendLabel: '提问', stopLabel: '停止生成', send, stop }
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
